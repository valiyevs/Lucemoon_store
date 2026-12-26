// The hosted API as the site calls it: identity token, cookie, first run, shared data between two people.
import test from 'node:test';
import assert from 'node:assert/strict';
const PG = process.env.TEST_PG_URL;
test('hosted API', { skip: !PG && 'needs PostgreSQL (TEST_PG_URL)' }, async (t) => {
  const { default: postgres } = await import(process.env.TEST_PG_DRIVER || 'postgres');
  const { makeHandler } = await import('../supabase/functions/api/server.js');
  const { ENVIRONMENTS, VERCEL } = await import('../supabase/functions/api/config.js');
  const { pgSchema } = await import('../src/db/postgres.js'); const { SCHEMA } = await import('../src/core/schema.js');
  const schema = 'h_' + Math.random().toString(36).slice(2, 10); const adminSql = postgres(PG, { max: 1, onnotice() {} }); await adminSql.unsafe(pgSchema(SCHEMA, schema));
  const { publicKey, privateKey } = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const jwk = { ...(await crypto.subtle.exportKey('jwk', publicKey)), kid: 'k1' }; const b64 = (x) => Buffer.from(x).toString('base64url');
  const token = async (over = {}) => { const head = b64(JSON.stringify({ alg: 'RS256', kid: 'k1' })) + '.' + b64(JSON.stringify({ iss: 'https://oidc.vercel.com/' + VERCEL.team, aud: 'https://vercel.com/' + VERCEL.team, project_id: VERCEL.projectId, environment: 'preview', exp: Date.now() / 1000 + 600, ...over }));
    return head + '.' + b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, new TextEncoder().encode(head))); };
  const box = new Map(), files = { put: async (k, b, type) => { box.set(k, b); }, get: async (k) => box.get(k) || null, del: async (k) => { box.delete(k); } }; const outbox = [], waiting = [];
  const make = () => makeHandler({ postgres, dbUrl: PG, vercel: VERCEL, environments: ENVIRONMENTS, schema, files, sendMail: async (m) => { outbox.push(m); }, later: (p) => { waiting.push(p); }, fetchKeys: async () => ({ keys: [jwk] }) });
  const h1 = make(), h2 = make(); // two server processes
  t.after(async () => { await h1.close(); await h2.close(); await adminSql.unsafe(`DROP SCHEMA ${schema} CASCADE`); await adminSql.end(); });
  const good = await token();
  const call = async (h, method, path, body, { cookie = '', gate = good, head = {} } = {}) => { const r = await h(new Request('https://x.functions.supabase.co/api' + path, { method, headers: { 'x-lm-gate': gate, 'x-requested-with': 'fetch', 'content-type': 'application/json', cookie, 'x-lm-ip': '10.0.0.1', ...head }, body: body ? JSON.stringify(body) : undefined })); return { r, status: r.status, body: await r.json().catch(() => null) }; };

  await t.test('strangers and other environments are refused', async () => {
    for (const gate of ['', 'a.b.c', good.slice(0, -6) + 'AAAAAA', await token({ project_id: 'prj_other' }), await token({ environment: 'production' }), await token({ environment: 'constructor' }), await token({ exp: 1 }), await token({ iss: 'https://evil.example' }), await token({ aud: 'x' })])
      assert.equal((await call(h1, 'GET', '/catalog/home', null, { gate })).status, 403);
    assert.equal((await call(h1, 'POST', '/cart/quote', { items: [] }, { head: { 'x-requested-with': 'x' } })).status, 403);
  });
  await t.test('an empty database is filled once, even when two processes start together', async () => {
    const [a, b] = await Promise.all([call(h1, 'GET', '/catalog/home'), call(h2, 'GET', '/catalog/home')]);
    assert.equal(a.status, 200); assert.deepEqual(a.body.categories, b.body.categories); assert.equal(a.body.categories.length, 8);
    assert.equal((await call(h1, 'GET', '/catalog/products')).body.total, 65);
  });
  await t.test('an order from one person reaches the store on another device, and its status comes back', async () => {
    const cart = { items: [{ productId: 40, qty: 1 }], buyer: { name: 'Test Alıcı', phone: '+994501234567', city: 'Bakı', address: 'Test küçəsi 1' }, paymentMethod: 'cod' };
    assert.equal((await call(h1, 'POST', '/checkout', cart)).body.error, 'sample_goods'); // a passer-by can't order from a sample store
    const me = (await call(h1, 'POST', '/demo/switch', { email: 'alici@demo.az' })).r.headers.get('set-cookie').split(';')[0];
    const o = (await call(h1, 'POST', '/checkout', cart, { cookie: me })).body;
    const sw = await call(h2, 'POST', '/demo/switch', { email: 'satici3@demo.az' }); const set = sw.r.headers.get('set-cookie');
    assert.match(set, /^sid=[0-9a-f]{64}; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=1209600$/); const cookie = set.split(';')[0];
    const so = (await call(h2, 'GET', '/seller/orders', null, { cookie })).body.find((x) => x.number === o.number); assert.ok(so);
    assert.equal((await call(h2, 'POST', `/seller/orders/${so.id}/status`, { to: 'accepted' }, { cookie })).status, 200);
    assert.equal((await call(h1, 'GET', `/orders/${o.number}?phone=%2B994501234567`)).body.sub_orders[0].status, 'accepted');
    assert.equal((await call(h1, 'GET', '/seller/orders', null, { cookie })).status, 200); assert.equal((await call(h1, 'GET', '/admin/orders', null, { cookie })).status, 401);
  });
  await t.test('the role switch opens sample accounts only', async () => {
    assert.equal((await call(h1, 'POST', '/auth/register', { name: 'Real Adam', email: 'real@example.com', phone: '+994501112233', password: 'uzun-parol-1' })).status, 200);
    assert.equal((await call(h1, 'POST', '/demo/switch', { email: 'real@example.com' })).status, 404);
  });
  await t.test('a forgotten password: the letter goes out once after the answer, and the link works on another process', async () => {
    const ip = { head: { 'x-lm-ip': '10.0.0.2' } };
    const r = await call(h1, 'POST', '/auth/forgot', { email: 'real@example.com', portal: 'buyer' }, ip); assert.equal(r.status, 200);
    await Promise.all([...waiting, call(h2, 'GET', '/me')]); await Promise.all(waiting);
    const got = outbox.filter((m) => /bərpası/.test(m.subject)); assert.equal(got.length, 1); assert.equal(got[0].to, 'real@example.com');
    const token = /#buyer\.(\w+)/.exec(got[0].text)[1];
    const rs = await Promise.all([h1, h2, h1].map((h) => call(h, 'POST', '/auth/reset', { token, new_password: 'yeni-uzun-parol' }, ip))); assert.deepEqual(rs.map((x) => x.status).sort(), [200, 410, 410]);
    assert.equal((await call(h2, 'POST', '/auth/login', { email: 'real@example.com', password: 'yeni-uzun-parol', portal: 'buyer' }, ip)).status, 200);
  });
  await t.test('a store paper of almost 3 MB goes in and comes back as a download', async () => {
    const sid = async (email) => (await call(h1, 'POST', '/demo/switch', { email }, { head: { 'x-lm-ip': '10.0.0.3' } })).r.headers.get('set-cookie').split(';')[0];
    const cookie = await sid('satici5@demo.az'); const pdf = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(2.9 * 1024 * 1024, 7)]);
    const up = await call(h1, 'POST', '/seller/documents', { kind: 'voen', name: 'VÖEN sənədi.pdf', file: 'data:application/pdf;base64,' + pdf.toString('base64') }, { cookie }); assert.equal(up.status, 201);
    const get = (c) => h2(new Request('https://x.functions.supabase.co/api/documents/' + up.body.id, { headers: { 'x-lm-gate': good, cookie: c } }));
    const back = await get(await sid('admin@demo.az')); assert.equal(back.status, 200); assert.equal(back.headers.get('cache-control'), 'private, no-store'); assert.match(back.headers.get('content-disposition'), /^attachment; filename\*=UTF-8''V%C3%96EN%20s/);
    assert.ok(Buffer.from(await back.arrayBuffer()).equals(pdf)); assert.equal((await get(await sid('satici1@demo.az'))).status, 404);
    assert.equal((await call(h1, 'POST', '/checkout', { x: 'y'.repeat(2.1e6) })).status, 413);
  });
  await t.test('the live settings, switched on in a test only: own tables, no sample orders, no switch, cash only, a real administrator', async () => {
    const { LIVE } = await import('../supabase/functions/api/config.js'); assert.deepEqual(Object.keys(ENVIRONMENTS), ['preview']); // not on for the real site
    const live = schema + '_live'; await adminSql.unsafe(pgSchema(SCHEMA, live)); const secrets = { LIVE_ADMIN_EMAIL: 'Sahib@Example.com', LIVE_ADMIN_PASSWORD: 'uzun-admin-parolu' };
    const h = makeHandler({ postgres, dbUrl: PG, vercel: VERCEL, environments: { ...ENVIRONMENTS, production: { ...LIVE, schema: live } }, schema, files, secret: (k) => secrets[k], fetchKeys: async () => ({ keys: [jwk] }) });
    try {
      const gate = await token({ environment: 'production' }), at = (method, path, body, over = {}) => call(h, method, path, body, { gate, head: { 'x-lm-ip': '10.0.0.7' }, ...over });
      const home = (await at('GET', '/catalog/home')).body; assert.equal(home.samples, 65); assert.ok(home.sellers.every((s) => s.sample));
      assert.equal((await adminSql.unsafe(`SELECT COUNT(*)::int AS n FROM ${live}.orders`))[0].n, 0); assert.ok((await adminSql.unsafe(`SELECT COUNT(*)::int AS n FROM ${schema}.orders`))[0].n > 0);
      assert.equal((await at('POST', '/demo/switch', { email: 'alici@demo.az' })).status, 404);
      assert.equal((await at('POST', '/checkout', { items: [{ productId: 40, qty: 1 }], buyer: { name: 'Test Alıcı', phone: '+994501234567', city: 'Bakı', address: 'Test küçəsi 1' }, paymentMethod: 'cod' })).body.error, 'sample_goods');
      for (const [email, password, portal, status] of [['sahib@example.com', 'uzun-admin-parolu', 'admin', 200], ['admin@demo.az', 'demo1234', 'admin', 401], ['satici1@demo.az', 'locked$', 'seller', 401]]) assert.equal((await at('POST', '/auth/login', { email, password, portal })).status, status);
      assert.equal((await adminSql.unsafe(`SELECT COUNT(*)::int AS n FROM ${live}.users WHERE role='admin'`))[0].n, 1);
      assert.equal((await call(h, 'GET', '/catalog/home')).status, 200); // the test address still answers from its own tables
    } finally { await h.close(); await adminSql.unsafe(`DROP SCHEMA ${live} CASCADE`); }
  });
  await t.test('too many attempts from one address', async () => {
    const rs = []; for (let i = 0; i < 65; i++) rs.push((await call(h1, 'GET', '/orders/EM-000000-00000' + i, null, { head: { 'x-lm-ip': '10.0.0.9' } })).status);
    assert.equal(rs.filter((x) => x === 404).length, 60); assert.equal(rs.at(-1), 429);
  });
});
