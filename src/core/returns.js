// Returns after delivery. The buyer asks within return_days (14) of delivery and picks the goods and a reason; the store agrees
// or declines with a reason; the store gets the goods and presses "received", and only then the money moves, once.
// A buyer who was declined, or whom the store leaves without an answer, can hand it to the platform, whose word is final.
//
//   requested -> accepted -> refunded        requested/accepted -> withdrawn (buyer)
//             -> declined -> disputed -> accepted | refunded | refused (platform)
//
// Card orders: the platform sends the money back to the card and takes it from the store's balance; the platform gives up its
// commission on those goods. Cash orders: the store holds the cash and gives it back itself; the platform returns the commission.
export const REASONS = ['changed_mind', 'defective', 'wrong_item', 'not_as_described'];
export const OPEN = ['requested', 'accepted', 'disputed'];
const NEXT = {
  seller: { requested: ['accepted', 'declined'], accepted: ['refunded'], declined: ['accepted'], disputed: ['accepted'] },
  buyer: { requested: ['withdrawn', 'disputed'], accepted: ['withdrawn', 'disputed'], declined: ['disputed'], disputed: ['withdrawn'] },
  admin: { requested: ['accepted', 'refused'], accepted: ['refunded', 'refused'], disputed: ['accepted', 'refunded', 'refused'] }
};
const DAY = 86400000, SILENCE = 3 * DAY, APPEAL = 7 * DAY; // the store has 3 days to answer; a refusal can be disputed for 7 days
const MAX_PER_ORDER = 5;

// what each side may do now. Silence and appeal times are counted from the last change.
export function returnActions(ret, actor, nowMs) {
  const age = nowMs - Date.parse(ret.updated_at);
  return (NEXT[actor][ret.status] || []).filter((to) => !(to === 'disputed' && (ret.status === 'declined' ? age > APPEAL : age < SILENCE)) && !(actor === 'seller' && ret.status === 'declined' && age > APPEAL));
}
// the part of a line's commission that belongs to qty pieces when `before` pieces already went back: all pieces together give exactly the whole
const share = (line, before, qty) => Math.floor(line.commission_qepik * (before + qty) / line.qty) - Math.floor(line.commission_qepik * before / line.qty);

export function makeReturns(c) {
  const { r, db, tx, now, iso, each, HttpError, bad, notFound, str, int, oneOf, ledger, payment, restockLines, notify, notifyAdmins, letter, storeLetter, audit, settingInt, formatAzn, orderFor } = c;
  const ph = (list) => list.map(() => '?').join(',');
  const load = async (where, params) => {
    const rows = await db.all(`SELECT x.*, so.seller_id, so.order_id, so.delivered_at, so.delivery_fee_qepik, o.number, o.payment_method, o.buyer_user_id, o.buyer_name, o.buyer_phone, s.store_name, s.pickup_address, s.contact_phone AS seller_phone
      FROM order_returns x JOIN seller_orders so ON so.id=x.seller_order_id JOIN orders o ON o.id=so.order_id JOIN sellers s ON s.id=so.seller_id WHERE ${where} ORDER BY x.id DESC`, params);
    if (!rows.length) return rows;
    const ids = rows.map((x) => x.id), by = new Map(rows.map((x) => [x.id, Object.assign(x, { items: [], events: [] })]));
    for (const i of await db.all(`SELECT ri.return_id, ri.order_item_id, ri.qty, oi.title, oi.sku, oi.product_id, oi.unit_price_qepik FROM return_items ri JOIN order_items oi ON oi.id=ri.order_item_id WHERE ri.return_id IN (${ph(ids)}) ORDER BY ri.id`, ids)) by.get(i.return_id).items.push(i);
    for (const e of await db.all(`SELECT return_id, to_status, actor, note, created_at FROM return_events WHERE return_id IN (${ph(ids)}) ORDER BY id`, ids)) by.get(e.return_id).events.push(e);
    return rows;
  };
  const view = (x, actor) => { const { buyer_user_id, seller_id, order_id, ...rest } = x; void buyer_user_id; void seller_id; void order_id;
    if (actor === 'buyer') { delete rest.commission_qepik; delete rest.restocked; } return { ...rest, next: returnActions(x, actor, now().getTime()) }; };
  const lastDay = async (so) => new Date(Date.parse(so.delivered_at) + await settingInt('return_days', 14) * DAY);

  // for the buyer's order page: earlier returns, and what can still be sent back and until when
  async function forOrder(orderId, subs) {
    const ids = subs.filter((s) => ['delivered', 'completed'].includes(s.status) && s.delivered_at).map((s) => s.id); if (!ids.length) return;
    const all = await load(`x.seller_order_id IN (${ph(ids)})`, ids);
    for (const so of subs.filter((s) => ids.includes(s.id))) {
      const mine = all.filter((x) => x.seller_order_id === so.id); so.returns = mine.map((x) => view(x, 'buyer'));
      const until = await lastDay(so); const busy = mine.some((x) => OPEN.includes(x.status)) || mine.length >= MAX_PER_ORDER;
      const left = busy || now() > until ? [] : so.items.map((i) => ({ id: i.id, left: i.qty - gone(mine, i.id) })).filter((i) => i.left > 0);
      if (left.length) so.returnable = { until: iso(until), items: left };
    }
  }
  const gone = (rets, itemId, st = null) => rets.filter((x) => (st ? x.status === st : x.status !== 'withdrawn')).reduce((a, x) => a + x.items.filter((i) => i.order_item_id === itemId).reduce((b, i) => b + i.qty, 0), 0);

  // the money of a card sale that is asked back stays with the platform until the return ends
  async function held(sellerId, t) {
    return (await db.get(`SELECT COALESCE(SUM(x.amount_qepik - x.commission_qepik),0) AS v FROM order_returns x JOIN seller_orders so ON so.id=x.seller_order_id JOIN orders o ON o.id=so.order_id
      WHERE so.seller_id=? AND o.payment_method='card' AND (x.status IN (${ph(OPEN)}) OR (x.status='declined' AND x.updated_at > ?))
        AND COALESCE((SELECT MAX(le.available_at) FROM ledger_entries le WHERE le.seller_order_id=so.id AND le.kind='sale' AND le.account='seller_payable'),'') <= ?`, [sellerId, ...OPEN, iso(new Date(now().getTime() - APPEAL)), t])).v;
  }

  const TEXT = { requested: 'qaytarma sorğusu göndərildi', accepted: 'qaytarma qəbul edildi', declined: 'mağaza qaytarmadan imtina etdi', disputed: 'qaytarmaya platforma baxır', refunded: 'qaytarma tamamlandı', refused: 'platforma qaytarmanı rədd etdi', withdrawn: 'qaytarma sorğusu geri götürüldü' };
  async function tell(x, to, actor, note) {
    const line = `Sifariş ${x.number}: ${TEXT[to]}`;
    if (actor !== 'buyer' && x.buyer_user_id) {
      await notify({ userId: x.buyer_user_id, text: line });
      const b = await db.get('SELECT email FROM users WHERE id=?', [x.buyer_user_id]);
      const more = { accepted: ['Malı mağazaya qaytarın.', ...(x.pickup_address ? [`Mağazanın ünvanı: ${x.pickup_address}`] : []), `Mağazanın telefonu: ${x.seller_phone}`],
        refunded: [x.payment_method === 'card' ? `Kartınıza qaytarılan məbləğ: ${formatAzn(x.amount_qepik)}` : `Mağazanın sizə nağd qaytardığı məbləğ: ${formatAzn(x.amount_qepik)}`], declined: ['Razı deyilsinizsə, 7 gün ərzində sifariş səhifəsindən platformaya müraciət edə bilərsiniz.'] }[to] || [];
      if (b) await letter(b.email, 'return', line, ['Salam!', '', `${line}.`, ...(note ? [`Qeyd: ${note}`] : []), ...more, '', 'Sifarişlərinizə baxmaq üçün:'], '/account');
    }
    if (actor !== 'seller') { await notify({ sellerId: x.seller_id, text: line }); if (['requested', 'accepted'].includes(to)) await storeLetter(x.seller_id, line, [`${line}.`, ...x.items.map((i) => `${i.title} × ${i.qty}`), `Məbləğ: ${formatAzn(x.amount_qepik)}`]); }
    if (to === 'disputed') await notifyAdmins(line);
  }

  async function open(o, body, user) {
    return tx(async () => {
      const so = await db.get('SELECT * FROM seller_orders WHERE id=? AND order_id=?', [int(body, 'seller_order_id', { min: 1 }), o.id]); if (!so) notFound();
      if (!['delivered', 'completed'].includes(so.status) || !so.delivered_at) throw new HttpError(409, 'not_returnable');
      if (now() > await lastDay(so)) throw new HttpError(409, 'return_late');
      const mine = await load('x.seller_order_id=?', [so.id]);
      if (mine.some((x) => OPEN.includes(x.status))) throw new HttpError(409, 'return_open');
      if (mine.length >= MAX_PER_ORDER) throw new HttpError(409, 'return_too_many');
      const reason = oneOf(body, 'reason', REASONS); const note = str(body, 'note', { optional: reason === 'changed_mind', min: reason === 'changed_mind' ? 0 : 5, max: 1000 }) || null;
      const lines = await db.all('SELECT * FROM order_items WHERE seller_order_id=? ORDER BY id', [so.id]);
      if (!Array.isArray(body.items) || body.items.length > lines.length) bad('invalid', 'items');
      const want = new Map(); let items = 0, commission = 0;
      for (const raw of body.items) {
        const l = lines.find((x) => x.id === Number(raw?.id)); const qty = int(raw || {}, 'qty', { max: 100000 }); if (!l || want.has(l.id)) bad('invalid', 'items'); if (!qty) continue;
        if (qty > l.qty - gone(mine, l.id)) bad('invalid', 'items');
        want.set(l.id, qty); items += l.unit_price_qepik * qty; commission += share(l, gone(mine, l.id, 'refunded'), qty);
      }
      if (!want.size) bad('required', 'items');
      // the delivery fee goes back too when the fault is the store's and nothing of its part of the order stays with the buyer
      const fee = reason !== 'changed_mind' && lines.every((l) => gone(mine, l.id, 'refunded') + (want.get(l.id) || 0) === l.qty) ? so.delivery_fee_qepik : 0;
      const t = iso();
      const id = Number((await db.run(`INSERT INTO order_returns (seller_order_id, status, reason, note, amount_qepik, fee_qepik, commission_qepik, created_at, updated_at) VALUES (?,'requested',?,?,?,?,?,?,?)`, [so.id, reason, note, items + fee, fee, commission, t, t])).lastInsertRowid);
      for (const [itemId, qty] of want) await db.run('INSERT INTO return_items (return_id, order_item_id, qty) VALUES (?,?,?)', [id, itemId, qty]);
      await db.run("INSERT INTO return_events (return_id, to_status, actor, note, created_at) VALUES (?,'requested','buyer',?,?)", [id, note, t]);
      await audit(user?.id ?? null, 'return.requested', 'return', id, { seller_order: so.id, amount: items + fee });
      const [x] = await load('x.id=?', [id]); await tell(x, 'requested', 'buyer', note);
      return id;
    }, 'order:' + o.id);
  }

  async function move(id, actor, body, { userId = null, owns }) {
    const [ref] = await load('x.id=?', [Number(id)]); if (!ref || !owns(ref)) notFound();
    const to = String(body.to || ''); const needsNote = to === 'declined' || to === 'refused' || to === 'disputed';
    await tx(async () => { // read again after the lock: two clicks at once must not send the money twice
      const [x] = await load('x.id=?', [ref.id]);
      if (!returnActions(x, actor, now().getTime()).includes(to)) throw new HttpError(409, 'bad_transition');
      const note = str(body, 'note', { optional: !needsNote, min: needsNote ? 3 : 0, max: 1000 }) || null; const t = iso();
      const restock = to === 'refunded' && (body.restock === true || body.restock === 'true' || body.restock === 'on');
      if (to === 'refunded') {
        if (x.payment_method === 'card') {
          const pay = await db.get("SELECT * FROM payments WHERE order_id=? AND status IN ('succeeded','partially_refunded')", [x.order_id]);
          if (!pay || pay.refunded_qepik + x.amount_qepik > pay.amount_qepik) throw new HttpError(409, 'refund_impossible');
          const sale = (await db.get("SELECT MAX(available_at) AS at FROM ledger_entries WHERE seller_order_id=? AND kind='sale' AND account='seller_payable'", [x.seller_order_id])).at;
          await payment.refund(pay.provider_ref, x.amount_qepik);
          const sum = pay.refunded_qepik + x.amount_qepik;
          await db.run('UPDATE payments SET refunded_qepik=?, status=?, updated_at=? WHERE id=?', [sum, sum >= pay.amount_qepik ? 'refunded' : 'partially_refunded', t, pay.id]);
          await ledger('refund', [ // taken from the same place the sale still is: waiting money or available money
            { account: 'seller_payable', sellerId: x.seller_id, soId: x.seller_order_id, amount: x.amount_qepik - x.commission_qepik, availableAt: sale && sale > t ? sale : t },
            { account: 'commission_revenue', soId: x.seller_order_id, amount: x.commission_qepik }, { account: 'platform_cash', soId: x.seller_order_id, amount: -x.amount_qepik }]);
        } else if (x.commission_qepik) await ledger('refund', [
          { account: 'seller_payable', sellerId: x.seller_id, soId: x.seller_order_id, amount: -x.commission_qepik, availableAt: t }, { account: 'commission_revenue', soId: x.seller_order_id, amount: x.commission_qepik }]);
        if (restock) await restockLines(x.items.map((i) => ({ product_id: i.product_id, qty: i.qty })));
      }
      await db.run('UPDATE order_returns SET status=?, restocked=?, updated_at=? WHERE id=?', [to, restock ? 1 : 0, t, x.id]);
      await db.run('INSERT INTO return_events (return_id, to_status, actor, note, created_at) VALUES (?,?,?,?,?)', [x.id, to, actor, note, t]);
      await audit(userId, 'return.' + to, 'return', x.id, { from: x.status, note, ...(to === 'refunded' ? { amount: x.amount_qepik, restock } : {}) });
      await tell(x, to, actor, note);
    }, 'order:' + ref.order_id);
    return { ok: true };
  }

  // --- buyer: signed in, or a guest with the order's phone
  r('POST', '/orders/:number/returns', async ({ params, query, body, user }) => { const o = await orderFor(params.number, body.phone || query.phone, user); return { status: 201, body: { id: await open(o, body, user) } }; });
  r('POST', '/orders/:number/returns/:id/status', async ({ params, query, body, user }) => { const o = await orderFor(params.number, body.phone || query.phone, user); return { body: await move(params.id, 'buyer', body, { userId: user?.id, owns: (x) => x.order_id === o.id }) }; });
  // --- store
  r('GET', '/seller/returns', { seller: 'orders:read' }, async ({ seller }) => ({ body: (await load('so.seller_id=?', [seller.id])).map((x) => ({ ...view(x, 'seller'), ...(c.may(seller, 'returns:write') ? {} : { next: [] }) })) }));
  r('POST', '/seller/returns/:id/status', { seller: 'returns:write' }, async ({ seller, params, body, user }) => ({ body: await move(params.id, 'seller', body, { userId: user.id, owns: (x) => x.seller_id === seller.id }) }));
  // --- platform
  r('GET', '/admin/returns', { admin: true }, async () => ({ body: (await load('1=1', [])).slice(0, 300).map((x) => view(x, 'admin')) }));
  r('POST', '/admin/returns/:id/status', { admin: true }, async ({ params, body, user }) => ({ body: await move(params.id, 'admin', body, { userId: user.id, owns: () => true }) }));
  return { forOrder, held };
}
