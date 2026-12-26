// Returns after delivery: who may do what and when, and where every qepik goes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, buyer, isPg } from './helpers.js';

test('returns', async (t) => {
  let shift = 0; const day = 86400000; const { call, login, db, app, pg, make } = await setup({ now: () => new Date(Date.now() + shift) });
  let s = await login('satici1@demo.az'), adm = await login('admin@demo.az'), me = await login('alici@demo.az');
  const relog = async () => { s = await login('satici1@demo.az'); adm = await login('admin@demo.az'); me = await login('alici@demo.az'); };
  const pays = []; const q = (sql, p = []) => db.get(sql, p); const num = async (sql, p) => Number((await q(sql, p)).v);
  await db.run('UPDATE sellers SET delivery_fee_qepik=500, free_delivery_from_qepik=0 WHERE id=1');
  const ids = (await db.all("SELECT id, price_qepik FROM products WHERE seller_id=1 AND status='approved' AND stock>20 ORDER BY id LIMIT 2"));
  // a delivered order of 3 + 1 pieces
  async function order(method = 'card', tok = me) {
    const r = await call('POST', '/checkout', { buyer, items: [{ productId: ids[0].id, qty: 3 }, { productId: ids[1].id, qty: 1 }], paymentMethod: method }, tok); assert.equal(r.status, 200, JSON.stringify(r.body));
    if (method === 'card') { const p = await call('POST', `/payments/${r.body.paymentRef}/mock-pay`, { outcome: 'success' }); assert.equal(p.status, 200); pays.push(r.body.paymentRef); }
    const so = await q('SELECT so.* FROM seller_orders so JOIN orders o ON o.id=so.order_id WHERE o.number=?', [r.body.number]);
    for (const [to, x] of [['accepted'], ['packed'], ['shipped', { tracking: 'K-1' }], ['delivered']]) assert.equal((await call('POST', `/seller/orders/${so.id}/status`, { to, ...x }, s)).status, 200, to);
    const items = await db.all('SELECT * FROM order_items WHERE seller_order_id=? ORDER BY id', [so.id]);
    return { number: r.body.number, so, items, ask: (rows, more = {}, token = tok) => call('POST', `/orders/${r.body.number}/returns`, { seller_order_id: so.id, reason: 'changed_mind', items: rows, ...more }, token), see: async (token = tok, query = {}) => (await call('GET', '/orders/' + r.body.number, {}, token, query)).body.sub_orders[0],
      buyer: (id, to, note, token = tok) => call('POST', `/orders/${r.body.number}/returns/${id}/status`, { to, note }, token) };
  }
  const sell = (id, to, more = {}, tok = s) => call('POST', `/seller/returns/${id}/status`, { to, ...more }, tok); const adminDo = (id, to, note) => call('POST', `/admin/returns/${id}/status`, { to, note }, adm);
  const balance = async () => (await call('GET', '/seller/finance', {}, s)).body.balance; const books = async () => assert.deepEqual((await call('GET', '/admin/ledger/check', {}, adm)).body, []);
  const stock = async (id) => num('SELECT stock AS v FROM products WHERE id=?', [id]);

  await t.test('part of a card order goes back: money, commission and stock', async () => {
    const o = await order(); const b0 = await balance(); const st0 = await stock(ids[0].id); const [a] = o.items;
    const sees = await o.see(); assert.deepEqual(sees.returnable.items.map((i) => i.left), [3, 1]); assert.deepEqual(sees.returns, []);
    assert.equal((await o.ask([{ id: a.id, qty: 4 }])).body.field, 'items'); assert.equal((await o.ask([])).body.error, 'required'); assert.equal((await o.ask([{ id: a.id, qty: 1 }, { id: a.id, qty: 1 }])).body.field, 'items'); assert.equal((await o.ask([{ id: a.id, qty: 1 }], { reason: 'x' })).body.field, 'reason'); assert.equal((await o.ask([{ id: a.id, qty: 1 }], { reason: 'defective' })).body.field, 'note');
    const r = await o.ask([{ id: a.id, qty: 2 }, { id: o.items[1].id, qty: 0 }]); assert.equal(r.status, 201); const id = r.body.id;
    assert.equal((await o.ask([{ id: a.id, qty: 1 }])).body.error, 'return_open'); assert.equal((await o.see()).returnable, undefined);
    assert.equal((await sell(id, 'refunded')).body.error, 'bad_transition'); assert.equal((await sell(id, 'declined')).body.field, 'note');
    const list = (await call('GET', '/seller/returns', {}, s)).body; assert.deepEqual([list[0].next, list[0].amount_qepik, list[0].items[0].qty], [['accepted', 'declined'], 2 * a.unit_price_qepik, 2]);
    assert.equal((await sell(id, 'accepted')).status, 200); const both = await Promise.resolve(sell(id, 'refunded', { restock: true })); assert.equal(both.status, 200); assert.equal((await sell(id, 'refunded')).body.error, 'bad_transition');
    const commission = Math.floor(a.commission_qepik * 2 / 3), amount = 2 * a.unit_price_qepik; const pay = await q('SELECT p.* FROM payments p JOIN orders o ON o.id=p.order_id WHERE o.number=?', [o.number]);
    assert.deepEqual([pay.refunded_qepik, pay.status], [amount, 'partially_refunded']); assert.equal(await stock(ids[0].id), st0 + 2);
    const b1 = await balance(); assert.equal(b1.pending, b0.pending - (amount - commission)); assert.equal(b1.available, b0.available); await books();
    const now = await o.see(); assert.equal(now.returns[0].status, 'refunded'); assert.equal(now.returns[0].commission_qepik, undefined); assert.deepEqual(now.returnable.items.map((i) => i.left), [1, 1]);
    // the rest, because of a fault: with the delivery fee, and the commission adds up exactly
    const r2 = await o.ask([{ id: a.id, qty: 1 }, { id: o.items[1].id, qty: 1 }], { reason: 'defective', note: 'İşləmir, qırıqdır' }); const x = await q('SELECT * FROM order_returns WHERE id=?', [r2.body.id]);
    assert.equal(x.fee_qepik, 500); assert.equal(x.commission_qepik + commission, o.so.commission_qepik);
    await sell(r2.body.id, 'accepted'); await sell(r2.body.id, 'refunded'); const p2 = await q('SELECT * FROM payments WHERE id=?', [pay.id]); assert.deepEqual([p2.refunded_qepik, p2.status], [p2.amount_qepik, 'refunded']); assert.equal((await o.see()).returnable, undefined);
    assert.equal(await num("SELECT COALESCE(SUM(amount_qepik),0) AS v FROM ledger_entries WHERE seller_order_id=? AND account='seller_payable'", [o.so.id]), 0); await books();
    assert.equal(await stock(ids[0].id), st0 + 2); // broken goods are not put back unless the store says so
  });

  await t.test('cash order: the store gives the cash back, the platform gives back its commission', async () => {
    const o = await order('cod'); const b0 = await balance(); const id = (await o.ask(o.items.map((i) => ({ id: i.id, qty: i.qty })), { reason: 'wrong_item', note: 'Başqa mal gəlib' })).body.id;
    assert.equal((await balance()).held, 0); await sell(id, 'accepted'); assert.equal((await sell(id, 'refunded')).status, 200);
    assert.equal((await balance()).available, b0.available + o.so.commission_qepik); await books();
  });

  await t.test('the store is paid only after the days for returning are over', async () => {
    const b = await balance(); const o = await order(); shift += 13.9 * day; await relog(); assert.ok((await o.see(me)).returnable); const b1 = await balance(); assert.ok(b1.pending > 0);
    shift += 0.2 * day; await relog(); assert.equal((await o.see(me)).returnable, undefined); const b2 = await balance(); assert.equal(b2.pending, 0); assert.ok(b2.available > b1.available && b2.available > b.available);
  });

  await t.test('money asked back is not paid out, and a paid-out sale is taken from the next ones', async () => {
    assert.equal((await call('PUT', '/admin/settings', { default_commission_bps: 1000, hold_days: 7 }, adm)).status, 200); // a shorter hold set by the admin
    const o = await order(); shift += 8 * day; await relog(); const b0 = await balance(); assert.ok(b0.available > 0);
    const id = (await o.ask([{ id: o.items[0].id, qty: 3 }])).body.id; const x = await q('SELECT * FROM order_returns WHERE id=?', [id]); const net = x.amount_qepik - x.commission_qepik;
    let b = await balance(); assert.deepEqual([b.held, b.available], [net, b0.available - net]);
    const pay = await call('POST', '/admin/payouts', { seller_id: 1, off_day: true }, adm); assert.equal(pay.status, 201); assert.equal(await num('SELECT amount_qepik AS v FROM payouts WHERE id=?', [pay.body.id]), b0.available - net); assert.equal((await balance()).available, 0);
    await sell(id, 'accepted'); await sell(id, 'refunded'); b = await balance(); assert.deepEqual([b.held, b.available], [0, 0]);
    const late = (await o.ask([{ id: o.items[1].id, qty: 1 }])).body.id; await sell(late, 'accepted'); await sell(late, 'refunded'); assert.ok((await balance()).available < 0); assert.equal((await call('POST', '/admin/payouts', { seller_id: 1, off_day: true }, adm)).body.error, 'nothing_to_pay'); await books();
  });

  await t.test('declined: the buyer has a week to ask the platform, whose word is final', async () => {
    const o = await order(); const id = (await o.ask([{ id: o.items[0].id, qty: 1 }], { reason: 'not_as_described', note: 'Rəngi başqadır' })).body.id;
    assert.equal((await o.buyer(id, 'disputed', 'cavab yoxdur')).body.error, 'bad_transition'); // the store has three days
    await sell(id, 'declined', { note: 'Qutu açılıb' }); assert.deepEqual((await o.see()).returns[0].next, ['disputed']); assert.equal((await o.buyer(id, 'disputed')).body.field, 'note');
    assert.equal((await o.buyer(id, 'disputed', 'Qutunu yoxlamaq üçün açmışam')).status, 200); assert.ok(await q("SELECT 1 AS x FROM notifications n JOIN users u ON u.id=n.user_id WHERE u.role='admin' AND n.text LIKE '%platforma baxır'"));
    assert.equal((await call('POST', `/admin/returns/${id}/status`, { to: 'refunded' }, s)).status, 401); assert.equal((await adminDo(id, 'refused')).body.field, 'note'); assert.equal((await adminDo(id, 'refunded')).status, 200); await books();
    const id2 = (await o.ask([{ id: o.items[0].id, qty: 1 }])).body.id; await sell(id2, 'declined', { note: 'Qutu açılıb' }); shift += 7.5 * day; await relog(); assert.deepEqual((await o.see()).returns[0].next, []); assert.equal((await o.buyer(id2, 'disputed', 'gec oldu')).body.error, 'bad_transition'); assert.equal((await balance()).held, 0);
    assert.deepEqual((await o.see()).returnable.items.map((i) => i.left), [1, 1]); // what was declined for good cannot be asked again
  });

  await t.test('a silent store, a changed mind and the last day', async () => {
    const o = await order(); let id = (await o.ask([{ id: o.items[0].id, qty: 1 }])).body.id; assert.equal((await o.buyer(id, 'withdrawn')).status, 200); assert.equal((await o.see()).returnable.items[0].left, 3);
    id = (await o.ask([{ id: o.items[0].id, qty: 1 }])).body.id; shift += 3.1 * day; await relog(); assert.equal((await o.buyer(id, 'disputed', 'Mağaza cavab vermir')).status, 200);
    assert.equal((await adminDo(id, 'refused', 'Mal istifadə olunub')).status, 200); assert.equal((await adminDo(id, 'refunded')).body.error, 'bad_transition'); assert.deepEqual((await o.see()).returns[0].next, []);
    shift += 11 * day; await relog(); assert.equal((await o.see(me)).returnable, undefined); assert.equal((await o.ask([{ id: o.items[1].id, qty: 1 }], {}, me)).body.error, 'return_late');
  });

  await t.test('only the right people', async () => {
    const o = await order('cod', null); const row = [{ id: o.items[0].id, qty: 1 }]; // a guest proves the order with its phone
    assert.equal((await o.ask(row)).status, 404); assert.equal((await o.ask(row, { phone: '0509999999' })).status, 404); const r = await o.ask(row, { phone: buyer.phone }); assert.equal(r.status, 201); const id = r.body.id;
    assert.equal((await o.see(null, { phone: buyer.phone })).returns.length, 1);
    const other = await login('satici2@demo.az'); assert.equal((await sell(id, 'accepted', {}, other)).status, 404); assert.ok(!(await call('GET', '/seller/returns', {}, other)).body.some((x) => x.id === id));
    const mine = await order('cod'); assert.equal((await call('POST', `/orders/${mine.number}/returns/${id}/status`, { to: 'withdrawn' }, me)).status, 404); assert.equal((await mine.ask([{ id: o.items[0].id, qty: 1 }])).body.field, 'items');
    await db.run("UPDATE seller_members SET role='warehouse' WHERE seller_id=1"); assert.equal((await sell(id, 'accepted')).status, 403); assert.deepEqual((await call('GET', '/seller/returns', {}, s)).body[0].next, []); await db.run("UPDATE seller_members SET role='owner' WHERE seller_id=1");
    await db.run("UPDATE sellers SET status='suspended' WHERE id=1"); assert.equal((await sell(id, 'accepted')).status, 200); await db.run("UPDATE sellers SET status='approved' WHERE id=1");
    const early = await call('POST', '/checkout', { buyer, items: [{ productId: ids[0].id, qty: 1 }], paymentMethod: 'cod' }, me); const so = await q('SELECT so.id FROM seller_orders so JOIN orders o ON o.id=so.order_id WHERE o.number=?', [early.body.number]); const it = await q('SELECT id FROM order_items WHERE seller_order_id=?', [so.id]);
    assert.equal((await call('POST', `/orders/${early.body.number}/returns`, { seller_order_id: so.id, reason: 'changed_mind', items: [{ id: it.id, qty: 1 }] }, me)).body.error, 'not_returnable');
  });

  await t.test('two clicks at once send the money once', { skip: !isPg && 'needs PostgreSQL (TEST_PG_URL)' }, async () => {
    const o = await order(); const conns = await Promise.all([1, 2, 3].map(() => pg.sql.reserve())); const apps = conns.map((c) => make(pg.wrapPg(c))); const at = (path, body, token) => Promise.all(apps.map((a) => a.handle({ method: 'POST', path, body, token, query: {} })));
    const asked = await at(`/orders/${o.number}/returns`, { seller_order_id: o.so.id, reason: 'changed_mind', items: [{ id: o.items[0].id, qty: 3 }] }, me); assert.deepEqual(asked.map((x) => x.status).sort(), [201, 409, 409]); const id = asked.find((x) => x.status === 201).body.id;
    await sell(id, 'accepted'); const paid = await at(`/seller/returns/${id}/status`, { to: 'refunded', restock: true }, s); conns.forEach((c) => c.release()); assert.deepEqual(paid.map((x) => x.status).sort(), [200, 409, 409]);
    assert.equal(await num('SELECT refunded_qepik AS v FROM payments p JOIN orders o ON o.id=p.order_id WHERE o.number=?', [o.number]), 3 * o.items[0].unit_price_qepik); await books();
  });
  void app;
});

test('every text of the return screens has a translation', async () => {
  const { readFileSync } = await import('node:fs'); const { setLang, tr } = await import('../public/i18n.js'); globalThis.document ??= { documentElement: {}, querySelectorAll: () => [], body: null };
  const src = readFileSync(new URL('../public/returns.js', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  const words = [...new Set([...src.matchAll(/'([^'\n]*[əğışçöüƏĞİŞÇÖÜ][^'\n]*)'/g), ...src.matchAll(/>([^<>$`'{}]*[əğışçöüƏĞİŞÇÖÜ][^<>$`'{}]*)</g)].map((m) => m[1].replace(/<[^>]*>/g, '').trim()))].filter((x) => x && !/[=$]/.test(x)); assert.ok(words.length > 40);
  for (const l of ['ru', 'en']) { try { setLang(l); } catch { /* no page */ } assert.deepEqual(words.filter((x) => tr(x) === x), [], l); } try { setLang('az'); } catch { /* no page */ }
});
