// Limits per address, and the daily copy: made, read back, restored into a separate schema, old ones cleared.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomBytes, createHash } from 'node:crypto';
import { addressKey, makeLimits } from '../supabase/functions/api/limits.js';
const PG = process.env.TEST_PG_URL;

test('one address, however it is written', () => {
  assert.equal(addressKey('::ffff:10.1.2.3'), '10.1.2.3'); assert.equal(addressKey('10.1.2.3'), '10.1.2.3'); assert.equal(addressKey(null), '-');
  assert.equal(addressKey('2001:0db8:0:1::5'), addressKey('2001:db8:0:1:ffff:1:2:3')); assert.notEqual(addressKey('2001:db8:0:1::5'), addressKey('2001:db8:0:2::5'));
  assert.equal(addressKey('2001:db8::1'), '2001:db8:0:0::/64');
});
test('a flood is held for the rest of the minute, others are not', () => {
  let t = 1e12; const l = makeLimits({ perMinute: 3, now: () => t });
  assert.deepEqual([1, 2, 3].map(() => l.flood('a')), [0, 0, 0]); t += 20000; assert.equal(l.flood('a'), 40); assert.equal(l.flood('b'), 0); t += 40000; assert.equal(l.flood('a'), 0);
});
test('limits and copies on the shared database', { skip: !PG && 'needs PostgreSQL (TEST_PG_URL)' }, async (t) => {
  const { default: postgres } = await import(process.env.TEST_PG_DRIVER || 'postgres');
  const { makeHandler } = await import('../supabase/functions/api/server.js'); const { ENVIRONMENTS, VERCEL } = await import('../supabase/functions/api/config.js');
  const { pgSchema } = await import('../src/db/postgres.js'); const { SCHEMA } = await import('../src/core/schema.js');
  const schema = 'b_' + randomBytes(4).toString('hex'), ops = schema + '_ops'; const sql = postgres(PG, { max: 1, onnotice() {} });
  await sql.unsafe(pgSchema(SCHEMA, schema));
  await sql.unsafe((await readFile(new URL('../supabase/migrations/20261223070000_backups.sql', import.meta.url), 'utf8')).replaceAll('lucemoon_ops', ops));
  const { publicKey, privateKey } = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const jwk = { ...(await crypto.subtle.exportKey('jwk', publicKey)), kid: 'k1' }; const b64 = (x) => Buffer.from(x).toString('base64url');
  const head = b64(JSON.stringify({ alg: 'RS256', kid: 'k1' })) + '.' + b64(JSON.stringify({ iss: 'https://oidc.vercel.com/' + VERCEL.team, aud: 'https://vercel.com/' + VERCEL.team, project_id: VERCEL.projectId, environment: 'preview', exp: Date.now() / 1000 + 90 * 86400 }));
  const good = head + '.' + b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, new TextEncoder().encode(head)));
  const bucket = (m) => ({ m, broken: false, async put(k, b) { if (this.broken) throw new Error('storage POST 500'); m.set(k, b); }, get: async (k) => m.get(k) || null, del: async (k) => { m.delete(k); } });
  const papers = bucket(new Map()), store = bucket(new Map()); let shift = 0; const now = () => Date.now() + shift; const waiting = [];
  const h = makeHandler({ postgres, dbUrl: PG, vercel: VERCEL, environments: ENVIRONMENTS, schema, opsSchema: ops, files: papers, backups: store, perMinute: 500, now, later: (p) => { waiting.push(p); }, fetchKeys: async () => ({ keys: [jwk] }) });
  t.after(async () => { await h.close(); for (const s of [schema, ops, schema + '_restore']) await sql.unsafe(`DROP SCHEMA IF EXISTS ${s} CASCADE`); await sql.end(); });
  const call = async (method, path, body, ip = '10.0.0.1', cookie = '', extra = {}) => { const r = await h(new Request('https://x.functions.supabase.co/api' + path, { method, headers: { 'x-lm-gate': good, 'x-requested-with': 'fetch', 'content-type': 'application/json', 'x-lm-ip': ip, cookie, ...extra }, body: body ? JSON.stringify(body) : undefined })); return { r, status: r.status, body: await r.json().catch(() => null) }; };
  const ticket = async (kind = 'backup', arg = null, age = 0) => { const x = randomBytes(32).toString('hex'); await sql.unsafe(`INSERT INTO ${ops}.jobs (ticket_hash, kind, arg, created_at) VALUES ($1,$2,$3,$4)`, [createHash('sha256').update(x).digest('hex'), kind, arg, new Date(now() - age)]); return x; };
  const run = async (x) => { const r = await h(new Request('https://x.functions.supabase.co/api/ops/run', { method: 'POST', headers: x ? { 'x-lm-ticket': x } : {}, body: '{}' })); return { status: r.status, body: await r.json() }; };
  const one = async (text, p) => (await sql.unsafe(text, p))[0];
  await call('GET', '/catalog/home');

  await t.test('each kind of action has its own ceiling, and the answer says how long to wait', async () => {
    const many = async (n, ...a) => { const s = []; let last; for (let i = 0; i < n; i++) { last = await call(...a); s.push(last.status); } return { held: s.filter((x) => x === 429).length, last }; };
    const reg = await many(22, 'POST', '/auth/register', { email: 'x' }, '10.1.0.1'); assert.equal(reg.held, 2); assert.ok(Number(reg.last.r.headers.get('retry-after')) > 500);
    assert.equal((await many(17, 'POST', '/auth/forgot', { email: 'yox@example.com', portal: 'buyer' }, '10.1.0.1')).held, 2);
    assert.equal((await many(32, 'POST', '/checkout', {}, '10.1.0.1')).held, 2);
    assert.equal((await call('POST', '/cart/quote', { items: [{ productId: 1, qty: 1 }] }, '10.1.0.1')).status, 200); // still shops
    assert.equal((await call('POST', '/checkout', {}, '10.1.0.2')).status, 400); // another address is not held
    const v6 = []; for (let i = 0; i < 22; i++) v6.push((await call('POST', '/auth/register', { email: 'x' }, `2001:db8:0:1::${i + 1}`)).status); assert.equal(v6.filter((x) => x === 429).length, 2);
    assert.equal((await many(520, 'GET', '/me', null, '10.1.0.3')).held, 20);
    shift += 601000; assert.equal((await call('POST', '/checkout', {}, '10.1.0.1')).status, 400);
  });

  const sid = async (email) => (await call('POST', '/demo/switch', { email }, '10.2.0.1')).r.headers.get('set-cookie').split(';')[0];
  await t.test('only a fresh ticket from the database starts a copy, once', async () => {
    for (const x of ['', 'abc', 'f'.repeat(64)]) assert.equal((await run(x)).status, 403);
    assert.equal((await run(await ticket('backup', null, 700000))).status, 403);
    assert.equal((await call('POST', '/ops/run', {})).status, 404); // through the site: no such page
    assert.equal(store.m.size, 0);
  });
  let first;
  await t.test('the copy holds every table but the short-lived keys, and comes back the same', async () => {
    const cookie = await sid('satici5@demo.az');
    assert.equal((await call('POST', '/seller/documents', { kind: 'voen', name: 'a.pdf', file: 'data:application/pdf;base64,' + Buffer.from('%PDF-1.7 x').toString('base64') }, '10.2.0.1', cookie)).status, 201);
    await sql.unsafe(`INSERT INTO ${schema}.emails (to_addr, kind, subject, body, status, next_at, created_at) VALUES ('a@example.com','password_reset','x','/reset#buyer.SECRET','sent','x','x')`);
    const x = await ticket(); const r = await run(x); assert.equal(r.status, 200); first = r.body.path; assert.equal(r.body.papers, 1); assert.equal((await run(x)).status, 403);
    assert.deepEqual((await run(await ticket())).body, { skipped: true }); // the second timer of the night
    shift += 11 * 3600000; assert.ok((await run(await ticket())).body.path); shift -= 11 * 3600000; // a copy made by hand at noon does not replace the night's
    const text = (await import('node:zlib')).gunzipSync(store.m.get(first)).toString(); assert.ok(!/SECRET|"t":"sessions"|"t":"login_attempts"/.test(text)); assert.ok(text.includes('Türkiyə') || text.includes('ə'));
    assert.equal([...store.m.keys()].filter((k) => k.startsWith('papers/')).length, 1);

    const before = await one(`SELECT COUNT(*)::int AS n, SUM(price_qepik)::int AS s FROM ${schema}.products`);
    await sql.unsafe(`UPDATE ${schema}.products SET price_qepik=1`); // the accident
    const back = await run(await ticket('restore', first)); assert.equal(back.status, 200); assert.equal(back.body.counts.products, before.n);
    assert.deepEqual(await one(`SELECT COUNT(*)::int AS n, SUM(price_qepik)::int AS s FROM ${schema}_restore.products`), before);
    for (const tb of ['users', 'sellers', 'orders', 'order_items', 'ledger_entries', 'product_attribute_values', 'audit_log', 'settings', 'categories', 'commission_rules']) {
      const hash = async (s) => (await one(`SELECT md5(COALESCE(string_agg(to_jsonb(x)::text, '|' ORDER BY to_jsonb(x)::text), '')) AS h FROM ${s}.${tb} x`)).h; assert.equal(await hash(schema + '_restore'), await hash(schema), tb); }
    assert.equal((await one(`INSERT INTO ${schema}_restore.brands (name) VALUES ('yeni') RETURNING id > (SELECT COUNT(*) FROM ${schema}.brands) AS ok`)).ok, true); // numbering goes on
    assert.equal((await one(`SELECT COUNT(*)::int AS n FROM ${schema}_restore.sessions`)).n, 0);
    assert.equal((await run(await ticket('restore', '../x'))).status, 500);
  });
  await t.test('a failed copy is reported to the admin once a day, and a timer that stopped is noticed', async () => {
    const notes = async () => (await one(`SELECT COUNT(*)::int AS n FROM ${schema}.notifications WHERE text='Gündəlik ehtiyat nüsxə alınmadı'`)).n;
    shift += 86400000; store.broken = true;
    assert.equal((await run(await ticket())).status, 500); assert.equal((await run(await ticket())).status, 500); assert.equal(await notes(), 1);
    store.broken = false; assert.equal((await run(await ticket())).status, 200);
    shift += 1.6 * 86400000; await call('GET', '/catalog/home'); await Promise.all(waiting); assert.equal(await notes(), 2);
    assert.ok((await call('GET', '/notifications', null, '10.2.0.1', await sid('admin@demo.az'))).status === 200);
  });
  await t.test('fourteen copies stay, and a removed paper leaves with the last copy that names it', async () => {
    await sql.unsafe(`DELETE FROM ${schema}.seller_documents`);
    for (let i = 0; i < 16; i++) { shift += 86400000; assert.equal((await run(await ticket())).status, 200); if (i === 12) assert.equal([...store.m.keys()].filter((k) => k.startsWith('papers/')).length, 1); }
    assert.equal([...store.m.keys()].filter((k) => k.startsWith('db/')).length, 14); assert.ok(!store.m.has(first)); assert.equal([...store.m.keys()].filter((k) => k.startsWith('papers/')).length, 0);
    assert.equal((await one(`SELECT COUNT(*)::int AS n FROM ${ops}.backups`)).n, 14);
  });
});
