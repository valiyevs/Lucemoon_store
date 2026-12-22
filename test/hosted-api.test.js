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
  const make = () => makeHandler({ postgres, dbUrl: PG, vercel: VERCEL, environments: ENVIRONMENTS, schema, fetchKeys: async () => ({ keys: [jwk] }) });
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
    const o = (await call(h1, 'POST', '/checkout', { items: [{ productId: 40, qty: 1 }], buyer: { name: 'Test Alıcı', phone: '+994501234567', city: 'Bakı', address: 'Test küçəsi 1' }, paymentMethod: 'cod' })).body;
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
  await t.test('too many attempts from one address', async () => {
    const rs = []; for (let i = 0; i < 65; i++) rs.push((await call(h1, 'GET', '/orders/EM-000000-00000' + i, null, { head: { 'x-lm-ip': '10.0.0.9' } })).status);
    assert.equal(rs.filter((x) => x === 404).length, 60); assert.equal(rs.at(-1), 429);
  });
});
