import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, buyer } from './helpers.js';
import { payoutDay } from '../src/core/terms.js';
import { commissionFor } from '../src/core/commission.js';
const DAY = 86400000;
const application = (n) => ({ name: 'Test Sahib', email: `t${n}@example.com`, phone: '+99450555' + String(1000 + n), password: 'demo12345', store_name: 'Test Mağaza ' + n, legal_type: 'company', voen: String(1500000001 + n), iban: 'AZ21NABZ00000000137010001944', legal_address: 'Bakı, Test küçəsi 1', contact_phone: '+99450555' + String(1000 + n) });

test('payout days are Tuesday and Friday by Baku time', () => {
  const at = (s) => payoutDay(new Date(s));
  assert.deepEqual(at('2026-12-26T12:00:00Z'), { today: false, next: '2026-12-29' }); // Saturday
  assert.deepEqual(at('2026-12-28T19:59:00Z'), { today: false, next: '2026-12-29' }); // Monday 23:59 in Baku
  assert.deepEqual(at('2026-12-28T20:00:00Z'), { today: true, next: '2026-12-29' }); // Tuesday 00:00 in Baku
  assert.deepEqual(at('2026-12-29T20:00:00Z'), { today: false, next: '2027-01-01' });
  assert.deepEqual(at('2027-01-01T08:00:00Z'), { today: true, next: '2027-01-01' });
});

test('seller terms: smallest commission, opening offer, smallest payout, payout days', async (t) => {
  let clock = Date.parse('2026-12-28T08:00:00Z'); // a Monday
  const s = await setup({ now: () => new Date(clock) }); const { call, db } = s;
  let adm = await s.login('admin@demo.az');
  const again = async () => { adm = await s.login('admin@demo.az'); };
  const catId = async (slug) => (await db.get('SELECT id FROM categories WHERE slug=?', [slug])).id;
  const line = async () => db.get('SELECT * FROM order_items ORDER BY id DESC LIMIT 1');
  const order = async (productId, qty = 1, method = 'cod') => { const r = await call('POST', '/checkout', { items: [{ productId, qty }], buyer, paymentMethod: method }); assert.equal(r.status, 200, JSON.stringify(r.body)); if (method === 'card') await call('POST', `/payments/${r.body.paymentRef}/mock-pay`, { outcome: 'success' }); return r.body; };
  const deliver = async (sellerId, token) => { const so = await db.get('SELECT id FROM seller_orders WHERE seller_id=? ORDER BY id DESC LIMIT 1', [sellerId]); for (const [to, x] of [['accepted'], ['packed'], ['shipped', { tracking: 'T1' }], ['delivered']]) assert.equal((await call('POST', `/seller/orders/${so.id}/status`, { to, ...x }, token)).status, 200); return so.id; };

  await t.test('a line pays at least 0.10, never more than itself, and a 0% line pays nothing', async () => {
    await db.run('UPDATE products SET price_qepik=60, stock=50 WHERE id=1'); // cable, 5%: 3 qəpik
    await order(1); assert.deepEqual([(await line()).commission_bps, (await line()).commission_qepik], [500, 10]);
    await order(1, 5); assert.equal((await line()).commission_qepik, 15); // counted on the whole line, not on each piece
    await db.run('UPDATE products SET price_qepik=7 WHERE id=1'); await order(1); assert.equal((await line()).commission_qepik, 7);
    assert.equal((await call('PUT', '/admin/sellers/1', { commission_bps: 0 }, adm)).status, 200); await order(1); assert.equal((await line()).commission_qepik, 0);
    await call('PUT', '/admin/sellers/1', { commission_bps: null }, adm);
  });

  let first, firstTok, pid;
  await t.test('a new store opens with free delivery from 150 and gets a place among the first 20 when approved', async () => {
    const r = await call('POST', '/auth/register-seller', application(1)); assert.equal(r.status, 201, JSON.stringify(r.body)); firstTok = r.setToken;
    first = (await db.get("SELECT * FROM sellers WHERE store_name='Test Mağaza 1'")); assert.deepEqual([first.free_delivery_from_qepik, first.pilot_no], [15000, null]);
    assert.equal((await call('GET', '/seller-terms')).body.pilot_left, 20); // the sample stores take no place
    clock += 3 * DAY; await again();
    assert.equal((await call('POST', `/admin/sellers/${first.id}/decision`, { decision: 'approve' }, adm)).status, 200);
    const x = await db.get('SELECT * FROM sellers WHERE id=?', [first.id]); assert.deepEqual([x.pilot_no, x.pilot_from], [1, new Date(clock).toISOString()]); // from the approval, not the application
    assert.equal((await call('GET', '/seller-terms')).body.pilot_left, 19);
    assert.ok(await db.get("SELECT 1 AS x FROM notifications WHERE seller_id=? AND text LIKE '%90 gün komissiya 0%'", [first.id]));
    // stopped and opened again: same place, same start
    clock += DAY; await call('POST', `/admin/sellers/${first.id}/decision`, { decision: 'suspend', reason: 'yoxlama' }, adm); await call('POST', `/admin/sellers/${first.id}/decision`, { decision: 'approve' }, adm);
    assert.equal((await db.get('SELECT pilot_from FROM sellers WHERE id=?', [first.id])).pilot_from, x.pilot_from);
  });

  await t.test('0% for 90 days, then one point less for 12 months, then the usual rate', async () => {
    await db.run(`INSERT INTO products (seller_id, category_id, brand_id, title, sku, price_qepik, stock, status, created_at, updated_at) VALUES (?,?,1,'Sınaq lampası','T-1',10000,100,'approved','2026-12-28','2026-12-28')`, [first.id, await catId('isiq')]);
    pid = (await db.get("SELECT id FROM products WHERE sku='T-1'")).id; const start = Date.parse((await db.get('SELECT pilot_from FROM sellers WHERE id=?', [first.id])).pilot_from);
    const at = async (ms) => { clock = ms; await order(pid); const l = await line(); return [l.commission_bps, l.commission_qepik]; };
    assert.deepEqual(await at(start + 90 * DAY - 1000), [0, 0]);
    assert.deepEqual(await at(start + 90 * DAY), [1100, 1100]);
    assert.equal((await call('GET', '/catalog/products', {}, null, { seller: 'test-magaza-1' })).body.store.founder, true);
    assert.equal((await call('GET', '/catalog/products', {}, null, { seller: 'test-magaza-1' })).body.store.pilot_from, undefined);
    const end = new Date(start + 90 * DAY); end.setUTCFullYear(end.getUTCFullYear() + 1);
    assert.deepEqual(await at(end.getTime() - 1000), [1100, 1100]); assert.deepEqual(await at(end.getTime()), [1200, 1200]);
    clock = start + 100 * DAY; const low = { pilot: { phase: 'discount' }, discount: 100, min: 10 };
    assert.equal((await commissionFor(db, 1, await catId('gunes'), 10000, low)).bps, 300);
    await again(); await call('PUT', '/admin/sellers/' + first.id, { commission_bps: 700 }, adm); assert.deepEqual(await at(clock), [700, 700]); // a rate set by hand stays as set
    await call('PUT', '/admin/sellers/' + first.id, { commission_bps: null }, adm); clock = start + 5 * DAY; await again();
  });

  await t.test('only 20 places', async () => {
    await db.run("UPDATE settings SET value=value WHERE key='hold_days'"); await db.run("INSERT INTO settings (key, value) VALUES ('pilot_sellers','2')");
    for (const n of [2, 3]) { assert.equal((await call('POST', '/auth/register-seller', application(n))).status, 201); const x = await db.get('SELECT id FROM sellers WHERE store_name=?', ['Test Mağaza ' + n]); assert.equal((await call('POST', `/admin/sellers/${x.id}/decision`, { decision: 'approve' }, adm)).status, 200); assert.equal((await db.get('SELECT pilot_no FROM sellers WHERE id=?', [x.id])).pilot_no, n === 2 ? 2 : null); }
    assert.equal((await call('GET', '/seller-terms')).body.pilot_left, 0);
  });

  await t.test('a payout needs 20 and is made on Tuesday or Friday, another day only when the admin says so', async () => {
    const tok = (await call('POST', '/auth/login', { email: 't1@example.com', password: 'demo12345', portal: 'seller' })).setToken;
    clock = Date.parse('2027-01-04T08:00:00Z'); await again(); // Monday
    await db.run('UPDATE products SET price_qepik=1499 WHERE id=?', [pid]); await db.run('UPDATE sellers SET delivery_fee_qepik=500 WHERE id=?', [first.id]);
    await order(pid, 1, 'card'); await deliver(first.id, tok || firstTok); await call('POST', '/admin/release-holds', {}, adm);
    const pay = (x = {}) => call('POST', '/admin/payouts', { seller_id: first.id, ...x }, adm);
    let r = await pay({ off_day: true }); assert.deepEqual([r.status, r.body.error], [409, 'payout_below_min']); // 19.99
    await db.run('UPDATE products SET price_qepik=1 WHERE id=?', [pid]); await db.run('UPDATE sellers SET delivery_fee_qepik=0 WHERE id=?', [first.id]);
    await order(pid, 1, 'card'); await deliver(first.id, tok || firstTok); await call('POST', '/admin/release-holds', {}, adm); // 20.00 exactly
    r = await pay(); assert.deepEqual([r.status, r.body.error], [409, 'not_payout_day']);
    const page = (await call('GET', '/admin/payouts', {}, adm)).body; assert.deepEqual([page.payout_day, page.min_payout_qepik], [{ today: false, next: '2027-01-05' }, 2000]);
    clock += DAY; await again(); assert.equal((await pay()).status, 201); assert.equal((await db.get('SELECT amount_qepik AS v FROM payouts ORDER BY id DESC LIMIT 1')).v, 2000);
    assert.equal((await pay()).body.error, 'nothing_to_pay'); assert.deepEqual((await call('GET', '/admin/ledger/check', {}, adm)).body, []);
    const fin = (await call('GET', '/seller/finance', {}, tok || firstTok)).body; assert.deepEqual([fin.pilot.no, fin.pilot.phase, fin.commission_bps, fin.min_payout_qepik], [1, 'free', 0, 2000]);
  });

  await t.test('the admin changes the two amounts; wrong ones are refused', async () => {
    const put = (x) => call('PUT', '/admin/settings', { default_commission_bps: 1000, hold_days: 14, ...x }, adm);
    assert.equal((await put({ min_commission: '0.20', min_payout: '30' })).status, 200); assert.deepEqual((({ min_commission_qepik: a, min_payout_qepik: b }) => [a, b])((await call('GET', '/admin/settings', {}, adm)).body), [20, 3000]);
    for (const x of [{ min_commission: '' }, { min_commission: '-1' }, { min_payout: 'abc' }, { min_payout: '99999' }]) assert.equal((await put(x)).status, 400, JSON.stringify(x));
    assert.equal((await put({})).status, 200); assert.equal((await call('GET', '/seller-terms')).body.min_payout_qepik, 3000); // left out: kept
  });
});
