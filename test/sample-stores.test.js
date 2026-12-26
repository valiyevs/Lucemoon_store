// Sample stores stay in the catalogue, marked, after the real ones, and only a sample account can order from them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, buyer } from './helpers.js';
import { NoCardPayment } from '../src/core/payment.js';

test('sample stores: marked, last, closed for orders; a real store beside them is open', async () => {
  const { call, db, login } = await setup({ sampleOrders: false });
  const order = (ids, tok = null, paymentMethod = 'cod') => call('POST', '/checkout', { items: ids.map((productId) => ({ productId, qty: 1 })), buyer, paymentMethod }, tok);
  const stock = async (id) => (await db.get('SELECT stock FROM products WHERE id=?', [id])).stock;
  const home = (await call('GET', '/catalog/home')).body; assert.ok(home.sellers.every((s) => s.sample)); assert.ok(home.featured.every((p) => p.sample)); assert.equal(home.samples, 65);
  assert.equal((await call('GET', '/catalog/products/1')).body.product.sample, true);
  assert.ok((await call('GET', '/catalog/products', {}, null, { seller: 'volt-elektrik' })).body.store.sample);

  // guests and real buyers are refused, before and at the checkout, and the stock stays
  const before = await stock(1); const q = (await call('POST', '/cart/quote', { items: [{ productId: 1, qty: 1 }] })).body;
  assert.deepEqual(q.problems, [{ productId: 1, problem: 'sample' }]); assert.equal(q.groups[0].seller.sample, true);
  const real = (await call('POST', '/auth/register', { name: 'Real Alıcı', email: 'real@example.com', phone: '+994501112299', password: 'uzun-parol-1' })).setToken;
  for (const tok of [null, real]) for (const pm of ['cod', 'card']) { const r = await order([1], tok, pm); assert.equal(r.status, 409); assert.equal(r.body.error, 'sample_goods'); }
  assert.equal(await stock(1), before); assert.equal((await db.get('SELECT COUNT(*) AS n FROM orders')).n, 0);
  assert.equal((await order([1], await login('alici@demo.az'))).status, 200); // the test address keeps a way to try an order
  assert.equal(await stock(1), before - 1);

  // a real store: its owner is a real person
  await db.run("UPDATE users SET email='sahib@example.com' WHERE email='satici3@demo.az'");
  const list = (await call('GET', '/catalog/products')).body.items; const firstSample = list.findIndex((p) => p.sample);
  assert.ok(firstSample > 0); assert.ok(list.slice(firstSample).every((p) => p.sample)); assert.equal(list[0].seller_name, 'Usta Alətlər');
  const h2 = (await call('GET', '/catalog/home')).body; assert.equal(h2.sellers[0].store_name, 'Usta Alətlər'); assert.ok(!h2.sellers[0].sample && h2.sellers[1].sample); assert.equal(h2.samples, 65 - firstSample);
  assert.equal((await order([list[0].id])).status, 200); assert.equal((await order([list[0].id, 1])).body.error, 'sample_goods');
  assert.equal((await call('GET', '/catalog/products', {}, null, { sort: 'price_asc' })).body.items[0].price_qepik, Math.min(...list.map((p) => p.price_qepik))); // a chosen order wins
});
test('nobody can register a sample account', async () => {
  const { call } = await setup({ sampleOrders: false });
  const r = await call('POST', '/auth/register', { name: 'Kimsə', email: 'Kimse@Demo.az', phone: '+994501112299', password: 'uzun-parol-1' }); assert.equal(r.status, 400); assert.equal(r.body.field, 'email');
});
test('without a bank: cash only, and nothing can be marked as paid', async () => {
  const { call, db, login } = await setup({ payment: new NoCardPayment() });
  const items = [{ productId: 1, qty: 1 }]; const r = await call('POST', '/checkout', { items, buyer, paymentMethod: 'card' }); assert.equal(r.status, 400); assert.equal(r.body.error, 'no_cards');
  assert.equal((await db.get('SELECT COUNT(*) AS n FROM orders')).n, 0); assert.equal((await call('POST', '/checkout', { items, buyer, paymentMethod: 'cod' })).status, 200);
  assert.equal((await call('POST', '/payments/x/mock-pay', { outcome: 'success' })).status, 404); assert.equal((await call('POST', '/payments/webhook/mock', { eventId: 'e' })).status, 401);
  assert.equal((await call('POST', '/admin/release-holds', {}, await login('admin@demo.az'))).status, 404);
});
