// The hosted API: the same core as everywhere (src/core), on the shared PostgreSQL database.
// It runs as a Supabase Edge Function, which has the database connection built in, so no database password is kept in the
// repository, on Vercel or anywhere else. Kept free of Deno-only calls, so the tests run it in Node.
import { createApp } from '../../../src/core/app.js';
import { seed, seedOrders } from '../../../src/core/seed.js';
import { googleVerifier } from '../../../src/core/google.js';
import { wrapPg, PG_OPTIONS } from '../../../src/db/postgres.js';
import { SITE } from '../../../public/site-config.js';

const JSON_HEAD = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const say = (status, body, extra = {}) => new Response(JSON.stringify(body), { status, headers: { ...JSON_HEAD, ...extra } });
const LIMITED = /^\/(auth\/|checkout$|orders\/[^/]+(\/cancel)?$)/; // sign-in, sign-up, ordering, and looking up an order by phone

// postgres: the driver. dbUrl: connection string. vercel: { team, projectId } of the site allowed to call this function.
// environments: which of the site's environments may call, and what each may do.
// files: private storage for the stores' papers (storage.js). sendMail({ to, subject, text }): the mail service, none for now.
// later(promise): lets the host finish work after the answer has gone out.
export function makeHandler({ postgres, dbUrl, vercel, environments, schema = 'lucemoon', files = null, sendMail = null, later = (p) => p, fetchKeys, now = () => Date.now() }) {
  const sql = postgres(dbUrl, { ...PG_OPTIONS, max: 3, idle_timeout: 20, connect_timeout: 10, onnotice() {}, connection: { search_path: schema } });
  const state = {}; const google = googleVerifier();
  const issuer = `https://oidc.vercel.com/${vercel.team}`;
  const verify = googleVerifier({ fetchKeys: fetchKeys || (async () => (await fetch(issuer + '/.well-known/jwks')).json()) }); // the same RS256 check, with Vercel's public keys

  // Only our own site may call: Vercel signs a short-lived identity token for each request of the site's /api function
  async function gate(req) {
    let c; try { c = await verify(req.headers.get('x-lm-gate') || ''); } catch { return null; }
    const ok = c.iss === issuer && c.aud === `https://vercel.com/${vercel.team}` && c.project_id === vercel.projectId && Number(c.exp) * 1000 > now();
    return ok && Object.hasOwn(environments, c.environment) ? environments[c.environment] : null;
  }
  async function firstRun(conn, app) { // an empty test database gets the sample stores, products and orders once
    if (state.ready) return;
    await conn.unsafe("SELECT pg_advisory_lock(hashtextextended('lucemoon:seed', 0))");
    try {
      const db = wrapPg(conn);
      if (!(await db.get('SELECT 1 AS x FROM settings LIMIT 1'))) { await seed(db); await seedOrders(app); }
      state.ready = true;
    } finally { await conn.unsafe("SELECT pg_advisory_unlock(hashtextextended('lucemoon:seed', 0))"); }
  }

  // after the answer has gone out, on a connection of its own, so nobody waits for the mail service
  async function sendLetters(env) {
    state.mailWaiting = false; let conn;
    try { conn = await sql.reserve(); await createApp({ db: wrapPg(conn), state, mail: { site: env.site, send: sendMail } }).sendLetters(); }
    catch (e) { console.error('letters', e.message); } finally { if (conn) conn.release(); }
  }

  async function handler(req) {
    let conn;
    try {
      const env = await gate(req); if (!env) return say(403, { error: 'forbidden' });
      const url = new URL(req.url); const path = url.pathname.replace(/^\/api(?=\/|$)/, '') || '/';
      if (req.method !== 'GET' && req.headers.get('x-requested-with') !== 'fetch') return say(403, { error: 'csrf' });
      const raw = req.method === 'GET' ? '' : await req.text(); if (raw.length > (path === '/seller/documents' ? 4.2e6 : 2e6)) return say(413, { error: 'too_large' });
      let body = {}; if (raw) { try { body = JSON.parse(raw); } catch { return say(400, { error: 'bad_json' }); } }
      const token = /(?:^|;\s*)sid=([0-9a-f]+)/.exec(req.headers.get('cookie') || '')?.[1] || null;
      conn = await sql.reserve(); const db = wrapPg(conn);
      const app = createApp({ db, state, demo: !!env.sampleData, imageUrls: true, googleVerify: google, googleClientId: SITE.googleClientId, files,
        mail: { site: env.site, send: sendMail, preview: !!env.previewLetters } });
      if (env.sampleData) await firstRun(conn, app);
      if (LIMITED.test(path)) { // per address: 60 in ten minutes; per-account sign-in limits are in the core
        const t = new Date(now()); const key = 'ip:' + (req.headers.get('x-lm-ip') || '-').slice(0, 60);
        await db.run('DELETE FROM login_attempts WHERE key=? AND since <= ?', [key, new Date(now() - 600000).toISOString()]);
        if ((await db.get('INSERT INTO login_attempts (key, n, since) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET n=login_attempts.n+1 RETURNING n', [key, t.toISOString()])).n > 60) return say(429, { error: 'too_many_attempts' });
      }
      const out = await app.handle({ method: req.method, path, query: Object.fromEntries(url.searchParams), body, raw, headers: Object.fromEntries(req.headers), token });
      if (state.mailWaiting) later(sendLetters(env));
      if (out.file) {
        const { type, name, open } = out.file; const bytes = out.file.bytes || Uint8Array.from(atob(out.file.base64), (c) => c.charCodeAt(0));
        // a paper is shown in the browser only when it is a picture; a PDF is downloaded
        const disp = name ? { 'Content-Disposition': `${type.startsWith('image/') ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16))}` } : {};
        return new Response(bytes, { headers: { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': open ? 'public, max-age=31536000, immutable' : 'private, no-store', ...disp } });
      }
      return say(out.status, out.body ?? {}, out.setToken === undefined ? {} : { 'Set-Cookie': `sid=${out.setToken}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${out.setToken ? 1209600 : 0}` });
    } catch (e) { console.error(e); return say(500, { error: 'server_error' }); }
    finally { if (conn) conn.release(); }
  }
  handler.close = () => sql.end({ timeout: 1 });
  return handler;
}
