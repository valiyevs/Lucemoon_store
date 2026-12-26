// Reviews of products. Only someone who bought the product and received it can write one: a review hangs on a line of a
// delivered order. One review per line, and one per product for a signed-in buyer, however often it was bought.
// The store cannot change or remove a review: it answers once (the answer can be reworded) or asks the platform to look.
// The platform hides a review with a reason, which the buyer sees; a hidden review does not count in any rating.
// Ratings are never stored: they are counted from the visible reviews at every read.
const LINK = /https?:\/\/|www\.|t\.me\/|wa\.me\//i;
const BOUGHT = ['delivered', 'completed'];
// joined to a query as `alias`: alias.n reviews, alias.a stars on average (one decimal)
export const starsBy = (col, alias, on) => `LEFT JOIN (SELECT ${col}, COUNT(*) AS n, ROUND(AVG(stars),1) AS a FROM reviews WHERE status='visible' GROUP BY ${col}) ${alias} ON ${alias}.${col}=${on}`;
// "Rəşad Məmmədov" is shown as "Rəşad M."
export const publicName = (name) => { const w = String(name || '').trim().split(/\s+/); return w.length > 1 ? `${w[0]} ${[...w.at(-1)][0]}.` : w[0]; };

export function makeReviews(c) {
  const { r, db, tx, iso, HttpError, bad, notFound, str, int, notify, notifyAdmins, audit, orderFor, normPhone, may } = c;
  const ph = (list) => list.map(() => '?').join(',');
  const PAGE = 10;
  const COLS = 'v.id, v.author, v.stars, v.body, v.reply, v.replied_at, v.created_at, v.updated_at';

  async function ofProduct(id, before = null) {
    const items = await db.all(`SELECT ${COLS} FROM reviews v WHERE v.product_id=? AND v.status='visible' ${before ? 'AND v.id<?' : ''} ORDER BY v.id DESC LIMIT ${PAGE + 1}`, before ? [id, before] : [id]);
    return { items: items.slice(0, PAGE), more: items.length > PAGE };
  }
  async function sellerStars(id) { const x = await db.get("SELECT COUNT(*) AS n, ROUND(AVG(stars),1) AS a FROM reviews WHERE seller_id=? AND status='visible'", [id]); return { rating: x.a, review_count: x.n }; }

  // for the buyer's order page: the review of each line, or that one can be written
  async function forOrder(o, subs) {
    const items = subs.filter((s) => BOUGHT.includes(s.status)).flatMap((s) => s.items); if (!items.length) return;
    const mine = await db.all(`SELECT v.id, v.order_item_id, v.stars, v.body, v.status, v.hidden_reason, v.reply, v.created_at FROM reviews v WHERE v.order_item_id IN (${ph(items)})`, items.map((i) => i.id));
    const other = o.buyer_user_id ? new Set((await db.all(`SELECT product_id FROM reviews WHERE user_id=? AND product_id IN (${ph(items)})`, [o.buyer_user_id, ...items.map((i) => i.product_id)])).map((x) => x.product_id)) : new Set();
    for (const i of items) { const v = mine.find((x) => x.order_item_id === i.id); if (v) { const { order_item_id, ...rest } = v; void order_item_id; i.review = rest; } else if (!other.has(i.product_id)) i.can_review = true; }
  }

  function fields(body) {
    const stars = int(body, 'stars', { min: 1, max: 5 }); const text = str(body, 'body', { optional: true, max: 1000 }) || null;
    if (text && LINK.test(text)) bad('review_link', 'body'); // no advertising
    return { stars, text };
  }
  async function write(o, body, user) {
    const line = await db.get('SELECT oi.id, oi.product_id, oi.title, so.seller_id, so.status FROM order_items oi JOIN seller_orders so ON so.id=oi.seller_order_id WHERE oi.id=? AND so.order_id=?', [int(body, 'order_item_id', { min: 1 }), o.id]);
    if (!line) notFound();
    if (!BOUGHT.includes(line.status)) throw new HttpError(409, 'review_not_bought');
    const { stars, text } = fields(body); const uid = o.buyer_user_id || null;
    // a store does not praise itself: neither its people nor its phone numbers can review its goods
    const own = await db.all('SELECT u.id, u.phone, s.contact_phone FROM sellers s LEFT JOIN seller_members m ON m.seller_id=s.id LEFT JOIN users u ON u.id=m.user_id WHERE s.id=?', [line.seller_id]);
    if (own.some((x) => (x.id && (x.id === uid || x.id === user?.id)) || [x.phone, x.contact_phone].some((p) => p && normPhone(p) === o.buyer_phone))) throw new HttpError(409, 'review_own_store');
    return tx(async () => {
      const t = iso(); const old = await db.get('SELECT * FROM reviews WHERE order_item_id=?', [line.id]);
      if (old) {
        if (old.status !== 'visible') throw new HttpError(409, 'review_hidden');
        await db.run('UPDATE reviews SET stars=?, body=?, updated_at=? WHERE id=?', [stars, text, t, old.id]);
        await audit(user?.id ?? null, 'review.edit', 'review', old.id, { from: old.stars, to: stars });
        return { id: old.id, status: 200 };
      }
      if (uid && await db.get('SELECT 1 AS x FROM reviews WHERE product_id=? AND user_id=?', [line.product_id, uid])) throw new HttpError(409, 'review_exists');
      const id = Number((await db.run("INSERT INTO reviews (order_item_id, product_id, seller_id, user_id, author, stars, body, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,'visible',?,?)", [line.id, line.product_id, line.seller_id, uid, publicName(o.buyer_name), stars, text, t, t])).lastInsertRowid);
      await audit(user?.id ?? null, 'review.write', 'review', id, { product: line.product_id, stars });
      await notify({ sellerId: line.seller_id, text: `Yeni rəy, ${stars} ulduz: ${line.title}` });
      return { id, status: 201 };
    }, 'review:' + line.product_id);
  }
  const one = (id) => db.get('SELECT v.*, p.title FROM reviews v JOIN products p ON p.id=v.product_id WHERE v.id=?', [Number(id)]);
  const lists = (where, params) => db.all(`SELECT ${COLS}, v.product_id, v.status, v.hidden_reason, v.report_reason, v.reported_at, p.title, p.status AS product_status, s.store_name FROM reviews v JOIN products p ON p.id=v.product_id JOIN sellers s ON s.id=v.seller_id
    WHERE ${where} ORDER BY CASE WHEN v.reported_at IS NOT NULL THEN 0 ELSE 1 END, v.id DESC LIMIT 300`, params);

  r('GET', '/catalog/products/:id/reviews', async ({ params, query }) => {
    if (!await db.get("SELECT 1 AS x FROM products p JOIN sellers s ON s.id=p.seller_id WHERE p.id=? AND p.status='approved' AND s.status='approved'", [Number(params.id)])) notFound();
    return { body: await ofProduct(Number(params.id), Number(query.before) || null) };
  });
  // --- buyer: signed in, or a guest with the order's phone
  r('POST', '/orders/:number/reviews', async ({ params, query, body, user }) => { const x = await write(await orderFor(params.number, body.phone || query.phone, user), body, user); return { status: x.status, body: { id: x.id } }; });
  r('POST', '/orders/:number/reviews/:id/delete', async ({ params, query, body, user }) => {
    const o = await orderFor(params.number, body.phone || query.phone, user);
    const v = await db.get('SELECT v.id, v.status FROM reviews v JOIN order_items oi ON oi.id=v.order_item_id JOIN seller_orders so ON so.id=oi.seller_order_id WHERE v.id=? AND so.order_id=?', [Number(params.id), o.id]); if (!v) notFound();
    if (!(await db.run("DELETE FROM reviews WHERE id=? AND status='visible'", [v.id])).changes) throw new HttpError(409, 'review_hidden'); // a hidden one stays, or it could be written again
    await audit(user?.id ?? null, 'review.delete', 'review', v.id);
    return { body: { ok: true } };
  });
  // --- store
  r('GET', '/seller/reviews', { seller: 'orders:read' }, async ({ seller }) => ({ body: { ...await sellerStars(seller.id), can_write: may(seller, 'reviews:write'), items: await lists("v.seller_id=? AND v.status='visible'", [seller.id]) } }));
  const own = async (id, seller) => { const v = await one(id); if (!v || v.seller_id !== seller.id || v.status !== 'visible') notFound(); return v; };
  r('POST', '/seller/reviews/:id/reply', { seller: 'reviews:write' }, async ({ seller, params, body, user }) => {
    const v = await own(params.id, seller); const reply = str(body, 'reply', { min: 2, max: 1000 }); if (LINK.test(reply)) bad('review_link', 'reply');
    await db.run('UPDATE reviews SET reply=?, replied_at=? WHERE id=?', [reply, iso(), v.id]); await audit(user.id, 'review.reply', 'review', v.id);
    if (v.user_id && !v.reply) await notify({ userId: v.user_id, text: `Mağaza rəyinizə cavab verdi: ${v.title}` });
    return { body: { ok: true } };
  });
  r('POST', '/seller/reviews/:id/report', { seller: 'reviews:write' }, async ({ seller, params, body, user }) => {
    const v = await own(params.id, seller); const why = str(body, 'reason', { min: 5, max: 500 });
    if (v.reported_at) throw new HttpError(409, 'review_reported');
    await db.run('UPDATE reviews SET reported_at=?, report_reason=? WHERE id=?', [iso(), why, v.id]); await audit(user.id, 'review.report', 'review', v.id, { why });
    await notifyAdmins(`Mağaza rəydən şikayət edib: ${v.title}`);
    return { body: { ok: true } };
  });
  // --- platform
  r('GET', '/admin/reviews', { admin: true }, async () => ({ body: { items: await lists('1=1', []) } }));
  r('POST', '/admin/reviews/:id/status', { admin: true }, async ({ params, body, user }) => {
    const v = await one(params.id); if (!v) notFound(); const to = String(body.to || ''); if (!['visible', 'hidden'].includes(to)) bad('invalid', 'to');
    const why = to === 'hidden' ? str(body, 'reason', { min: 3, max: 500 }) : null;
    await db.run('UPDATE reviews SET status=?, hidden_reason=?, reported_at=NULL, report_reason=NULL WHERE id=?', [to, why, v.id]); // the store's complaint is answered either way
    await audit(user.id, 'review.' + to, 'review', v.id, { from: v.status, why });
    if (v.user_id && v.status !== to) await notify({ userId: v.user_id, text: to === 'hidden' ? `Rəyiniz gizlədildi: ${v.title}` : `Rəyiniz yenidən görünür: ${v.title}` });
    if (v.reported_at) await notify({ sellerId: v.seller_id, text: to === 'hidden' ? `Şikayət etdiyiniz rəy gizlədildi: ${v.title}` : `Şikayət etdiyiniz rəy saxlanıldı: ${v.title}` });
    return { body: { ok: true } };
  });
  return { forOrder, ofProduct, sellerStars };
}
