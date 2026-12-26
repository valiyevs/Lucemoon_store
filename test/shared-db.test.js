// What a shared database adds: several requests at the same moment, each on its own connection, and seller photos by address.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, buyer, isPg } from './helpers.js';
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

test('every read page of the three cabinets answers', async () => {
  const s = await setup();
  const [b, sel, adm] = [await s.login('alici@demo.az'), await s.login('satici1@demo.az'), await s.login('admin@demo.az')];
  const pages = [[null, ['/me', '/catalog/home', '/catalog/categories', '/catalog/products', '/catalog/products/1']], [b, ['/me', '/notifications', '/account/orders']],
    [sel, ['/me', '/notifications', '/seller/dashboard', '/seller/products', '/seller/products/1', '/seller/orders', '/seller/finance', '/seller/store', '/seller/staff']],
    [adm, ['/admin/reports', '/admin/sellers', '/admin/moderation', '/admin/categories', '/admin/settings', '/admin/orders', '/admin/payouts', '/admin/payouts/export', '/admin/audit', '/admin/ledger/check']]];
  for (const [tok, list] of pages) for (const p of list) { const r = await s.call('GET', p, {}, tok); assert.equal(r.status, 200, p + ' ' + JSON.stringify(r.body).slice(0, 200)); }
  for (const q of [{ category: 'kabel' }, { q: 'avtomat 16a' }, { seller: 'volt-elektrik' }, { category: 'avtomat', brand: 'ABB', sort: 'price_asc' }]) assert.ok((await s.call('GET', '/catalog/products', {}, null, q)).body.total > 0, JSON.stringify(q));
  const dup = await s.call('POST', '/seller/products/1/duplicate', {}, sel); assert.equal(dup.status, 201);
  assert.deepEqual((await s.call('GET', '/seller/products/' + dup.body.id, {}, sel)).body.attrs, (await s.call('GET', '/seller/products/1', {}, sel)).body.attrs);
});

test('seller photo is served by address, before approval only to the store and the admin', async () => {
  const s = await setup({ imageUrls: true });
  const sel = await s.login('satici3@demo.az'), other = await s.login('satici1@demo.az'), adm = await s.login('admin@demo.az');
  const cats = (await s.call('GET', '/catalog/categories')).body; const c = cats.find((x) => x.slug === 'montaj');
  const attributes = Object.fromEntries(c.attributes.map((a) => [a.key, a.type === 'number' ? 1 : a.type === 'enum' ? a.enum_values[0] : a.type === 'bool' ? true : 'x']));
  const made = await s.call('POST', '/seller/products', { category_id: c.id, brand: 'Yeni', title: 'Şəkilli məhsul', sku: 'IMG-1', price: '5', stock: 3, warranty_months: 12, country: 'AZ', image: PNG, attributes }, sel);
  assert.equal(made.status, 201, JSON.stringify(made.body));
  const mine = (await s.call('GET', '/seller/products', {}, sel)).body.find((p) => p.id === made.body.id);
  assert.match(mine.image, new RegExp('^/api/images/' + made.body.id + '\\?v=\\w+$'));
  const path = '/images/' + made.body.id;
  assert.equal((await s.call('GET', path)).status, 404); assert.equal((await s.call('GET', path, {}, other)).status, 404);
  assert.equal((await s.call('GET', path, {}, sel)).file.type, 'image/png'); assert.equal((await s.call('GET', path, {}, adm)).file.open, false);
  await s.call('POST', `/admin/products/${made.body.id}/decision`, { decision: 'approve' }, adm);
  const pub = await s.call('GET', path); assert.equal(pub.file.open, true); assert.equal(pub.file.base64, PNG.split(',')[1]);
  assert.equal((await s.call('GET', '/images/1')).status, 404);
});

test('several buyers and clicks at the same moment', { skip: !isPg && 'needs PostgreSQL (TEST_PG_URL)' }, async (t) => {
  const s = await setup(); const { sql, wrapPg } = s.pg;
  // like the hosted server: each request has its own connection and app
  const hit = async (method, path, body, token = null) => { const c = await sql.reserve(); try { return await s.make(wrapPg(c)).handle({ method, path, body, token, query: {} }); } finally { c.release(); } };
  const sum = async (q, p) => (await s.db.get(q, p)).v;
  await t.test('the last pieces are not sold twice', async () => {
    await s.db.run('UPDATE products SET stock=3 WHERE id=1');
    const rs = await Promise.all(Array.from({ length: 6 }, () => hit('POST', '/checkout', { items: [{ productId: 1, qty: 1 }], buyer, paymentMethod: 'cod' })));
    assert.equal(rs.filter((r) => r.status === 200).length, 3); assert.equal(rs.filter((r) => r.status === 409).length, 3);
    assert.equal(await sum('SELECT stock AS v FROM products WHERE id=1'), 0);
  });
  await t.test('orders with the same products in another order do not block each other', async () => {
    const a = [{ productId: 10, qty: 1 }, { productId: 30, qty: 1 }, { productId: 40, qty: 1 }];
    const rs = await Promise.all(Array.from({ length: 9 }, (_, i) => hit('POST', '/checkout', { items: i % 2 ? a : [...a].reverse(), buyer, paymentMethod: 'cod' })));
    assert.deepEqual(rs.map((r) => r.status), rs.map(() => 200));
  });
  await t.test('paying and cancelling twice moves the money once', async () => {
    const before = await sum('SELECT stock AS v FROM products WHERE id=11'); await s.db.run('UPDATE products SET stock=5 WHERE id=11');
    const o = (await hit('POST', '/checkout', { items: [{ productId: 11, qty: 2 }], buyer, paymentMethod: 'card' })).body;
    await Promise.all([1, 2, 3].map(() => hit('POST', `/payments/${o.paymentRef}/mock-pay`, { outcome: 'success' })));
    assert.equal(await sum("SELECT COUNT(*) AS v FROM ledger_entries WHERE kind='payment'"), 2);
    const rs = await Promise.all([1, 2, 3].map(() => hit('POST', `/orders/${o.number}/cancel`, { phone: buyer.phone })));
    assert.equal(rs.filter((r) => r.status === 200).length, 1, JSON.stringify(rs.map((r) => r.status)));
    assert.equal(await sum('SELECT stock AS v FROM products WHERE id=11'), 5);
    assert.equal(await sum("SELECT COUNT(*) AS v FROM ledger_entries WHERE kind='refund'"), 2);
    assert.equal(await sum('SELECT refunded_qepik AS v FROM payments WHERE provider_ref=?', [o.paymentRef]), o.total_qepik); void before;
  });
  await t.test('one balance is paid out once', async () => {
    const adm = await s.login('admin@demo.az'), sel = await s.login('satici3@demo.az');
    const o = (await hit('POST', '/checkout', { items: [{ productId: 40, qty: 1 }], buyer, paymentMethod: 'card' })).body; await hit('POST', `/payments/${o.paymentRef}/mock-pay`, {});
    const so = (await hit('GET', '/seller/orders', {}, sel)).body.find((x) => x.number === o.number);
    for (const [to, extra] of [['accepted'], ['packed'], ['shipped', { tracking: 'T1' }], ['delivered']]) assert.equal((await hit('POST', `/seller/orders/${so.id}/status`, { to, ...extra }, sel)).status, 200);
    await hit('POST', '/admin/release-holds', {}, adm);
    const rs = await Promise.all([1, 2, 3].map(() => hit('POST', '/admin/payouts', { seller_id: so.seller_id, off_day: true }, adm)));
    assert.deepEqual(rs.map((r) => r.status).sort(), [201, 409, 409]);
    const id = rs.find((r) => r.status === 201).body.id;
    assert.deepEqual((await Promise.all([1, 2].map(() => hit('POST', `/admin/payouts/${id}/paid`, {}, adm)))).map((r) => r.status).sort(), [200, 404]);
    assert.deepEqual((await hit('GET', '/admin/ledger/check', {}, adm)).body, []);
  });
  await t.test('password guesses sent at once are counted', async () => {
    const rs = await Promise.all(Array.from({ length: 12 }, () => hit('POST', '/auth/login', { email: 'admin@demo.az', password: 'x', portal: 'admin' })));
    assert.equal(rs.filter((r) => r.status === 401).length, 5); assert.equal(rs.filter((r) => r.status === 429).length, 7);
  });
});
