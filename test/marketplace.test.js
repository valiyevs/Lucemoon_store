import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, buyer } from './helpers.js';

test('seller A cannot read or change seller B products, orders or finances', async () => {
  const { call, login, db } = await setup();
  const a = await login('satici1@demo.az');
  const bProduct = db.get('SELECT id FROM products WHERE seller_id=2 LIMIT 1').id;
  assert.equal((await call('GET', `/seller/products/${bProduct}`, {}, a)).status, 404);
  assert.equal((await call('PATCH', `/seller/products/${bProduct}`, { price: '1' }, a)).status, 404);
  assert.equal((await call('PUT', `/seller/products/${bProduct}`, { title: 'x' }, a)).status, 404);
  const list = (await call('GET', '/seller/products', {}, a)).body;
  assert.ok(list.every((p) => p.seller_id === 1));
  // a seller_id in the body is ignored: the product lands in the session's store
  const created = await call('POST', '/seller/products', { seller_id: 2, category_id: 1, brand: 'ABB', title: 'Test kabel', sku: 'T-1', price: '10', stock: 5, warranty_months: 12, country: 'AZ', attributes: { section: '2.5', cores: 3, material: 'Mis' } }, a);
  assert.equal(created.status, 201);
  assert.equal(db.get('SELECT seller_id FROM products WHERE id=?', [created.body.id]).seller_id, 1);
  const o = await call('POST', '/checkout', { items: [{ productId: bProduct, qty: 1 }], buyer, paymentMethod: 'cod' });
  const bOrder = db.get('SELECT so.id FROM seller_orders so JOIN orders o ON o.id=so.order_id WHERE o.number=?', [o.body.number]).id;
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
  const p1 = db.get("SELECT * FROM products WHERE seller_id=1 AND status='approved' AND category_id=(SELECT id FROM categories WHERE slug='avtomat') LIMIT 1");
  const p2 = db.get("SELECT * FROM products WHERE seller_id=2 AND status='approved' LIMIT 1");
  const stock1 = p1.stock;
  const co = await call('POST', '/checkout', { items: [{ productId: p1.id, qty: 2 }, { productId: p2.id, qty: 1 }], buyer, paymentMethod: 'card' });
  assert.equal(co.status, 200, JSON.stringify(co.body));
  const subs = db.all('SELECT * FROM seller_orders WHERE order_id=(SELECT id FROM orders WHERE number=?)', [co.body.number]);
  assert.equal(subs.length, 2);
  assert.ok(subs.every((s) => s.status === 'pending_payment'));
  assert.equal(db.get('SELECT stock FROM products WHERE id=?', [p1.id]).stock, stock1 - 2);
  // commission: avtomat uses the 10% default
  const s1 = subs.find((s) => s.seller_id === 1);
  assert.equal(s1.commission_qepik, Math.round(p1.price_qepik * 2 * 0.10));
  // the webhook is signed and idempotent
  const pay = await call('POST', `/payments/${co.body.paymentId}/mock-pay`, { outcome: 'success' });
  assert.equal(pay.status, 200);
  assert.equal((await call('POST', '/payments/webhook/mock', {}, null, {})).status, 401);
  assert.ok(db.all('SELECT status FROM seller_orders WHERE order_id=(SELECT id FROM orders WHERE number=?)', [co.body.number]).every((s) => s.status === 'paid'));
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
  assert.equal((await call('POST', '/admin/payouts', { seller_id: 1 }, admin)).status, 409); // still on hold
  await call('POST', '/admin/release-holds', {}, admin);
  const po = await call('POST', '/admin/payouts', { seller_id: 1 }, admin);
  assert.equal(po.status, 201);
  assert.equal((await call('GET', '/seller/finance', {}, seller)).body.balance.available, 0);
  assert.deepEqual((await call('GET', '/admin/ledger/check', {}, admin)).body, []);
  const csv = (await call('GET', '/admin/payouts/export', {}, admin)).body.csv;
  assert.match(csv, /AZ21NABZ/);
});

test('seller rejection of a paid order refunds and restocks', async () => {
  const { call, login, db } = await setup();
  const p = db.get("SELECT * FROM products WHERE seller_id=3 AND status='approved' LIMIT 1");
  const co = await call('POST', '/checkout', { items: [{ productId: p.id, qty: 1 }], buyer, paymentMethod: 'card' });
  await call('POST', `/payments/${co.body.paymentId}/mock-pay`, { outcome: 'success' });
  const so = db.get('SELECT id FROM seller_orders WHERE order_id=(SELECT id FROM orders WHERE number=?)', [co.body.number]);
  const s = await login('satici3@demo.az');
  assert.equal((await call('POST', `/seller/orders/${so.id}/status`, { to: 'rejected' }, s)).status, 400); // reason required
  assert.equal((await call('POST', `/seller/orders/${so.id}/status`, { to: 'rejected', reason: 'Stokda qalmayıb' }, s)).status, 200);
  assert.equal(db.get('SELECT stock FROM products WHERE id=?', [p.id]).stock, p.stock);
  assert.equal(db.get('SELECT status FROM payments WHERE id=?', [co.body.paymentId]).status, 'refunded');
  const cash = db.get("SELECT SUM(amount_qepik) AS v FROM ledger_entries WHERE account='platform_cash'").v;
  assert.equal(cash, 0);
});

test('failed card payment cancels and restocks; COD delivery books commission owed', async () => {
  const { call, login, db } = await setup();
  const p = db.get("SELECT * FROM products WHERE seller_id=2 AND status='approved' LIMIT 1");
  const co = await call('POST', '/checkout', { items: [{ productId: p.id, qty: 2 }], buyer, paymentMethod: 'card' });
  await call('POST', `/payments/${co.body.paymentId}/mock-pay`, { outcome: 'fail' });
  assert.equal(db.get('SELECT stock FROM products WHERE id=?', [p.id]).stock, p.stock);
  assert.equal(db.get('SELECT status FROM orders WHERE number=?', [co.body.number]).status, 'cancelled');
  const cod = await call('POST', '/checkout', { items: [{ productId: p.id, qty: 1 }], buyer, paymentMethod: 'cod' });
  const so = db.get('SELECT * FROM seller_orders WHERE order_id=(SELECT id FROM orders WHERE number=?)', [cod.body.number]);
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
  assert.equal(db.get('SELECT status FROM products WHERE id=?', [ok.body.id]).status, 'pending');
  assert.equal((await call('GET', `/catalog/products/${ok.body.id}`)).status, 404);
  await call('POST', `/admin/products/${ok.body.id}/decision`, { decision: 'approve' }, admin);
  assert.equal((await call('GET', `/catalog/products/${ok.body.id}`)).status, 200);
  const f = (await call('GET', '/catalog/products', {}, null, { category: 'isiq', f_power: '9' })).body;
  assert.ok(f.items.some((p) => p.id === ok.body.id));
});

test('commission rules: seller override beats category beats default', async () => {
  const { call, login, db } = await setup();
  const admin = await login('admin@demo.az');
  const kabel = db.get("SELECT * FROM products WHERE seller_id=1 AND category_id=1 AND status='approved' LIMIT 1");
  let co = await call('POST', '/checkout', { items: [{ productId: kabel.id, qty: 1 }], buyer, paymentMethod: 'cod' });
  assert.equal(db.get('SELECT commission_bps FROM order_items ORDER BY id DESC LIMIT 1').commission_bps, 800);
  await call('PUT', '/admin/sellers/1', { commission_bps: 500 }, admin);
  co = await call('POST', '/checkout', { items: [{ productId: kabel.id, qty: 1 }], buyer, paymentMethod: 'cod' });
  assert.equal(db.get('SELECT commission_bps FROM order_items ORDER BY id DESC LIMIT 1').commission_bps, 500);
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
  const db = openDb(); migrate(db); await seed(db, { hashes: {} });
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
    store_name: 'Elçin Elektrik', legal_type: 'entrepreneur', voen: '1234567891', iban: 'AZ21NABZ00000000137010001945', legal_address: 'Bakı, Test küç. 5', contact_phone: '+994501112244' });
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
  const db = openDb(); migrate(db); await seed(db, { hashes: {} });
  const app = createApp({ db, demo: true });
  const r = await app.handle({ method: 'POST', path: '/demo/switch', body: { email: 'satici1@demo.az' }, query: {} });
  assert.equal(r.status, 200); assert.equal(r.body.portal, 'seller');
  assert.equal((await app.handle({ method: 'GET', path: '/seller/dashboard', body: {}, token: r.setToken, query: {} })).status, 200);
});

test('Google sign-in: new buyer gets an account, a seller only with an existing store e-mail, admin never, bad tokens refused', async () => {
  const { openDb } = await import('../src/db/node-sqlite.js');
  const { createApp, migrate } = await import('../src/core/app.js');
  const { seed } = await import('../src/core/seed.js');
  const db = openDb(); migrate(db); await seed(db, { hashes: {} });
  const CID = 'test-client.apps.googleusercontent.com';
  const claims = (o) => ({ iss: 'https://accounts.google.com', aud: CID, exp: String(Math.floor(Date.now() / 1000) + 600), email_verified: 'true', name: 'Test', ...o });
  const tokens = new Map();
  const app = createApp({ db, googleClientId: CID, googleVerify: async (t) => { if (!tokens.has(t)) throw new Error('bad'); return tokens.get(t); } });
  const g = (cred, portal) => app.handle({ method: 'POST', path: '/auth/google', body: { credential: cred, portal }, query: {} });
  tokens.set('new', claims({ email: 'Yeni@Gmail.com' }));
  const r = await g('new', 'buyer'); assert.equal(r.status, 200); assert.ok(r.setToken);
  assert.equal(db.get("SELECT role FROM users WHERE email='yeni@gmail.com'").role, 'buyer');
  assert.equal((await g('new', 'buyer')).status, 200); // second time: same account
  assert.equal(db.all("SELECT id FROM users WHERE email='yeni@gmail.com'").length, 1);
  assert.equal((await g('new', 'seller')).status, 403); // no store with this e-mail
  tokens.set('seller', claims({ email: 'satici1@demo.az' }));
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
