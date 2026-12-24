// Daily copy of the shared database, and of the stores' papers, into the private storage bucket "backups".
// Started by a timer inside the database (supabase/migrations/*_backups.sql). The timer writes a one-time ticket into
// lucemoon_ops.jobs and sends it here, so no password or key is stored anywhere for it.
// The copy is in the same Supabase project: it helps against a mistake, a bad update or a deleted row, not against losing the
// whole project. Real sales need the paid plan's own backups as well.
import { SCHEMA } from '../../../src/core/schema.js';
import { pgSchema } from '../../../src/db/postgres.js';

const TABLES = [...SCHEMA.matchAll(/CREATE TABLE IF NOT EXISTS (\w+)/g)].map((m) => m[1]); // parents come before children
const LEFT_OUT = new Set(['sessions', 'password_resets', 'login_attempts']); // short-lived keys: after a restore people sign in again
const BLANK = { emails: 'body' }; // a letter's text may hold a reset link
const DAY = 86400000;
const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
const hex = async (text) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join('');

// store: the backups bucket, files: the stores' papers (storage.js)
export function makeBackup({ sql, schema = 'lucemoon', ops = 'lucemoon_ops', store, files, keep = 14, now = () => Date.now() }) {
  const iso = (t = now()) => new Date(t).toISOString();
  const q = async (conn, text, p = []) => [...await conn.unsafe(text, p)];

  async function tellAdmins(conn, text) { // once a day at most
    await q(conn, `INSERT INTO ${schema}.notifications (user_id, text, created_at) SELECT id, $1, $2 FROM ${schema}.users u WHERE role='admin'
      AND NOT EXISTS (SELECT 1 FROM ${schema}.notifications n WHERE n.user_id=u.id AND n.text=$1 AND n.created_at > $3)`, [text, iso(), iso(now() - DAY)]);
  }
  async function snapshot(conn) {
    const counts = {}, lines = [];
    await conn.unsafe('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY'); // every table as of the same moment
    try {
      for (const t of TABLES) {
        if (LEFT_OUT.has(t)) continue;
        const rows = await q(conn, `SELECT (to_jsonb(x)${BLANK[t] ? ` || '{"${BLANK[t]}":""}'` : ''})::text AS j FROM ${schema}.${t} x${['settings', 'seller_members', 'product_attribute_values', 'webhook_events'].includes(t) ? '' : ' ORDER BY id'}`);
        counts[t] = rows.length; for (const r of rows) lines.push(`{"t":"${t}","r":${r.j}}`);
      }
    } finally { await conn.unsafe('COMMIT'); }
    return { counts, text: [JSON.stringify({ lucemoon: 1, at: iso(), counts }), ...lines].join('\n') + '\n' };
  }
  async function copyPapers(conn) {
    const fresh = await q(conn, `SELECT file_key, type FROM ${schema}.seller_documents d WHERE NOT EXISTS (SELECT 1 FROM ${ops}.paper_copies c WHERE c.file_key=d.file_key) ORDER BY id LIMIT 40`);
    for (const d of fresh) {
      const bytes = await files.get(d.file_key); if (!bytes) throw new Error('paper missing in storage');
      await store.put('papers/' + d.file_key, bytes, d.type);
      await q(conn, `INSERT INTO ${ops}.paper_copies (file_key, copied_at) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [d.file_key, iso()]);
    }
    // a paper its store has removed leaves the copies too, as late as the last database copy that names it
    await q(conn, `UPDATE ${ops}.paper_copies c SET gone_at=$1 WHERE gone_at IS NULL AND NOT EXISTS (SELECT 1 FROM ${schema}.seller_documents d WHERE d.file_key=c.file_key)`, [iso()]);
    for (const d of await q(conn, `SELECT file_key FROM ${ops}.paper_copies WHERE gone_at <= $1`, [iso(now() - keep * DAY)])) {
      await store.del('papers/' + d.file_key); await q(conn, `DELETE FROM ${ops}.paper_copies WHERE file_key=$1`, [d.file_key]);
    }
    return fresh.length;
  }
  async function backup(conn, force) {
    // the second timer of the night finds the first one's copy; a copy made by hand during the day does not replace the night's
    if (!force && (await q(conn, `SELECT 1 FROM ${ops}.backups WHERE status='ok' AND started_at > $1`, [iso(now() - 3 * 3600000)])).length) return { skipped: true };
    const id = (await q(conn, `INSERT INTO ${ops}.backups (started_at, status) VALUES ($1,'running') RETURNING id`, [iso()]))[0].id;
    try {
      const { counts, text } = await snapshot(conn);
      const bytes = await pipe(new TextEncoder().encode(text), new CompressionStream('gzip'));
      const path = `db/${iso().slice(0, 16).replace(':', '-')}-${id}.ndjson.gz`;
      await store.put(path, bytes, 'application/gzip');
      await q(conn, `UPDATE ${ops}.backups SET path=$1, bytes=$2 WHERE id=$3`, [path, bytes.length, id]);
      const back = await store.get(path); // read it back: a copy counts only if it opens
      if (!back || new TextDecoder().decode(await pipe(back, new DecompressionStream('gzip'))) !== text) throw new Error('the copy does not match');
      const papers = await copyPapers(conn);
      const rows = Object.values(counts).reduce((a, b) => a + b, 0);
      await q(conn, `UPDATE ${ops}.backups SET status='ok', finished_at=$1, row_count=$2 WHERE id=$3`, [iso(), rows, id]);
      for (const old of await q(conn, `SELECT id, path FROM ${ops}.backups WHERE id <> $1 AND (path IS NULL OR id NOT IN (SELECT id FROM ${ops}.backups WHERE status='ok' ORDER BY id DESC LIMIT ${Number(keep)})) AND started_at < $2`, [id, iso(now() - DAY)])) {
        if (old.path) await store.del(old.path); await q(conn, `DELETE FROM ${ops}.backups WHERE id=$1`, [old.id]);
      }
      return { path, rows, papers, bytes: bytes.length };
    } catch (e) {
      console.error('backup', e.message);
      await q(conn, `UPDATE ${ops}.backups SET status='failed', finished_at=$1, error=$2 WHERE id=$3`, [iso(), String(e.message).slice(0, 300), id]);
      await tellAdmins(conn, 'Gündəlik ehtiyat nüsxə alınmadı'); throw e;
    }
  }
  // Puts a copy into a separate schema (<schema>_restore), never over the working tables: the last step, moving the
  // checked rows back, is a person's decision (docs/DECISIONS.md).
  async function restore(conn, path) {
    if (!/^db\/[\w.-]+$/.test(path || '')) throw new Error('bad path');
    const target = schema + '_restore'; const bytes = await store.get(path); if (!bytes) throw new Error('no such copy');
    const [head, ...lines] = new TextDecoder().decode(await pipe(bytes, new DecompressionStream('gzip'))).trimEnd().split('\n'); const { counts } = JSON.parse(head);
    const byTable = {}; for (const l of lines) { const t = /^\{"t":"(\w+)","r":/.exec(l)[1]; (byTable[t] ||= []).push(l.slice(l.indexOf('"r":') + 4, -1)); }
    await conn.unsafe('BEGIN');
    try {
      await conn.unsafe(`DROP SCHEMA IF EXISTS ${target} CASCADE`); await conn.unsafe(pgSchema(SCHEMA, target));
      for (const t of TABLES) {
        const rows = byTable[t] || []; if (rows.length !== (counts[t] || 0)) throw new Error(`${t}: ${rows.length} rows, ${counts[t]} expected`);
        for (let i = 0; i < rows.length; i += 200) await conn.unsafe(`INSERT INTO ${target}.${t} SELECT * FROM jsonb_populate_recordset(NULL::${target}.${t}, $1::text::jsonb)`, ['[' + rows.slice(i, i + 200).join(',') + ']']);
        const seq = (await q(conn, "SELECT pg_get_serial_sequence($1, 'id') AS s WHERE EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema=$2 AND table_name=$3 AND column_name='id' AND is_identity='YES')", [`${target}.${t}`, target, t]))[0]?.s;
        if (seq && rows.length) await conn.unsafe(`SELECT setval('${seq}', (SELECT MAX(id) FROM ${target}.${t}))`);
      }
      await conn.unsafe('COMMIT');
    } catch (e) { await conn.unsafe('ROLLBACK'); throw e; }
    return { schema: target, counts };
  }
  return {
    // ticket: what the database's timer sent. It works once and for ten minutes.
    async run(ticket) {
      if (!store || !files || !/^[0-9a-f]{64}$/.test(ticket || '')) return null;
      const conn = await sql.reserve();
      try {
        const job = (await q(conn, `DELETE FROM ${ops}.jobs WHERE ticket_hash=$1 RETURNING kind, arg, created_at`, [await hex(ticket)]))[0];
        if (!job || now() - new Date(job.created_at).getTime() > 600000) return null;
        return job.kind === 'restore' ? await restore(conn, job.arg) : await backup(conn, job.arg === 'now');
      } finally { conn.release(); }
    },
    // the timer itself may stop: someone using the site is what notices
    async check() {
      const conn = await sql.reserve();
      try {
        const last = (await q(conn, `SELECT MAX(started_at) AS t FROM ${ops}.backups WHERE status='ok'`))[0].t;
        if (last && now() - new Date(last).getTime() > 1.5 * DAY) await tellAdmins(conn, 'Gündəlik ehtiyat nüsxə alınmadı');
      } catch (e) { console.error('backup check', e.message); } finally { conn.release(); }
    }
  };
}
