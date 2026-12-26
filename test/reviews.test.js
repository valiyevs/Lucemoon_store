// Reviews: only someone who bought and received the goods, once, and every rating comes from real reviews.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, buyer, isPg } from './helpers.js';

test('reviews', async (t) => {
  const { call, login, db, pg, make } = await setup(); const s = await login('satici1@demo.az'), adm = await login('admin@demo.az'), me = await login('alici@demo.az');
  const [p1, p2] = (await db.all("SELECT id FROM products WHERE seller_id=1 AND status='approved' AND stock>20 ORDER BY id LIMIT 2")).map((x) => x.id);
  const own = await db.get('SELECT contact_phone FROM sellers WHERE id=1');
  async function order({ tok = me, who = buyer, done = true, items = [p1, p2] } = {}) {
    const r = await call('POST', '/checkout', { buyer: who, items: items.map((productId) => ({ productId, qty: 1 })), paymentMethod: 'cod' }, tok); assert.equal(r.status, 200, JSON.stringify(r.body));
    const so = await db.get('SELECT so.id FROM seller_orders so JOIN orders o ON o.id=so.order_id WHERE o.number=?', [r.body.number]);
    if (done) for (const [to, x] of [['accepted'], ['packed'], ['shipped', { tracking: 'K-1' }], ['delivered']]) assert.equal((await call('POST', `/seller/orders/${so.id}/status`, { to, ...x }, s)).status, 200);
    const lines = (await db.all('SELECT id FROM order_items WHERE seller_order_id=? ORDER BY id', [so.id])).map((x) => x.id);
    return { number: r.body.number, lines, rate: (i, stars, body = '', more = {}, token = tok) => call('POST', `/orders/${r.body.number}/reviews`, { order_item_id: lines[i], stars, body, ...more }, token), see: async (token = tok, q = {}) => (await call('GET', '/orders/' + r.body.number, {}, token, q)).body.sub_orders[0].items };
  }
  const guest = (n) => ({ ...buyer, name: 'Leyla Əliyeva', phone: '+99455000000' + n }); const page = async (id = p1) => (await call('GET', '/catalog/products/' + id)).body;
  const store = async () => (await call('GET', '/catalog/products', {}, null, { seller: 'volt-elektrik' })).body.store;

  await t.test('no invented numbers: without reviews nothing has a rating', async () => {
    const h = (await call('GET', '/catalog/home')).body; assert.ok(h.sellers.length > 2); assert.ok(h.sellers.every((x) => x.rating === null && x.review_count === 0)); assert.ok(h.featured.every((x) => x.rating === null && x.review_count === 0 && x.seller_rating === null));
    const d = await page(); assert.deepEqual([d.product.rating, d.product.review_count, d.seller.rating, d.seller.review_count, d.reviews], [null, 0, null, 0, { items: [], more: false }]); assert.equal((await call('GET', '/me', {}, s)).body.seller.rating, null);
  });

  let mine;
  await t.test('only after delivery, only this order, only once per product', async () => {
    const early = await order({ done: false }); assert.equal((await early.rate(0, 5)).body.error, 'review_not_bought'); assert.equal((await early.see())[0].can_review, undefined);
    mine = await order(); assert.deepEqual((await mine.see()).map((i) => i.can_review), [true, true]);
    for (const bad of [0, 6, 4.5, '', null]) assert.equal((await mine.rate(0, bad)).status, 400, String(bad)); assert.equal((await mine.rate(0, 5, 'bax www.ucuz.az')).body.error, 'review_link'); assert.equal((await mine.rate(0, 5, 'x'.repeat(1001))).status, 400);
    assert.equal((await mine.rate(0, 5, '', {}, null)).status, 404); assert.equal((await mine.rate(0, 5, '', { order_item_id: early.lines[0] })).status, 404); // a stranger, and a line of another order
    assert.equal((await mine.rate(0, 4, ' Yaxşı açardır <b> ')).status, 201); assert.equal((await mine.rate(1, 5)).status, 201);
    const again = await order(); assert.equal((await again.rate(0, 5)).body.error, 'review_exists'); assert.deepEqual((await again.see()).map((i) => i.can_review), [undefined, undefined]);
    const v = (await page()).reviews.items[0]; assert.deepEqual([v.author, v.stars, v.body], ['Test A.', 4, 'Yaxşı açardır <b>']); assert.ok(!JSON.stringify(await page()).includes(buyer.phone)); assert.equal(v.user_id, undefined);
    assert.ok((await call('GET', '/notifications', {}, s)).body.some((n) => /^Yeni rəy, 4 ulduz: /.test(n.text)));
  });

  await t.test('a guest with the order phone, never the store itself', async () => {
    const g = await order({ tok: null, who: guest(1) }); assert.equal((await g.rate(0, 2, 'Gec gəldi')).status, 404); assert.equal((await g.rate(0, 2, 'Gec gəldi', { phone: guest(2).phone })).status, 404); assert.equal((await g.rate(0, 2, 'Gec gəldi', { phone: guest(1).phone })).status, 201);
    assert.equal((await g.see(null, { phone: guest(1).phone }))[0].review.stars, 2);
    const self = await order({ tok: null, who: { ...buyer, phone: own.contact_phone } }); assert.equal((await self.rate(0, 5, '', { phone: own.contact_phone })).body.error, 'review_own_store');
  });

  await t.test('ratings add up everywhere', async () => {
    const d = await page(); assert.deepEqual([d.product.rating, d.product.review_count, d.seller.rating, d.seller.review_count], [3, 2, 3.7, 3]); assert.deepEqual([(await store()).rating, (await store()).review_count], [3.7, 3]);
    const card = (await call('GET', '/catalog/products', {}, null, { seller: 'volt-elektrik' })).body.items.find((x) => x.id === p1); assert.deepEqual([card.rating, card.review_count], [3, 2]);
    assert.equal((await call('GET', '/me', {}, s)).body.seller.rating, 3.7); assert.equal((await call('GET', '/catalog/home')).body.sellers[0].slug, 'volt-elektrik');
    const r = await mine.rate(0, 5, 'Fikrimi dəyişdim'); assert.equal(r.status, 200); assert.deepEqual([(await page()).product.rating, (await page()).product.review_count], [3.5, 2]);
  });

  await t.test('the store answers or complains, the platform decides', async () => {
    const id = (await page()).reviews.items.find((v) => v.stars === 2).id; const list = (await call('GET', '/seller/reviews', {}, s)).body; assert.equal(list.items.length, 3); assert.ok(!JSON.stringify(list).includes('+9945'));
    const at = (what, body, tok = s) => call('POST', `/seller/reviews/${id}/${what}`, body, tok); const other = await login('satici2@demo.az');
    assert.equal((await at('reply', { reply: 'Salam' }, other)).status, 404); assert.equal((await at('reply', { reply: 'Salam' }, me)).status, 401); assert.equal((await at('reply', { reply: 'Üzr istəyirik' })).status, 200); assert.equal((await page()).reviews.items.find((v) => v.id === id).reply, 'Üzr istəyirik');
    await db.run("UPDATE seller_members SET role='warehouse' WHERE seller_id=1"); assert.equal((await at('reply', { reply: 'Salam' })).status, 403); assert.equal((await call('GET', '/seller/reviews', {}, s)).body.can_write, false); await db.run("UPDATE seller_members SET role='owner' WHERE seller_id=1");
    assert.equal((await at('report', { reason: 'Mal vaxtında gəlib' })).status, 200); assert.equal((await at('report', { reason: 'Mal vaxtında gəlib' })).body.error, 'review_reported'); assert.equal((await call('GET', '/admin/reviews', {}, adm)).body.items[0].id, id);
    const admin = (to, reason, tok = adm) => call('POST', `/admin/reviews/${id}/status`, { to, reason }, tok); assert.equal((await admin('hidden', 'Səbəb', s)).status, 401); assert.equal((await admin('hidden')).status, 400); assert.equal((await admin('hidden', 'Təhqir var')).status, 200);
    let d = await page(); assert.deepEqual([d.product.rating, d.product.review_count, d.reviews.items.length], [5, 1, 1]); assert.equal((await call('GET', '/seller/reviews', {}, s)).body.items.length, 2);
    const g = await db.get('SELECT o.number, v.order_item_id FROM reviews v JOIN order_items oi ON oi.id=v.order_item_id JOIN seller_orders so ON so.id=oi.seller_order_id JOIN orders o ON o.id=so.order_id WHERE v.id=?', [id]); const ph = { phone: guest(1).phone };
    assert.equal((await call('POST', `/orders/${g.number}/reviews`, { ...ph, order_item_id: g.order_item_id, stars: 1 })).body.error, 'review_hidden'); assert.equal((await call('POST', `/orders/${g.number}/reviews/${id}/delete`, ph)).body.error, 'review_hidden');
    assert.equal((await admin('visible')).status, 200); d = await page(); assert.equal(d.product.review_count, 2);
  });

  await t.test('the buyer can take it back and write it again', async () => {
    const id = (await mine.see())[0].review.id; assert.equal((await call('POST', `/orders/${mine.number}/reviews/${id}/delete`, {}, null)).status, 404); assert.equal((await call('POST', `/orders/${mine.number}/reviews/${id}/delete`, {}, me)).status, 200);
    assert.equal((await page()).product.review_count, 1); assert.equal((await mine.see())[0].can_review, true); assert.equal((await mine.rate(0, 3)).status, 201);
  });

  await t.test('long lists come in pages', async () => {
    for (let i = 0; i < 11; i++) { const g = { ...buyer, phone: '+9945511110' + String(i).padStart(2, '0') }; const o = await order({ tok: null, who: g, items: [p2] }); assert.equal((await o.rate(0, 5, '', { phone: g.phone })).status, 201); }
    const d = (await page(p2)).reviews; assert.equal(d.items.length, 10); assert.equal(d.more, true); const rest = (await call('GET', `/catalog/products/${p2}/reviews`, {}, null, { before: d.items.at(-1).id })).body; assert.deepEqual([rest.items.length, rest.more], [2, false]); assert.equal(new Set([...d.items, ...rest.items].map((v) => v.id)).size, 12);
  });

  await t.test('clicks at the same moment leave one review', { skip: !isPg && 'needs PostgreSQL (TEST_PG_URL)' }, async () => {
    const [p3] = (await db.all("SELECT id FROM products WHERE seller_id=1 AND status='approved' AND stock>20 ORDER BY id LIMIT 1 OFFSET 2")).map((x) => x.id); const a = await order({ items: [p3] }), b = await order({ items: [p3] });
    const conns = await Promise.all([1, 2, 3].map(() => pg.sql.reserve())); const apps = conns.map((c) => make(pg.wrapPg(c)));
    const got = await Promise.all([a, a, b].map((o, i) => apps[i].handle({ method: 'POST', path: `/orders/${o.number}/reviews`, body: { order_item_id: o.lines[0], stars: 4 }, token: me, query: {} }))); conns.forEach((c) => c.release());
    assert.equal(got.filter((x) => x.status === 201).length, 1, JSON.stringify(got)); assert.ok(got.every((x) => x.status < 500)); assert.equal((await page(p3)).product.review_count, 1);
  });
});

test('every text of the review screens has a translation', async () => {
  const { readFileSync } = await import('node:fs'); const { setLang, tr } = await import('../public/i18n.js'); globalThis.document ??= { documentElement: {}, querySelectorAll: () => [], body: null };
  const src = readFileSync(new URL('../public/reviews.js', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  const words = [...new Set([...src.matchAll(/'([^'\n]*[əğışçöüƏĞİŞÇÖÜ][^'\n]*)'/g), ...src.matchAll(/>([^<>$`'{}]*[əğışçöüƏĞİŞÇÖÜ][^<>$`'{}]*)</g)].map((m) => m[1].replace(/<[^>]*>/g, '').trim()))].filter((x) => x && !/[=$`]/.test(x)); assert.ok(words.length > 35);
  words.push('Yeni rəy, 4 ulduz: Avtomat açar 1P C16 6 kA', 'Mağaza rəyinizə cavab verdi: Avtomat açar 1P C16 6 kA', 'Şikayət etdiyiniz rəy saxlanıldı: Avtomat açar 1P C16 6 kA', 'Qiymət: 4 / 5', '5: Əla');
  for (const l of ['ru', 'en']) { try { setLang(l); } catch { /* no page */ } assert.deepEqual(words.filter((x) => tr(x) === x || /rəy|ulduz|qiymət/i.test(tr(x))), [], l); } try { setLang('az'); } catch { /* no page */ }
});
