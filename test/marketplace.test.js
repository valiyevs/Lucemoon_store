import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, buyer } from './helpers.js';

test('seller A cannot read or change seller B products, orders or finances', async () => {
  const { call, login, db } = await setup();
  const a = await login('satici1@demo.az');
  const bProduct = (await db.get('SELECT id FROM products WHERE seller_id=2 LIMIT 1')).id;
  assert.equal((await call('GET', `/seller/products/${bProduct}`, {}, a)).status, 404);
  assert.equal((await call('PATCH', `/seller/products/${bProduct}`, { price: '1' }, a)).status, 404);
  assert.equal((await call('PUT', `/seller/products/${bProduct}`, { title: 'x' }, a)).status, 404);
  const list = (await call('GET', '/seller/products', {}, a)).body;
  assert.ok(list.every((p) => p.seller_id === 1));
  // a seller_id in the body is ignored: the product lands in the session's store
  const created = await call('POST', '/seller/products', { seller_id: 2, category_id: 1, brand: 'ABB', title: 'Test kabel', sku: 'T-1', price: '10', stock: 5, warranty_months: 12, country: 'AZ', attributes: { section: '2.5', cores: 3, material: 'Mis' } }, a);
  assert.equal(created.status, 201);
  assert.equal((await db.get('SELECT seller_id FROM products WHERE id=?', [created.body.id])).seller_id, 1);
  const o = await call('POST', '/checkout', { items: [{ productId: bProduct, qty: 1 }], buyer, paymentMethod: 'cod' });
  const bOrder = (await db.get('SELECT so.id FROM seller_orders so JOIN orders o ON o.id=so.order_id WHERE o.number=?', [o.body.number])).id;
  assert.equal((await call('POST', `/seller/orders/${bOrder}/status`, { to: 'accepted' }, a)).status, 404);
  assert.ok((await call('GET', '/seller/orders', {}, a)).body.every((x) => x.seller_id === 1));
  const buyerTok = await login('alici@demo.az');
  const f = await call('GET', '/seller/finance', {}, buyerTok);
  assert.equal(f.status, 401); assert.equal(f.body.portal, 'seller'); // a buyer session never opens the seller cabinet
  const r = await call('GET', '/admin/reports', {}, a);
  assert.equal(r.status, 401); assert.equal(r.body.portal, 'admin');
});

test('multi-seller card checkout splits into sub-orders, payment, delivery and payout balance', async () => {
  const { call, login, db } = await setup();
  const p1 = await db.get("SELECT * FROM products WHERE seller_id=1 AND status='approved' AND category_id=(SELECT id FROM categories WHERE slug='avtomat') LIMIT 1");
  const p2 = await db.get("SELECT * FROM products WHERE seller_id=2 AND status='approved' LIMIT 1");
  const stock1 = p1.stock;
  const co = await call('POST', '/checkout', { items: [{ productId: p1.id, qty: 2 }, { productId: p2.id, qty: 1 }], buyer, paymentMethod: 'card' });
  assert.equal(co.status, 200, JSON.stringify(co.body));
  const subs = await db.all('SELECT * FROM seller_orders WHERE order_id=(SELECT id FROM orders WHERE number=?)', [co.body.number]);
  assert.equal(subs.length, 2);
  assert.ok(subs.every((s) => s.status === 'pending_payment'));
  assert.equal((await db.get('SELECT stock FROM products WHERE id=?', [p1.id])).stock, stock1 - 2);
  // commission: avtomat 6%
  const s1 = subs.find((s) => s.seller_id === 1);
  assert.equal(s1.commission_qepik, Math.round(p1.price_qepik * 2 * 0.06));
  // the webhook is signed and idempotent
  const pay = await call('POST', `/payments/${co.body.paymentRef}/mock-pay`, { outcome: 'success' });
  assert.equal(pay.status, 200);
  assert.equal((await call('POST', '/payments/webhook/mock', {}, null, {})).status, 401);
  assert.ok((await db.all('SELECT status FROM seller_orders WHERE order_id=(SELECT id FROM orders WHERE number=?)', [co.body.number])).every((s) => s.status === 'paid'));
  const seller = await login('satici1@demo.az');
  for (const [to, extra] of [['accepted'], ['packed'], ['shipped', { tracking: 'TRK1' }], ['delivered']]) {
    const r = await call('POST', `/seller/orders/${s1.id}/status`, { to, ...extra }, seller);
    assert.equal(r.status, 200, to + JSON.stringify(r.body));
  }
  assert.equal((await call('POST', `/seller/orders/${s1.id}/status`, { to: 'accepted' }, seller)).status, 409);
  const fin = (await call('GET', '/seller/finance', {}, seller)).body;
  assert.equal(fin.balance.pending, s1.items_qepik + s1.delivery_fee_qepik - s1.commission_qepik);
  assert.equal(fin.balance.available, 0);
  const admin = await login('admin@demo.az');
  assert.equal((await call('POST', '/admin/payouts', { seller_id: 1, off_day: true }, admin)).status, 409); // still on hold
  await call('POST', '/admin/release-holds', {}, admin);
  const po = await call('POST', '/admin/payouts', { seller_id: 1, off_day: true }, admin);
  assert.equal(po.status, 201);
  assert.equal((await call('GET', '/seller/finance', {}, seller)).body.balance.available, 0);
  assert.deepEqual((await call('GET', '/admin/ledger/check', {}, admin)).body, []);
  const csv = (await call('GET', '/admin/payouts/export', {}, admin)).body.csv;
  assert.match(csv, /AZ21NABZ/);
});

test('seller rejection of a paid order refunds and restocks', async () => {
  const { call, login, db } = await setup();
  const p = await db.get("SELECT * FROM products WHERE seller_id=3 AND status='approved' LIMIT 1");
  const co = await call('POST', '/checkout', { items: [{ productId: p.id, qty: 1 }], buyer, paymentMethod: 'card' });
  await call('POST', `/payments/${co.body.paymentRef}/mock-pay`, { outcome: 'success' });
  const so = await db.get('SELECT id FROM seller_orders WHERE order_id=(SELECT id FROM orders WHERE number=?)', [co.body.number]);
  const s = await login('satici3@demo.az');
  assert.equal((await call('POST', `/seller/orders/${so.id}/status`, { to: 'rejected' }, s)).status, 400); // reason required
  assert.equal((await call('POST', `/seller/orders/${so.id}/status`, { to: 'rejected', reason: 'Stokda qalmayıb' }, s)).status, 200);
  assert.equal((await db.get('SELECT stock FROM products WHERE id=?', [p.id])).stock, p.stock);
  assert.equal((await db.get('SELECT status FROM payments WHERE provider_ref=?', [co.body.paymentRef])).status, 'refunded');
  const cash = (await db.get("SELECT SUM(amount_qepik) AS v FROM ledger_entries WHERE account='platform_cash'")).v;
  assert.equal(cash, 0);
});

test('failed card payment cancels and restocks; COD delivery books commission owed', async () => {
  const { call, login, db } = await setup();
  const p = await db.get("SELECT * FROM products WHERE seller_id=2 AND status='approved' LIMIT 1");
  const co = await call('POST', '/checkout', { items: [{ productId: p.id, qty: 2 }], buyer, paymentMethod: 'card' });
  await call('POST', `/payments/${co.body.paymentRef}/mock-pay`, { outcome: 'fail' });
  assert.equal((await db.get('SELECT stock FROM products WHERE id=?', [p.id])).stock, p.stock);
  assert.equal((await db.get('SELECT status FROM orders WHERE number=?', [co.body.number])).status, 'cancelled');
  const cod = await call('POST', '/checkout', { items: [{ productId: p.id, qty: 1 }], buyer, paymentMethod: 'cod' });
  const so = await db.get('SELECT * FROM seller_orders WHERE order_id=(SELECT id FROM orders WHERE number=?)', [cod.body.number]);
  assert.equal(so.status, 'placed');
  const s = await login('satici2@demo.az');
  for (const [to, extra] of [['accepted'], ['packed'], ['shipped', { tracking: 'X' }], ['delivered']]) await call('POST', `/seller/orders/${so.id}/status`, { to, ...extra }, s);
  const fin = (await call('GET', '/seller/finance', {}, s)).body;
  assert.equal(fin.balance.available, -so.commission_qepik);
});

test('onboarding: unapproved seller cannot list products; admin approval and moderation', async () => {
  const { call, login, db } = await setup();
  const reg = await call('POST', '/auth/register', { name: 'Yeni Satıcı', email: 'new@x.az', phone: '0501112233', password: 'longpassword' });
  assert.equal(reg.status, 200);
  const tok = reg.setToken;
  assert.equal((await call('POST', '/seller/apply', { store_name: 'Test Mağaza', legal_type: 'company', voen: '123', iban: 'x', legal_address: 'Bakı 1', contact_phone: '+994501112233' }, tok)).body.field, 'voen');
  const ap = await call('POST', '/seller/apply', { store_name: 'Test Mağaza', legal_type: 'company', voen: '1234567890', iban: 'AZ21NABZ00000000137010001944', legal_address: 'Bakı, test 1', contact_phone: '+994501112233' }, tok);
  assert.equal(ap.status, 201);
  const prod = { category_id: 4, brand: 'Philips', title: 'LED lampa test', sku: 'L-1', price: '3.50', stock: 10, warranty_months: 12, country: 'Polşa', attributes: { lamp: 'Lampa', power: 9 } };
  assert.equal((await call('POST', '/seller/products', prod, tok)).body.error, 'seller_not_approved');
  const admin = await login('admin@demo.az');
  assert.equal((await call('POST', `/admin/sellers/${ap.body.id}/decision`, { decision: 'approve' }, admin)).status, 200);
  const missing = await call('POST', '/seller/products', { ...prod, attributes: { lamp: 'Lampa' } }, tok);
  assert.equal(missing.body.field, 'attr_power');
  const ok = await call('POST', '/seller/products', prod, tok);
  assert.equal(ok.status, 201);
  assert.equal((await db.get('SELECT status FROM products WHERE id=?', [ok.body.id])).status, 'pending');
  assert.equal((await call('GET', `/catalog/products/${ok.body.id}`)).status, 404);
  await call('POST', `/admin/products/${ok.body.id}/decision`, { decision: 'approve' }, admin);
  assert.equal((await call('GET', `/catalog/products/${ok.body.id}`)).status, 200);
  const f = (await call('GET', '/catalog/products', {}, null, { category: 'isiq', f_power: '9' })).body;
  assert.ok(f.items.some((p) => p.id === ok.body.id));
});

test('commission rules: seller override beats category beats default', async () => {
  const { call, login, db } = await setup();
  const admin = await login('admin@demo.az');
  const kabel = await db.get("SELECT * FROM products WHERE seller_id=1 AND category_id=1 AND status='approved' LIMIT 1");
  let co = await call('POST', '/checkout', { items: [{ productId: kabel.id, qty: 1 }], buyer, paymentMethod: 'cod' });
  assert.equal((await db.get('SELECT commission_bps FROM order_items ORDER BY id DESC LIMIT 1')).commission_bps, 500);
  await call('PUT', '/admin/sellers/1', { commission_bps: 300 }, admin);
  co = await call('POST', '/checkout', { items: [{ productId: kabel.id, qty: 1 }], buyer, paymentMethod: 'cod' });
  assert.equal((await db.get('SELECT commission_bps FROM order_items ORDER BY id DESC LIMIT 1')).commission_bps, 300);
});

test('cabinets are separate: each account signs in only to its own cabinet', async () => {
  const { call } = await setup();
  const tryLogin = async (email, portal) => (await call('POST', '/auth/login', { email, password: 'demo1234', portal })).status;
  assert.equal(await tryLogin('admin@demo.az', 'admin'), 200);
  assert.equal(await tryLogin('admin@demo.az', 'seller'), 401);
  assert.equal(await tryLogin('admin@demo.az', 'buyer'), 401);
  assert.equal(await tryLogin('satici1@demo.az', 'seller'), 200);
  assert.equal(await tryLogin('satici1@demo.az', 'admin'), 401);
  assert.equal(await tryLogin('satici1@demo.az', 'buyer'), 401);
  assert.equal(await tryLogin('alici@demo.az', 'buyer'), 200);
  assert.equal(await tryLogin('alici@demo.az', 'seller'), 401);
  assert.equal(await tryLogin('alici@demo.az', 'admin'), 401);
  // a seller session cannot use admin routes, an admin session cannot use seller routes
  const adminTok = (await call('POST', '/auth/login', { email: 'admin@demo.az', password: 'demo1234', portal: 'admin' })).setToken;
  assert.equal((await call('GET', '/seller/dashboard', {}, adminTok)).status, 401);
});

test('accounts without a password cannot sign in; password change signs out other devices', async () => {
  const { openDb } = await import('../src/db/node-sqlite.js');
  const { createApp, migrate } = await import('../src/core/app.js');
  const { seed } = await import('../src/core/seed.js');
  const db = openDb(); await migrate(db); await seed(db, { hashes: {} });
  const app = createApp({ db });
  const r = await app.handle({ method: 'POST', path: '/auth/login', body: { email: 'admin@demo.az', password: 'demo1234', portal: 'admin' }, query: {} });
  assert.equal(r.status, 401);
  const { call, login } = await setup();
  const t1 = await login('satici1@demo.az'); const t2 = await login('satici1@demo.az');
  assert.equal((await call('POST', '/auth/password', { current_password: 'wrong', new_password: 'NewPassw0rd!' }, t1)).body.error, 'wrong_password');
  assert.equal((await call('POST', '/auth/password', { current_password: 'demo1234', new_password: 'NewPassw0rd!' }, t1)).status, 200);
  assert.equal((await call('GET', '/seller/dashboard', {}, t1)).status, 200);
  assert.equal((await call('GET', '/seller/dashboard', {}, t2)).status, 401);
  assert.equal((await call('POST', '/auth/login', { email: 'satici1@demo.az', password: 'NewPassw0rd!', portal: 'seller' })).status, 200);
});

test('staff get their own account with a one-time password that must be changed', async () => {
  const { call, login } = await setup();
  const owner = await login('satici1@demo.az');
  const add = await call('POST', '/seller/staff', { name: 'Anbar İşçisi', email: 'anbar@volt.az', role: 'warehouse' }, owner);
  assert.equal(add.status, 201); assert.ok(add.body.temp_password.length >= 12);
  const lg = await call('POST', '/auth/login', { email: 'anbar@volt.az', password: add.body.temp_password, portal: 'seller' });
  assert.equal(lg.status, 200); assert.equal(lg.body.must_change_pw, true);
  const st = lg.setToken;
  assert.equal((await call('PATCH', '/seller/products/1', { stock: 5 }, st)).body.error, 'password_change_required');
  assert.equal((await call('POST', '/auth/password', { current_password: add.body.temp_password, new_password: 'Anbar-2026-ok' }, st)).status, 200);
  assert.equal((await call('GET', '/seller/finance', {}, st)).status, 403); // warehouse cannot see finance
  assert.equal((await call('POST', `/seller/staff/${add.body.id}/remove`, {}, owner)).status, 200);
  assert.equal((await call('GET', '/seller/orders', {}, st)).status, 401);
});

test('seller registration creates the account and the store in one step', async () => {
  const { call, login } = await setup();
  const r = await call('POST', '/auth/register-seller', { name: 'Elçin Quliyev', email: 'elcin@shop.az', phone: '0501112244', password: 'GoodPass123',
    store_name: 'Elçin Elektrik', legal_type: 'entrepreneur', voen: '1234567891', iban: 'AZ15NABZ00000000137010001955', legal_address: 'Bakı, Test küç. 5', contact_phone: '+994501112244' });
  assert.equal(r.status, 201);
  const me = (await call('GET', '/me', {}, r.setToken)).body;
  assert.equal(me.user.portal, 'seller'); assert.equal(me.seller.status, 'pending');
  assert.equal((await call('POST', '/auth/login', { email: 'elcin@shop.az', password: 'GoodPass123', portal: 'buyer' })).status, 401);
});

test('password-free role switch exists only in the in-browser demo', async () => {
  const { call } = await setup();
  assert.equal((await call('POST', '/demo/switch', { email: 'admin@demo.az' })).status, 404);
  const { openDb } = await import('../src/db/node-sqlite.js');
  const { createApp, migrate } = await import('../src/core/app.js');
  const { seed } = await import('../src/core/seed.js');
  const db = openDb(); await migrate(db); await seed(db, { hashes: {} });
  const app = createApp({ db, demo: true });
  const r = await app.handle({ method: 'POST', path: '/demo/switch', body: { email: 'satici1@demo.az' }, query: {} });
  assert.equal(r.status, 200); assert.equal(r.body.portal, 'seller');
  assert.equal((await app.handle({ method: 'GET', path: '/seller/dashboard', body: {}, token: r.setToken, query: {} })).status, 200);
});

test('Google sign-in: new buyer gets an account, a seller only with an existing store e-mail, admin never, bad tokens refused', async () => {
  const { openDb } = await import('../src/db/node-sqlite.js');
  const { createApp, migrate } = await import('../src/core/app.js');
  const { seed } = await import('../src/core/seed.js');
  const db = openDb(); await migrate(db); await seed(db, { hashes: {} });
  const CID = 'test-client.apps.googleusercontent.com';
  const claims = (o) => ({ iss: 'https://accounts.google.com', aud: CID, exp: String(Math.floor(Date.now() / 1000) + 600), email_verified: 'true', name: 'Test', ...o });
  const tokens = new Map();
  const app = createApp({ db, googleClientId: CID, googleVerify: async (t) => { if (!tokens.has(t)) throw new Error('bad'); return tokens.get(t); } });
  const g = (cred, portal) => app.handle({ method: 'POST', path: '/auth/google', body: { credential: cred, portal }, query: {} });
  tokens.set('new', claims({ email: 'Yeni@Gmail.com' }));
  const r = await g('new', 'buyer'); assert.equal(r.status, 200); assert.ok(r.setToken);
  assert.equal((await db.get("SELECT role FROM users WHERE email='yeni@gmail.com'")).role, 'buyer');
  assert.equal((await g('new', 'buyer')).status, 200); // second time: same account
  assert.equal((await db.all("SELECT id FROM users WHERE email='yeni@gmail.com'")).length, 1);
  assert.equal((await g('new', 'seller')).status, 403); // no store with this e-mail
  tokens.set('sample', claims({ email: 'satici1@demo.az' })); assert.equal((await g('sample', 'seller')).status, 403); // a sample account is nobody's Google account
  await db.run("UPDATE users SET email='sahib@example.com' WHERE email='satici1@demo.az'");
  tokens.set('seller', claims({ email: 'sahib@example.com' }));
  const s = await g('seller', 'seller'); assert.equal(s.status, 200);
  assert.equal((await app.handle({ method: 'GET', path: '/seller/dashboard', body: {}, token: s.setToken, query: {} })).status, 200);
  tokens.set('admin', claims({ email: 'admin@demo.az' }));
  assert.equal((await g('admin', 'admin')).status, 403); // admin portal ignored → buyer portal, admin account refused
  tokens.set('aud', claims({ email: 'x@gmail.com', aud: 'other' })); assert.equal((await g('aud', 'buyer')).status, 401);
  tokens.set('unv', claims({ email: 'y@gmail.com', email_verified: 'false' })); assert.equal((await g('unv', 'buyer')).status, 401);
  tokens.set('old', claims({ email: 'z@gmail.com', exp: '1000' })); assert.equal((await g('old', 'buyer')).status, 401);
  assert.equal((await g('forged', 'buyer')).status, 401);
  const off = createApp({ db });
  assert.equal((await off.handle({ method: 'POST', path: '/auth/google', body: { credential: 'new' }, query: {} })).status, 404);
});

test('Google token signature: real RS256 check against the published keys', async () => {
  const { googleVerifier } = await import('../src/core/google.js');
  const kp = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const pub = await crypto.subtle.exportKey('jwk', kp.publicKey);
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const sign = async (claims, kid = 'k1') => { const d = enc({ alg: 'RS256', kid, typ: 'JWT' }) + '.' + enc(claims);
    return d + '.' + Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', kp.privateKey, new TextEncoder().encode(d))).toString('base64url'); };
  let fetched = 0;
  const verify = googleVerifier({ fetchKeys: async () => { fetched++; return { keys: [{ ...pub, kid: 'k1' }] }; } });
  const t = await sign({ email: 'a@gmail.com', aud: 'x' });
  assert.equal((await verify(t)).email, 'a@gmail.com');
  const [h, p, s] = t.split('.');
  await assert.rejects(verify(h + '.' + enc({ email: 'admin@demo.az', aud: 'x' }) + '.' + s)); // changed claims
  await assert.rejects(verify(await sign({ email: 'a@gmail.com' }, 'other'))); // unknown key
  await assert.rejects(verify(enc({ alg: 'none', kid: 'k1' }) + '.' + p + '.')); // unsigned
  assert.ok(fetched >= 1);
});

/* audit of 22 Dec 2026 */
const live = async (db, seller) => await db.get("SELECT * FROM products WHERE seller_id=? AND status='approved' LIMIT 1", [seller]);
const subsOf = async (db, number) => await db.all('SELECT * FROM seller_orders WHERE order_id=(SELECT id FROM orders WHERE number=?) ORDER BY id', [number]);

test('a payment is reachable only by its random reference and does not reveal the buyer', async () => {
  const { call, db } = await setup();
  const co = await call('POST', '/checkout', { items: [{ productId: (await live(db, 1)).id, qty: 1 }], buyer, paymentMethod: 'card' });
  assert.equal((await call('GET', '/payments/1')).status, 404);
  assert.equal((await call('POST', '/payments/1/mock-pay', { outcome: 'success' })).status, 404);
  const p = (await call('GET', '/payments/' + co.body.paymentRef)).body;
  assert.equal(p.number, co.body.number); assert.ok(!JSON.stringify(p).includes(buyer.phone));
});

test('an unpaid card order gives the stock back after an hour; money that comes late is refunded', async () => {
  let t = Date.parse('2026-12-22T10:00:00Z');
  const { call, db, login } = await setup({ now: () => new Date(t) });
  const p = await live(db, 1);
  const co = await call('POST', '/checkout', { items: [{ productId: p.id, qty: 2 }], buyer, paymentMethod: 'card' });
  t += 30 * 60000; await call('GET', '/me');
  assert.equal((await subsOf(db, co.body.number))[0].status, 'pending_payment'); // still time to pay
  t += 40 * 60000; await call('GET', '/me');
  assert.equal((await subsOf(db, co.body.number))[0].status, 'cancelled');
  assert.equal((await live(db, 1)).stock, p.stock);
  assert.equal((await call('POST', `/payments/${co.body.paymentRef}/mock-pay`, { outcome: 'success' })).body.error, 'payment_closed');
  const { MockPaymentProvider } = await import('../src/core/payment.js');
  const raw = JSON.stringify({ eventId: 'late1', providerRef: co.body.paymentRef, status: 'succeeded', amount: co.body.total_qepik });
  const signature = await new MockPaymentProvider().sign(raw);
  const { createApp } = await import('../src/core/app.js');
  const app = createApp({ db, now: () => new Date(t) });
  const send = () => app.handle({ method: 'POST', path: '/payments/webhook/mock', raw, headers: { 'x-signature': signature } });
  assert.equal((await send()).status, 200); assert.equal((await send()).body.duplicate, true);
  const pay = await db.get('SELECT * FROM payments WHERE provider_ref=?', [co.body.paymentRef]);
  assert.equal(pay.status, 'refunded'); assert.equal(pay.refunded_qepik, co.body.total_qepik);
  assert.equal((await subsOf(db, co.body.number))[0].status, 'cancelled');
  assert.deepEqual((await call('GET', '/admin/ledger/check', {}, await login('admin@demo.az'))).body, []);
  assert.equal((await db.get("SELECT SUM(amount_qepik) AS v FROM ledger_entries WHERE account='platform_cash'")).v, 0);
});

test('a buyer can cancel a paid order until the store accepts it, and only the parts not accepted yet', async () => {
  const { call, db, login } = await setup();
  const items = [{ productId: (await live(db, 1)).id, qty: 1 }, { productId: (await live(db, 2)).id, qty: 1 }];
  const co = await call('POST', '/checkout', { items, buyer, paymentMethod: 'card' });
  await call('POST', `/payments/${co.body.paymentRef}/mock-pay`, { outcome: 'success' });
  const [a, b] = await subsOf(db, co.body.number);
  await call('POST', `/seller/orders/${a.id}/status`, { to: 'accepted' }, await login('satici1@demo.az'));
  assert.equal((await call('POST', `/orders/${co.body.number}/cancel`, { phone: buyer.phone })).status, 200);
  assert.deepEqual((await subsOf(db, co.body.number)).map((s) => s.status), ['accepted', 'cancelled']);
  const pay = await db.get('SELECT * FROM payments WHERE provider_ref=?', [co.body.paymentRef]);
  assert.equal(pay.status, 'partially_refunded'); assert.equal(pay.refunded_qepik, b.items_qepik + b.delivery_fee_qepik);
  assert.equal((await call('POST', `/orders/${co.body.number}/cancel`, { phone: buyer.phone })).body.error, 'not_cancellable');
});

test('pickup needs no address; delivery does; the same product twice is checked as one line', async () => {
  const { call, db } = await setup();
  const p = await live(db, 1); const noAddr = { name: buyer.name, phone: buyer.phone };
  assert.equal((await call('POST', '/checkout', { items: [{ productId: p.id, qty: 1 }], pickupSellers: [1], buyer: noAddr, paymentMethod: 'cod' })).status, 200);
  assert.equal((await call('POST', '/checkout', { items: [{ productId: p.id, qty: 1 }], buyer: { ...noAddr, city: 'Bakı' }, paymentMethod: 'cod' })).body.field, 'address');
  const half = Math.ceil(p.stock * 0.6);
  const q = (await call('POST', '/cart/quote', { items: [{ productId: p.id, qty: half }, { productId: p.id, qty: half }] })).body;
  assert.equal(q.problems[0].problem, 'stock'); assert.equal(q.groups[0].lines.length, 1);
  assert.equal((await call('POST', '/cart/quote', { items: [null] })).status, 400);
});

test('a store can offer free delivery or no free threshold, and settings never turn an empty field into zero', async () => {
  const { call, db, login } = await setup();
  const s = await login('satici1@demo.az'); const cart = { items: [{ productId: (await live(db, 1)).id, qty: 1 }] };
  const fee = async () => (await call('POST', '/cart/quote', cart)).body.groups[0].delivery_fee_qepik;
  assert.equal((await call('PUT', '/seller/store', { delivery_fee: '5.00', free_delivery_from: '0.00' }, s)).status, 200);
  assert.equal(await fee(), 500); // 0 = no threshold, not "always free"
  assert.equal((await call('PUT', '/seller/store', { delivery_fee: '0.00', free_delivery_from: '' }, s)).status, 200);
  assert.equal(await fee(), 0);
  const admin = await login('admin@demo.az');
  assert.equal((await call('PUT', '/admin/settings', { default_commission_bps: null, hold_days: 7 }, admin)).status, 400);
  assert.equal((await call('PUT', '/admin/settings', { default_commission_bps: 1000, hold_days: '' }, admin)).status, 400);
  assert.equal((await call('GET', '/catalog/products', {}, null, { min: 'abc' })).status, 200);
});

test('staff see only what their role allows; a suspended store can still finish its orders', async () => {
  const { call, db, login } = await setup();
  const owner = await login('satici1@demo.az');
  const staff = async (role) => { const r = (await call('POST', '/seller/staff', { name: 'Test ' + role, email: role + '@volt.az', role }, owner)).body;
    const t = (await call('POST', '/auth/login', { email: r.email, password: r.temp_password, portal: 'seller' })).setToken;
    await call('POST', '/auth/password', { current_password: r.temp_password, new_password: 'Yeni-parol-1' }, t); return t; };
  const wh = await staff('warehouse'), acc = await staff('accountant');
  assert.equal((await call('GET', '/seller/store', {}, wh)).body.iban, undefined);
  assert.equal((await call('GET', '/seller/dashboard', {}, wh)).body.seller.iban, undefined);
  assert.ok((await call('GET', '/seller/store', {}, acc)).body.iban);
  const co = await call('POST', '/checkout', { items: [{ productId: (await live(db, 1)).id, qty: 1 }], buyer, paymentMethod: 'cod' });
  assert.deepEqual((await call('GET', '/seller/orders', {}, acc)).body[0].next, []);
  assert.ok((await call('GET', '/seller/orders', {}, wh)).body[0].next.includes('accepted'));
  await call('POST', '/admin/sellers/1/decision', { decision: 'suspend', reason: 'Yoxlama' }, await login('admin@demo.az'));
  const so = (await subsOf(db, co.body.number))[0];
  assert.equal((await call('POST', `/seller/orders/${so.id}/status`, { to: 'accepted' }, owner)).status, 200);
  assert.equal((await call('PATCH', `/seller/products/${(await live(db, 1)).id}`, { price: '1' }, owner)).body.error, 'seller_suspended');
});

test('a rejected store can correct its details and apply again; a mistyped IBAN is refused', async () => {
  const { call, login } = await setup();
  const f = { store_name: 'İşıq Dünyası', legal_type: 'company', voen: '1234567891', iban: 'AZ21NABZ00000000137010001944', legal_address: 'Bakı, Test küç. 5', contact_phone: '+994501112244' };
  const acct = { name: 'Elçin Quliyev', email: 'elcin@shop.az', phone: '0501112244', password: 'GoodPass123' };
  assert.equal((await call('POST', '/auth/register-seller', { ...acct, ...f, iban: 'AZ21NABZ00000000137010001945' })).body.field, 'iban');
  const r = await call('POST', '/auth/register-seller', { ...acct, ...f }); const tok = r.setToken;
  assert.equal((await call('GET', '/me', {}, tok)).body.seller.slug, 'isiq-dunyasi');
  assert.equal((await call('PUT', '/seller/apply', f, tok)).status, 409); // not rejected
  await call('POST', `/admin/sellers/${r.body.id}/decision`, { decision: 'reject', reason: 'VÖEN səhvdir' }, await login('admin@demo.az'));
  assert.equal((await call('PUT', '/seller/apply', { ...f, voen: '1234567890' }, tok)).status, 200);
  const me = (await call('GET', '/me', {}, tok)).body.seller; assert.equal(me.status, 'pending'); assert.equal(me.reject_reason, null);
});

test('an account opened with Google can set its first password', async () => {
  const { db } = await setup(); const { createApp } = await import('../src/core/app.js');
  const app = createApp({ db, googleClientId: 'cid', googleVerify: async () => ({ iss: 'accounts.google.com', aud: 'cid', exp: Date.now() / 1000 + 600, email_verified: true, email: 'g@gmail.com', name: 'G' }) });
  const h = (method, path, body, token) => app.handle({ method, path, body, token });
  const t = (await h('POST', '/auth/google', { credential: 'x', portal: 'buyer' })).setToken;
  assert.equal((await h('GET', '/me', {}, t)).body.user.no_password, 1);
  assert.equal((await h('POST', '/auth/password', { new_password: 'Yeni-parol-1' }, t)).status, 200);
  assert.equal((await h('POST', '/auth/login', { email: 'g@gmail.com', password: 'Yeni-parol-1', portal: 'buyer' })).status, 200);
  assert.equal((await h('POST', '/auth/password', { new_password: 'Yeni-parol-2' }, t)).body.error, 'wrong_password'); // from now on the current one is needed
});

test('product edits: bad EAN refused, raising the price ends the discount', async () => {
  const { call, db, login } = await setup(); const s = await login('satici1@demo.az');
  const id = (await db.get('SELECT id FROM products WHERE seller_id=1 AND compare_at_qepik IS NOT NULL LIMIT 1')).id;
  const p = (await call('GET', '/seller/products/' + id, {}, s)).body;
  const body = { category_id: p.category_id, brand: p.brand_name, title: p.title, sku: p.sku, price: '10', stock: 5, warranty_months: 12, country: 'X', attributes: p.attrs };
  assert.equal((await call('PUT', '/seller/products/' + id, { ...body, ean: 'abc' }, s)).body.field, 'ean');
  assert.equal((await call('PATCH', '/seller/products/' + id, { price: String(p.compare_at_qepik / 100) }, s)).status, 200);
  assert.equal((await db.get('SELECT compare_at_qepik FROM products WHERE id=?', [id])).compare_at_qepik, null);
});
