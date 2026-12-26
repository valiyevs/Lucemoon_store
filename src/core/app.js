import { randomToken, randomPassword, hashPassword, verifyPassword, sha256 } from './crypto.js';
import { assertTransition, canTransition } from './status.js';
import { makeReturns } from './returns.js';
import { makeReviews, starsBy } from './reviews.js';
import { commissionFor, resolveCommissionBps } from './commission.js';
import { createTerms, payoutDay, pilotOf } from './terms.js';
import { MockPaymentProvider } from './payment.js';
import { tokens, matches } from './search.js';
import { toQepik, formatAzn } from './money.js';
import { SCHEMA } from './schema.js';

/* ------------------------------------------------------------------ helpers */
class HttpError extends Error { constructor(status, code, field, extra) { super(code); this.status = status; this.code = code; this.field = field; this.extra = extra; } }
const bad = (code, field) => { throw new HttpError(400, code, field); };
const notFound = () => { throw new HttpError(404, 'not_found'); };
const forbidden = () => { throw new HttpError(403, 'forbidden'); };

function str(body, k, { min = 1, max = 200, optional = false } = {}) {
  let v = body[k]; if (v === undefined || v === null) v = '';
  v = String(v).trim();
  if (!v && optional) return '';
  if (v.length < min || v.length > max) bad('invalid', k);
  return v;
}
function int(body, k, { min = 0, max = 1e12, optional = false } = {}) {
  const v = body[k];
  if (v === undefined || v === null || v === '') { if (optional) return null; bad('invalid', k); } // Number('') is 0: an empty field must not become a real zero
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) bad('invalid', k);
  return n;
}
function money(body, k, { optional = false, zero = false } = {}) {
  const v = body[k];
  if ((v === undefined || v === null || v === '') && optional) return null;
  try { const q = toQepik(v); if (!Number.isFinite(q) || q < 0 || (q === 0 && !zero)) bad('invalid', k); return q; } catch { bad('invalid', k); }
}
function oneOf(body, k, list, { optional = false } = {}) {
  const v = body[k];
  if ((v === undefined || v === '') && optional) return null;
  if (!list.includes(v)) bad('invalid', k);
  return v;
}
// IBAN check digits (ISO 13616, mod 97): payouts go to this account, so a mistyped digit is caught at sign-up
const ibanOk = (s) => /^AZ\d{2}[A-Z]{4}[A-Z0-9]{20}$/.test(s) && [...(s.slice(4) + s.slice(0, 4))].reduce((r, c) => Number(String(r) + parseInt(c, 36)) % 97, 0) === 1;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+994\d{9}$/;
const normPhone = (p) => { const d = String(p || '').replace(/[^\d+]/g, ''); if (/^0\d{9}$/.test(d)) return '+994' + d.slice(1); if (/^994\d{9}$/.test(d)) return '+' + d; return d; };
const slugify = (s) => String(s).replace(/İ/g, 'i').toLowerCase().replace(/ə/g, 'e').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'store';

const PERMS = {
  'products:write': ['owner', 'manager', 'warehouse'],
  'orders:write': ['owner', 'manager', 'warehouse'],
  'orders:read': ['owner', 'manager', 'warehouse', 'accountant'],
  'finance:read': ['owner', 'manager', 'accountant'],
  'returns:write': ['owner', 'manager'], // gives money back
  'reviews:write': ['owner', 'manager'], // speaks for the store in public
  'docs': ['owner', 'manager'],
  'store:write': ['owner', 'manager'],
  'staff:write': ['owner']
};

// like Array.map for steps that wait for the database: one after another, because they share one connection
async function each(list, fn) { const out = []; for (const x of list) out.push(await fn(x)); return out; }

/* ------------------------------------------------------------------ app */
// demo: true only in the in-browser demo, where every visitor has their own copy of the data;
// it adds a password-free role switch for showing the cabinets. The Node server never sets it.
// googleVerify(credential) checks a Google sign-in token and returns its claims ({ aud, iss, exp, email, email_verified, name });
// googleClientId is the OAuth client the token must be issued for. Without both, Google sign-in is off.
// state: memory shared by the apps of one process (the hosted server makes one app per request, each with its own connection).
// imageUrls: lists carry an address for a seller's photo instead of the photo itself (the browser demo has no address to give).
// mail: { site, send, preview } turns on password reset by e-mail and letters about orders. site: address used in links.
//   send({ to, subject, text }): hands a letter to a mail service. Without it letters are only written down ('kept').
//   preview: the admin may read the letters (test address only: a reset letter opens the account it is about).
// sampleOrders: false closes the sample stores: their goods stay in the catalogue, marked as samples, after the real ones, and only a
//   sample account can order them. A store is a sample when its owner's account is a sample account (@demo.az).
// files: { put(key, bytes, type), get(key), del(key) } is private storage; it turns on the stores' papers.
export function createApp({ db, payment = new MockPaymentProvider(), now = () => new Date(), demo = false, googleVerify = null, googleClientId = '', state = {}, imageUrls = false, mail = null, files = null, sampleOrders = true }) {
  const iso = (d = now()) => d.toISOString();
  const addDays = (d, n) => new Date(d.getTime() + n * 86400000);
  const setting = async (k, def) => { const r = await db.get('SELECT value FROM settings WHERE key=?', [k]); return r ? r.value : def; };
  const settingInt = async (k, def) => Number(await setting(k, def));
  const terms = createTerms({ db, now });
  const SAMPLE = /@demo\.az$/i; // sample accounts: no mailbox, and nobody can register one
  const IS_SAMPLE = sampleOrders ? '0' : "CASE WHEN EXISTS (SELECT 1 FROM seller_members sm JOIN users su ON su.id=sm.user_id WHERE sm.seller_id=s.id AND sm.role='owner' AND su.email LIKE '%@demo.az') THEN 1 ELSE 0 END";
  // All changes of one action, or none. lock: name of what the action changes ('order:12'); on PostgreSQL a second
  // action on the same thing waits until the first is saved. The SQLite adapters handle one request at a time, so they have no lock.
  async function tx(fn, lock = null) {
    await db.exec('BEGIN');
    try { if (lock && db.lock) await db.lock(lock); const r = await fn(); await db.exec('COMMIT'); return r; } catch (e) { await db.exec('ROLLBACK'); throw e; }
  }
  async function audit(userId, action, entity, entityId, detail) {
    await db.run('INSERT INTO audit_log (user_id, action, entity, entity_id, detail, created_at) VALUES (?,?,?,?,?,?)',
      [userId ?? null, action, entity, entityId ?? null, detail ? JSON.stringify(detail) : null, iso()]);
  }
  async function notify({ userId = null, sellerId = null, text }) {
    await db.run('INSERT INTO notifications (user_id, seller_id, text, created_at) VALUES (?,?,?,?)', [userId, sellerId, text, iso()]);
  }
  const notifyAdmins = async (text) => { for (const a of await db.all("SELECT id FROM users WHERE role='admin' ORDER BY id")) await notify({ userId: a.id, text }); };

  /* ---------------- letters */
  async function letter(to, kind, subject, lines, path) {
    if (!mail || !to) return;
    const body = [...lines, ...(path ? ['', mail.site + path] : []), '', 'Lucemoon'].join('\n');
    const go = !!mail.send && !SAMPLE.test(to); if (go) state.mailWaiting = true;
    await db.run('INSERT INTO emails (to_addr, kind, subject, body, status, next_at, created_at) VALUES (?,?,?,?,?,?,?)', [to, kind, subject, body, go ? 'queued' : 'kept', iso(), iso()]);
  }
  // the team members who work with orders; the letter carries no buyer details, those stay in the cabinet
  async function sellerLetter(sellerId, kind, subject, lines, path) {
    if (!mail) return;
    const to = await db.all(`SELECT u.email FROM seller_members m JOIN users u ON u.id=m.user_id WHERE m.seller_id=? AND m.role IN (${PERMS['orders:write'].map(() => '?').join(',')}) ORDER BY u.id`, [sellerId, ...PERMS['orders:write']]);
    for (const { email } of to) await letter(email, kind, subject, ['Salam!', '', ...lines, '', 'Satıcı kabinetini açın:'], path);
  }
  const newOrderLetter = (sellerId, number, items, delivery, total) => sellerLetter(sellerId, 'order_new', `Yeni sifariş ${number}`, [`Mağazanıza yeni sifariş gəldi: ${number}`, ...items.map((i) => `• ${i.title} × ${i.qty}`), `Məbləğ: ${formatAzn(total)}`, `Çatdırılma: ${delivery === 'pickup' ? 'alıcı özü götürəcək' : 'ünvana'}`], '/seller/orders');
  const ownerEmail = async (sellerId) => (await db.get("SELECT u.email FROM seller_members m JOIN users u ON u.id=m.user_id WHERE m.seller_id=? AND m.role='owner'", [sellerId]))?.email;
  // Sends what is waiting. Each letter is claimed before sending, so two servers never send it twice; after a failure it is
  // tried again later, five times in all.
  async function sendLetters() {
    if (!mail?.send) return 0;
    state.mailWaiting = false; let sent = 0;
    for (const m of await db.all("SELECT * FROM emails WHERE status='queued' AND next_at <= ? ORDER BY id LIMIT 20", [iso()])) {
      const later = new Date(now().getTime() + 60000 * 2 ** (m.attempts + 2)).toISOString();
      if (!(await db.run("UPDATE emails SET attempts=attempts+1, next_at=? WHERE id=? AND status='queued' AND attempts=?", [later, m.id, m.attempts])).changes) continue;
      try { await mail.send({ to: m.to_addr, subject: m.subject, text: m.body }); }
      catch (e) { console.error('mail', m.id, e.message); if (m.attempts >= 4) await db.run("UPDATE emails SET status='failed', body='' WHERE id=?", [m.id]); continue; }
      await db.run("UPDATE emails SET status='sent', body='', sent_at=? WHERE id=?", [iso(), m.id]); sent++;
    }
    return sent;
  }
  async function ledger(txnKind, entries) {
    const sum = entries.reduce((s, e) => s + e.amount, 0);
    if (sum !== 0) throw new Error('ledger_unbalanced');
    const txn = txnKind + '_' + randomToken(6);
    for (const e of entries) {
      await db.run(`INSERT INTO ledger_entries (txn_id, kind, account, seller_id, seller_order_id, payout_id, amount_qepik, available_at, created_at)
              VALUES (?,?,?,?,?,?,?,?,?)`, [txn, txnKind, e.account, e.sellerId ?? null, e.soId ?? null, e.payoutId ?? null, e.amount, e.availableAt ?? null, iso()]);
    }
    return txn;
  }

  /* ---------------- auth */
  // Each cabinet (buyer, seller, admin) has its own sign-in: a session belongs to one portal, and the
  // cabinet's routes accept only sessions of that portal. An account can enter only its own cabinet.
  const PORTALS = ['buyer', 'seller', 'admin'];
  async function createSession(userId, portal = 'buyer') {
    const token = randomToken(32);
    await db.run('INSERT INTO sessions (token, user_id, portal, expires_at) VALUES (?,?,?,?)', [token, userId, portal, iso(addDays(now(), portal === 'buyer' ? 14 : 1))]);
    return token;
  }
  async function loadUser(token) {
    if (!token) return null;
    const u = await db.get(`SELECT u.id, u.email, u.name, u.phone, u.role, u.must_change_pw, CASE WHEN u.password_hash LIKE 'google$%' THEN 1 ELSE 0 END AS no_password, s.portal FROM sessions s JOIN users u ON u.id=s.user_id
                      WHERE s.token=? AND s.expires_at > ?`, [token, iso()]);
    return u || null;
  }
  async function portalAllows(u, portal) {
    if (portal === 'admin') return u.role === 'admin';
    if (portal === 'seller') return u.role !== 'admin' && !!await membership(u.id);
    return u.role === 'buyer';
  }
  async function storeFields(body) {
    const store = str(body, 'store_name', { min: 2, max: 80 });
    const legal = oneOf(body, 'legal_type', ['company', 'entrepreneur']);
    const voen = str(body, 'voen'); if (!/^\d{10}$/.test(voen)) bad('invalid', 'voen');
    const iban = str(body, 'iban').replace(/\s/g, '').toUpperCase(); if (!ibanOk(iban)) bad('invalid', 'iban');
    const addr = str(body, 'legal_address', { min: 5 });
    const phone = normPhone(body.contact_phone); if (!PHONE.test(phone)) bad('invalid', 'contact_phone');
    let slug = slugify(store); if (await db.get('SELECT 1 FROM sellers WHERE slug=?', [slug])) slug += '-' + randomToken(2);
    return { store, legal, voen, iban, addr, phone, slug };
  }
  async function createStore(userId, f) {
    const id = Number((await db.run(`INSERT INTO sellers (store_name, slug, legal_type, voen, iban, legal_address, contact_phone, status, created_at) VALUES (?,?,?,?,?,?,?,?,?)`,
      [f.store, f.slug, f.legal, f.voen, f.iban, f.addr, f.phone, 'pending', iso()])).lastInsertRowid);
    await db.run('INSERT INTO seller_members (seller_id, user_id, role) VALUES (?,?,?)', [id, userId, 'owner']);
    await audit(userId, 'seller.apply', 'seller', id);
    await notifyAdmins(`Yeni mağaza müraciəti: ${f.store}`);
    return id;
  }
  async function newAccountFields(body) {
    const name = str(body, 'name', { min: 2, max: 80 });
    const email = str(body, 'email', { max: 120 }).toLowerCase(); if (!EMAIL.test(email)) bad('invalid', 'email');
    const phone = normPhone(body.phone); if (!PHONE.test(phone)) bad('invalid', 'phone');
    const pw = str(body, 'password', { min: 8, max: 128 });
    if (SAMPLE.test(email)) bad('invalid', 'email');
    if (await db.get('SELECT 1 FROM users WHERE email=?', [email])) bad('email_taken', 'email');
    return { name, email, phone, pw };
  }
  async function membership(userId) {
    return await db.get(`SELECT m.role AS member_role, s.* FROM seller_members m JOIN sellers s ON s.id=m.seller_id WHERE m.user_id=?`, [userId]) || null;
  }

  /* ---------------- catalog queries */
  const P_COLS = ['id', 'seller_id', 'category_id', 'brand_id', 'title', 'description', 'sku', 'part_number', 'ean', 'price_qepik', 'compare_at_qepik', 'stock', 'warranty_months', 'country', 'status', 'reject_reason', 'views', 'created_at', 'updated_at'].map((c) => 'p.' + c).join(', ');
  const P_IMAGE = "CASE WHEN p.image IS NULL THEN NULL ELSE '/api/images/' || p.id || '?v=' || replace(replace(replace(p.updated_at, ':', ''), '-', ''), '.', '') END AS image";
  const PRODUCT_SELECT = `SELECT ${imageUrls ? P_COLS + ', ' + P_IMAGE : 'p.*'}, b.name AS brand_name, c.name AS category_name, c.slug AS category_slug, c.icon AS category_icon,
      s.store_name AS seller_name, s.slug AS seller_slug, ${IS_SAMPLE} AS sample, sr.a AS seller_rating, pr.a AS rating, COALESCE(pr.n,0) AS review_count
      FROM products p JOIN brands b ON b.id=p.brand_id JOIN categories c ON c.id=p.category_id JOIN sellers s ON s.id=p.seller_id ${starsBy('product_id', 'pr', 'p.id')} ${starsBy('seller_id', 'sr', 's.id')}`;
  async function attachAttrs(products) {
    if (!products.length) return products;
    const ids = products.map((p) => p.id);
    const rows = await db.all(`SELECT v.product_id, a.key, a.type, v.num_value, v.text_value, v.bool_value FROM product_attribute_values v
      JOIN attribute_definitions a ON a.id=v.attribute_id WHERE v.product_id IN (${ids.map(() => '?').join(',')})`, ids);
    const by = new Map(products.map((p) => [p.id, (p.attrs = {}, p)]));
    for (const r of rows) {
      by.get(r.product_id).attrs[r.key] = r.type === 'number' ? r.num_value : r.type === 'bool' ? !!r.bool_value : r.text_value;
    }
    return products;
  }
  async function attributeDefs(categoryId) {
    return (await db.all('SELECT * FROM attribute_definitions WHERE category_id=? ORDER BY sort, id', [categoryId]))
      .map((a) => ({ ...a, enum_values: a.enum_values ? JSON.parse(a.enum_values) : null, filterable: !!a.filterable, required: !!a.required }));
  }
  function publicProduct(p) {
    const { views, reject_reason, sample, ...rest } = p; return sample ? { ...rest, sample: true } : rest;
  }

  // get(fn) runs one check. The table upload passes one that notes every error of a row instead of stopping at the first.
  function readAttributes(defs, attrs = {}, get = (f) => f()) {
    const out = [];
    for (const d of defs) get(() => {
      const v = attrs[d.key]; const k = 'attr_' + d.key;
      const empty = v === undefined || v === null || v === '';
      if (empty) { if (d.required && d.type !== 'bool') bad('required', k); if (d.type !== 'bool') return; }
      let num = null, text = null, boolean = null;
      if (d.type === 'number') { num = Number(String(v).replace(',', '.')); if (!Number.isFinite(num) || num < 0) bad('invalid', k); }
      else if (d.type === 'enum') { if (!d.enum_values.includes(String(v))) bad('invalid', k); text = String(v); }
      else if (d.type === 'bool') { const b = String(v ?? '').toLowerCase(); if (!['true', '1', 'false', '0', ''].includes(b)) bad('invalid', k); boolean = b === 'true' || b === '1' ? 1 : 0; }
      else { text = String(v).slice(0, 200); }
      out.push([d.id, num, text, boolean]);
    });
    return out;
  }
  async function writeAttributes(productId, values, isNew = false) {
    if (!isNew) await db.run('DELETE FROM product_attribute_values WHERE product_id=?', [productId]);
    if (values.length) await db.run(`INSERT INTO product_attribute_values (product_id, attribute_id, num_value, text_value, bool_value) VALUES ${values.map(() => '(?,?,?,?,?)').join(',')}`, values.flatMap((v) => [productId, ...v]));
  }

  /* ---------------- orders & money */
  async function refreshOrderStatus(orderId) {
    const subs = (await db.all('SELECT status FROM seller_orders WHERE order_id=?', [orderId])).map((r) => r.status);
    let st;
    if (subs.every((s) => s === 'pending_payment')) st = 'pending_payment';
    else if (subs.every((s) => ['cancelled', 'rejected'].includes(s))) st = 'cancelled';
    else if (subs.every((s) => ['delivered', 'completed', 'cancelled', 'rejected'].includes(s))) st = 'delivered';
    else if (subs.some((s) => ['accepted', 'packed', 'shipped', 'delivered', 'completed'].includes(s))) st = 'processing';
    else st = 'confirmed';
    await db.run('UPDATE orders SET status=? WHERE id=?', [st, orderId]);
  }
  // Stock rows are always changed in product order, so two orders with the same products cannot wait for each other for ever.
  const byProduct = (a, b) => a.productId - b.productId;
  async function restock(soIds) {
    const items = await db.all(`SELECT product_id, SUM(qty) AS qty FROM order_items WHERE seller_order_id IN (${soIds.map(() => '?').join(',')}) GROUP BY product_id ORDER BY product_id`, soIds);
    await restockLines(items);
  }
  async function restockLines(items) { for (const it of [...items].sort((a, b) => a.product_id - b.product_id)) await db.run('UPDATE products SET stock = stock + ? WHERE id=?', [it.qty, it.product_id]); }
  // all status changes of a seller order go through here
  async function changeSellerOrderStatus(soId, to, actor, { userId = null, reason = null, tracking = null } = {}) {
    const ref = await db.get('SELECT order_id FROM seller_orders WHERE id=?', [soId]);
    if (!ref) notFound();
    await tx(async () => { // the state is read after the lock, so two clicks at once cannot both refund or both return the stock
      const so = await db.get('SELECT so.*, o.payment_method, o.buyer_user_id, o.number FROM seller_orders so JOIN orders o ON o.id=so.order_id WHERE so.id=?', [soId]);
      assertTransition(so.status, to, actor);
      if (to === 'rejected' && !reason) bad('required', 'reason');
      if (to === 'shipped' && so.delivery_method === 'delivery' && !tracking) bad('required', 'tracking');
      let refund = null;
      if ((to === 'rejected' || to === 'cancelled') && so.payment_method === 'card' && so.status !== 'pending_payment') {
        const pay = await db.get("SELECT * FROM payments WHERE order_id=? AND status IN ('succeeded','partially_refunded')", [so.order_id]);
        if (pay) refund = { pay, amount: so.items_qepik + so.delivery_fee_qepik, res: await payment.refund(pay.provider_ref, so.items_qepik + so.delivery_fee_qepik) };
      }
      const t = iso();
      await db.run('UPDATE seller_orders SET status=?, reject_reason=COALESCE(?,reject_reason), tracking=COALESCE(?,tracking), delivered_at=CASE WHEN ?=\'delivered\' THEN ? ELSE delivered_at END, updated_at=? WHERE id=?',
        [to, reason, tracking, to, t, t, soId]);
      await db.run('INSERT INTO seller_order_events (seller_order_id, from_status, to_status, actor, note, created_at) VALUES (?,?,?,?,?,?)', [soId, so.status, to, actor, reason || tracking || null, t]);
      if (to === 'rejected' || to === 'cancelled') await restock([soId]);
      if (refund) {
        const refunded = refund.pay.refunded_qepik + refund.amount;
        await db.run('UPDATE payments SET refunded_qepik=?, status=?, updated_at=? WHERE id=?', [refunded, refunded >= refund.pay.amount_qepik ? 'refunded' : 'partially_refunded', t, refund.pay.id]);
        await ledger('refund', [{ account: 'buyer_clearing', amount: refund.amount, soId }, { account: 'platform_cash', amount: -refund.amount, soId }]);
      }
      // nothing left to pay for: close the unpaid payment so its page can no longer be paid
      if (to === 'cancelled' && so.status === 'pending_payment' && !await db.get("SELECT 1 FROM seller_orders WHERE order_id=? AND status='pending_payment'", [so.order_id]))
        await db.run("UPDATE payments SET status='failed', updated_at=? WHERE order_id=? AND status='pending'", [t, so.order_id]);
      if (to === 'delivered') {
        const availableAt = iso(addDays(now(), await settingInt('hold_days', 14)));
        if (so.payment_method === 'card') {
          const gross = so.items_qepik + so.delivery_fee_qepik;
          await ledger('sale', [
            { account: 'buyer_clearing', amount: gross, soId },
            { account: 'commission_revenue', amount: -so.commission_qepik, soId },
            { account: 'seller_payable', sellerId: so.seller_id, soId, amount: -(gross - so.commission_qepik), availableAt }
          ]);
        } else { // cash on delivery: the seller holds the cash and owes the platform its commission
          await ledger('cod_commission', [
            { account: 'seller_payable', sellerId: so.seller_id, soId, amount: so.commission_qepik, availableAt: t },
            { account: 'commission_revenue', amount: -so.commission_qepik, soId }
          ]);
        }
      }
      await refreshOrderStatus(so.order_id);
      await audit(userId, 'seller_order.' + to, 'seller_order', soId, { from: so.status, reason, tracking });
      const msg = { accepted: 'qəbul edildi', rejected: 'satıcı tərəfindən imtina edildi', packed: 'qablaşdırıldı', shipped: 'göndərildi', delivered: 'çatdırıldı', cancelled: 'ləğv edildi' }[to];
      if (msg && so.buyer_user_id) {
        await notify({ userId: so.buyer_user_id, text: `Sifariş ${so.number}: ${msg}` });
        const b = mail && to !== 'packed' && actor !== 'buyer' ? await db.get('SELECT email FROM users WHERE id=?', [so.buyer_user_id]) : null;
        if (b) await letter(b.email, 'order_status', `Sifariş ${so.number}: ${msg}`, ['Salam!', '', `${so.number} nömrəli sifarişiniz ${msg}.`, ...(to === 'rejected' && reason ? [`Səbəb: ${reason}`] : []), ...(to === 'shipped' && tracking ? [`İzləmə: ${tracking}`] : []), ...(refund ? [`Kartınıza qaytarılacaq məbləğ: ${formatAzn(refund.amount)}`] : []), ...(to === 'delivered' ? ['Malı yoxladıqdan sonra sifariş səhifəsindən rəy yaza bilərsiniz.'] : []), '', 'Sifarişlərinizə baxmaq üçün:'], '/account');
      }
      if (to === 'cancelled' && actor !== 'seller') await notify({ sellerId: so.seller_id, text: `Sifariş ${so.number} ləğv edildi` });
    }, 'order:' + ref.order_id);
  }
  async function sweepCompleted() {
    const cutoff = iso(addDays(now(), -await settingInt('hold_days', 14)));
    for (const so of await db.all("SELECT id FROM seller_orders WHERE status='delivered' AND delivered_at <= ?", [cutoff])) {
      if (!(await db.run("UPDATE seller_orders SET status='completed', updated_at=? WHERE id=? AND status='delivered'", [iso(), so.id])).changes) continue;
      await db.run('INSERT INTO seller_order_events (seller_order_id, from_status, to_status, actor, created_at) VALUES (?,?,?,?,?)', [so.id, 'delivered', 'completed', 'system', iso()]);
    }
  }
  // A buyer who opens the card page and leaves must not hold the stock for ever: after payment_minutes the order is cancelled.
  // If the money still arrives later, the webhook records it and refunds it.
  async function sweepUnpaid() {
    const ms = now().getTime(); if (ms - (state.lastSweep ?? -Infinity) < 60000) return; state.lastSweep = ms;
    await db.run('DELETE FROM sessions WHERE expires_at <= ?', [iso()]);
    await db.run('DELETE FROM login_attempts WHERE since <= ?', [new Date(ms - 600000).toISOString()]);
    await db.run('DELETE FROM password_resets WHERE expires_at <= ?', [new Date(ms - 3600000).toISOString()]);
    // an expired reset letter is of no use, so its text goes (it may never have been sent)
    if (mail) await db.run("UPDATE emails SET body='', status=CASE WHEN status='queued' THEN 'failed' ELSE status END WHERE kind='password_reset' AND body<>'' AND created_at <= ?", [new Date(ms - 3600000).toISOString()]);
    if (mail?.send) state.mailWaiting = true; // letters that failed earlier get their next try
    const cutoff = new Date(ms - await settingInt('payment_minutes', 60) * 60000).toISOString();
    const stale = await db.all("SELECT DISTINCT order_id FROM seller_orders WHERE status='pending_payment' AND created_at <= ?", [cutoff]);
    for (const { order_id: id } of stale) {
      await tx(async () => {
        const due = await db.all("SELECT id FROM seller_orders WHERE order_id=? AND status='pending_payment'", [id]);
        if (!due.length) return;
        for (const so of due) {
          await db.run("UPDATE seller_orders SET status='cancelled', updated_at=? WHERE id=?", [iso(), so.id]);
          await db.run('INSERT INTO seller_order_events (seller_order_id, from_status, to_status, actor, note, created_at) VALUES (?,?,?,?,?,?)', [so.id, 'pending_payment', 'cancelled', 'system', 'payment_expired', iso()]);
        }
        await restock(due.map((x) => x.id));
        await db.run("UPDATE payments SET status='failed', updated_at=? WHERE order_id=? AND status='pending'", [iso(), id]);
        await refreshOrderStatus(id);
      }, 'order:' + id);
    }
  }
  async function sellerBalance(sellerId) {
    const t = iso();
    const r = await db.get(`SELECT
        COALESCE(-SUM(CASE WHEN available_at IS NULL OR available_at <= ? THEN amount_qepik END),0) AS available,
        COALESCE(-SUM(CASE WHEN available_at > ? THEN amount_qepik END),0) AS pending
      FROM ledger_entries WHERE account='seller_payable' AND seller_id=?`, [t, t, sellerId]);
    const paid = (await db.get("SELECT COALESCE(SUM(amount_qepik),0) AS v FROM payouts WHERE seller_id=? AND status='paid'", [sellerId])).v;
    const inTransit = (await db.get("SELECT COALESCE(SUM(amount_qepik),0) AS v FROM payouts WHERE seller_id=? AND status='approved'", [sellerId])).v;
    const held = await returns.held(sellerId, t); // asked back by a buyer: not paid out until the return ends
    return { available: r.available - held, pending: r.pending, held, paid, in_transit: inTransit };
  }

  async function quote(items, pickupSellerIds = [], user = null) {
    if (!Array.isArray(items) || !items.length) bad('empty_cart', 'items');
    if (items.length > 200) bad('invalid', 'items');
    const merged = new Map(); // the same product twice counts as one line, so stock is checked on the sum
    for (const it of items) { const id = Number(it && it.productId); merged.set(id, (merged.get(id) || 0) + Number(it && it.qty)); }
    const groups = new Map(); const problems = [];
    for (const [productId, qty] of merged) {
      if (!Number.isInteger(qty) || qty < 1 || qty > 999) bad('invalid', 'qty');
      const p = await db.get(`${PRODUCT_SELECT} WHERE p.id=? AND p.status='approved' AND s.status='approved'`, [productId || 0]);
      if (!p) { problems.push({ productId, problem: 'unavailable' }); continue; }
      if (p.sample && !SAMPLE.test(user?.email || '')) problems.push({ productId: p.id, problem: 'sample' });
      else if (p.stock < qty) problems.push({ productId: p.id, problem: 'stock', stock: p.stock });
      const seller = await db.get('SELECT id, store_name, slug, delivery_fee_qepik, free_delivery_from_qepik, pickup_address FROM sellers WHERE id=?', [p.seller_id]);
      if (p.sample) seller.sample = true;
      if (!groups.has(seller.id)) groups.set(seller.id, { seller, lines: [], items_qepik: 0 });
      const g = groups.get(seller.id);
      const line = p.price_qepik * qty;
      g.lines.push({ productId: p.id, title: p.title, brand_name: p.brand_name, sku: p.sku, image: p.image, category_icon: p.category_icon, unit_price_qepik: p.price_qepik, qty, line_qepik: line, stock: p.stock, category_id: p.category_id });
      g.items_qepik += line;
    }
    let total = 0;
    const out = [...groups.values()].map((g) => {
      const pickup = pickupSellerIds.map(Number).includes(g.seller.id) && !!g.seller.pickup_address;
      const freeFrom = g.seller.free_delivery_from_qepik; // 0 = the store has no free-delivery threshold
      const fee = pickup || (freeFrom > 0 && g.items_qepik >= freeFrom) ? 0 : g.seller.delivery_fee_qepik;
      total += g.items_qepik + fee;
      return { ...g, delivery_method: pickup ? 'pickup' : 'delivery', delivery_fee_qepik: fee, subtotal_qepik: g.items_qepik + fee };
    });
    return { groups: out, total_qepik: total, problems };
  }

  /* ---------------- routes */
  const routes = [];
  const r = (method, path, opts, fn) => { if (typeof opts === 'function') { fn = opts; opts = {}; }
    const keys = []; const re = new RegExp('^' + path.replace(/:(\w+)/g, (_, k) => (keys.push(k), '([^/]+)')) + '$');
    routes.push({ method, re, keys, opts, fn }); };

  // --- auth
  r('POST', '/auth/register', async ({ body }) => {
    const a = await newAccountFields(body);
    const hash = await hashPassword(a.pw);
    const id = (await db.run('INSERT INTO users (email, phone, name, password_hash, role, created_at) VALUES (?,?,?,?,?,?)', [a.email, a.phone, a.name, hash, 'buyer', iso()])).lastInsertRowid;
    return { body: { ok: true, portal: 'buyer' }, setToken: await createSession(Number(id), 'buyer') };
  });
  // a new store and its owner's account in one step; the account signs in to the seller cabinet only
  r('POST', '/auth/register-seller', async ({ body }) => {
    const a = await newAccountFields(body); const f = await storeFields(body);
    const hash = await hashPassword(a.pw);
    const ids = await tx(async () => {
      const uid = Number((await db.run('INSERT INTO users (email, phone, name, password_hash, role, created_at) VALUES (?,?,?,?,?,?)', [a.email, a.phone, a.name, hash, 'seller', iso()])).lastInsertRowid);
      return { uid, sid: await createStore(uid, f) };
    });
    return { status: 201, body: { ok: true, portal: 'seller', id: ids.sid, status: 'pending' }, setToken: await createSession(ids.uid, 'seller') };
  });
  r('POST', '/auth/login', async ({ body }) => {
    const email = String(body.email || '').trim().toLowerCase();
    const portal = PORTALS.includes(body.portal) ? body.portal : 'buyer';
    const key = portal + ':' + email;
    await db.run('DELETE FROM login_attempts WHERE key=? AND since <= ?', [key, new Date(now().getTime() - 600000).toISOString()]);
    // counted before the password is checked, so many guesses sent at once are counted too
    const tries = await db.get('INSERT INTO login_attempts (key, n, since) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET n=login_attempts.n+1 RETURNING n', [key, iso()]);
    if (tries.n > (portal === 'buyer' ? 10 : 5)) throw new HttpError(429, 'too_many_attempts');
    const u = await db.get('SELECT * FROM users WHERE email=?', [email]);
    const ok = u && (await verifyPassword(String(body.password || ''), u.password_hash)) && await portalAllows(u, portal);
    if (!ok) { if (u) await audit(u.id, 'auth.login_failed', 'user', u.id, { portal }); throw new HttpError(401, 'bad_credentials'); }
    await db.run('DELETE FROM login_attempts WHERE key=?', [key]);
    if (portal !== 'buyer') await audit(u.id, 'auth.login', 'user', u.id, { portal });
    return { body: { ok: true, portal, must_change_pw: !!u.must_change_pw }, setToken: await createSession(u.id, portal) };
  });
  // Sign in with Google: buyers get an account on first use; a seller signs in only with the e-mail their store account
  // already has. The admin cabinet stays password-only.
  r('POST', '/auth/google', async ({ body }) => {
    if (!googleVerify || !googleClientId) throw new HttpError(404, 'not_found');
    const portal = ['buyer', 'seller'].includes(body.portal) ? body.portal : 'buyer';
    let c; try { c = await googleVerify(String(body.credential || '')); } catch { c = null; }
    const okIss = c && ['accounts.google.com', 'https://accounts.google.com'].includes(c.iss);
    if (!c || !okIss || c.aud !== googleClientId || !(Number(c.exp) * 1000 > now().getTime()) || !(c.email_verified === true || c.email_verified === 'true') || !c.email)
      throw new HttpError(401, 'google_failed');
    const email = String(c.email).trim().toLowerCase();
    if (!demo && SAMPLE.test(email)) throw new HttpError(403, 'google_no_account'); // whoever holds that mail domain is not our sample account
    let u = await db.get('SELECT * FROM users WHERE email=?', [email]);
    if (!u && portal === 'buyer') {
      const id = (await db.run('INSERT INTO users (email, phone, name, password_hash, role, created_at) VALUES (?,?,?,?,?,?)',
        [email, null, String(c.name || email.split('@')[0]).slice(0, 80), 'google$', 'buyer', iso()])).lastInsertRowid;
      u = await db.get('SELECT * FROM users WHERE id=?', [Number(id)]);
    }
    if (!u || !await portalAllows(u, portal)) throw new HttpError(403, 'google_no_account');
    await audit(u.id, 'auth.google', 'user', u.id, { portal });
    return { body: { ok: true, portal, must_change_pw: !!u.must_change_pw }, setToken: await createSession(u.id, portal) };
  });
  if (demo) r('POST', '/demo/switch', async ({ body }) => {
    const email = String(body.email || '').trim().toLowerCase(); if (!email.endsWith('@demo.az')) notFound(); // sample accounts only
    const u = await db.get('SELECT id, role FROM users WHERE email=?', [email]);
    if (!u) notFound();
    const portal = u.role === 'admin' ? 'admin' : await membership(u.id) ? 'seller' : 'buyer';
    return { body: { ok: true, portal }, setToken: await createSession(u.id, portal) };
  });
  r('POST', '/auth/password', { auth: true }, async ({ body, user, token }) => {
    const u = await db.get('SELECT password_hash FROM users WHERE id=?', [user.id]);
    // an account opened with Google has no password yet: its owner sets the first one here
    if (!user.no_password && !(await verifyPassword(String(body.current_password || ''), u.password_hash))) bad('wrong_password', 'current_password');
    const pw = str(body, 'new_password', { min: 8, max: 128 });
    if (pw === String(body.current_password)) bad('same_password', 'new_password');
    await db.run('UPDATE users SET password_hash=?, must_change_pw=0 WHERE id=?', [await hashPassword(pw), user.id]);
    await db.run('DELETE FROM sessions WHERE user_id=? AND token<>?', [user.id, token]); // sign out other devices
    await db.run('DELETE FROM password_resets WHERE user_id=?', [user.id]);
    await audit(user.id, 'auth.password_changed', 'user', user.id);
    await changedLetter(user.email);
    return { body: { ok: true } };
  });
  const changedLetter = (to) => letter(to, 'password_changed', 'Parolunuz dəyişdirildi', ['Salam!', '', 'Lucemoon hesabınızın parolu indicə dəyişdirildi.', 'Bunu siz etməmisinizsə, giriş səhifəsində “Parolu unutmusunuz?” düyməsi ilə yeni parol təyin edin.']);
  // Forgotten password: a one-time link to the account's own e-mail, valid for an hour. The answer is the same whether or not
  // the account exists. The admin cabinet has no such link.
  r('POST', '/auth/forgot', async ({ body }) => {
    if (!mail) notFound();
    const email = str(body, 'email', { max: 120 }).toLowerCase(); if (!EMAIL.test(email)) bad('invalid', 'email');
    const portal = oneOf(body, 'portal', ['buyer', 'seller']);
    const u = await db.get('SELECT * FROM users WHERE email=?', [email]);
    if (u && await portalAllows(u, portal)) await tx(async () => {
      if ((await db.get('SELECT COUNT(*) AS n FROM password_resets WHERE user_id=? AND created_at > ?', [u.id, new Date(now().getTime() - 3600000).toISOString()])).n >= 3) return; // a mailbox is not flooded
      const code = randomToken(32);
      await db.run('INSERT INTO password_resets (token_hash, user_id, expires_at, created_at) VALUES (?,?,?,?)', [await sha256(code), u.id, new Date(now().getTime() + 3600000).toISOString(), iso()]);
      await audit(u.id, 'auth.reset_requested', 'user', u.id, { portal });
      // the code is after #, a part of the address that browsers never send to a server
      await letter(u.email, 'password_reset', 'Parolun bərpası', ['Salam!', '', 'Lucemoon hesabınız üçün yeni parol təyin etmək istəyirsinizsə, bu keçidi açın. Keçid 1 saat işləyir və yalnız bir dəfə istifadə olunur.', 'Bunu siz istəməmisinizsə, heç nə etməyin, parolunuz dəyişməyəcək.'], `/reset#${portal}.${code}`);
    }, 'user:' + u.id);
    return { body: { ok: true } };
  });
  r('POST', '/auth/reset', async ({ body }) => {
    if (!mail) notFound();
    const pw = str(body, 'new_password', { min: 8, max: 128 }); const code = String(body.token || '');
    const row = /^[0-9a-f]{64}$/.test(code) && await db.get('SELECT user_id FROM password_resets WHERE token_hash=? AND expires_at > ?', [await sha256(code), iso()]);
    if (!row) throw new HttpError(410, 'reset_expired');
    const hash = await hashPassword(pw);
    await tx(async () => {
      if (!(await db.run('DELETE FROM password_resets WHERE token_hash=?', [await sha256(code)])).changes) throw new HttpError(410, 'reset_expired'); // used a moment ago
      const u = await db.get('SELECT id, email FROM users WHERE id=?', [row.user_id]);
      await db.run('UPDATE users SET password_hash=?, must_change_pw=0 WHERE id=?', [hash, u.id]);
      await db.run('DELETE FROM password_resets WHERE user_id=?', [u.id]);
      await db.run('DELETE FROM sessions WHERE user_id=?', [u.id]); // whoever was signed in is signed out
      for (const p of PORTALS) await db.run('DELETE FROM login_attempts WHERE key=?', [p + ':' + u.email]);
      await audit(u.id, 'auth.password_reset', 'user', u.id);
      await changedLetter(u.email);
    }, 'user:' + row.user_id);
    return { body: { ok: true } };
  });
  r('POST', '/auth/logout', async ({ token }) => { if (token) await db.run('DELETE FROM sessions WHERE token=?', [token]); return { body: { ok: true }, setToken: '' }; });
  r('GET', '/seller-terms', async () => ({ body: await terms.publicTerms() }));
  r('GET', '/me', async ({ user }) => {
    const features = { reset: !!mail, documents: !!files, letters: !!mail };
    if (!user) return { body: { user: null, features } };
    const m = user.portal === 'seller' ? await membership(user.id) : null;
    const [whose, id] = m ? ['seller_id', m.id] : ['user_id', user.id];
    const unread = (await db.get(`SELECT COUNT(*) AS n FROM notifications WHERE read=0 AND ${whose}=?`, [id])).n;
    const latest = unread ? await db.get(`SELECT id, text FROM notifications WHERE read=0 AND ${whose}=? ORDER BY id DESC LIMIT 1`, [id]) : null;
    const papers = m && files && PERMS.docs.includes(m.member_role) ? !await db.get("SELECT 1 AS x FROM seller_documents WHERE seller_id=? AND kind='voen'", [m.id]) : false;
    return { body: { user, seller: m && { id: m.id, store_name: m.store_name, slug: m.slug, rating: (await reviews.sellerStars(m.id)).rating, status: m.status, member_role: m.member_role, reject_reason: m.reject_reason, needs_voen_document: papers }, unread, latest, features } };
  });
  r('GET', '/notifications', { auth: true }, async ({ user }) => {
    const m = await membership(user.id);
    const list = await db.all(`SELECT * FROM notifications WHERE user_id=? ${m ? 'OR seller_id=' + Number(m.id) : ''} ORDER BY id DESC LIMIT 50`, [user.id]);
    await db.run(`UPDATE notifications SET read=1 WHERE user_id=? ${m ? 'OR seller_id=' + Number(m.id) : ''}`, [user.id]);
    return { body: list };
  });

  // --- catalog
  r('GET', '/catalog/home', async () => {
    const live = "p.category_id=c.id AND p.status='approved' AND s.status='approved'";
    const cats = await each(await db.all(`SELECT c.*, (SELECT COUNT(*) FROM products p JOIN sellers s ON s.id=p.seller_id WHERE ${live}) AS count,
                         (SELECT MIN(p.price_qepik) FROM products p JOIN sellers s ON s.id=p.seller_id WHERE ${live}) AS min_price
                         FROM categories c WHERE parent_id IS NULL ORDER BY sort`),
      async (c) => ({ ...c, brands: (await db.all(`SELECT b.name FROM products p JOIN sellers s ON s.id=p.seller_id JOIN brands b ON b.id=p.brand_id WHERE ${live.replace(/c\.id/g, '?')} GROUP BY b.id ORDER BY COUNT(*) DESC LIMIT 3`, [c.id])).map((b) => b.name) }));
    const featured = (await attachAttrs(await db.all(`${PRODUCT_SELECT} WHERE p.status='approved' AND s.status='approved' AND p.compare_at_qepik IS NOT NULL ORDER BY sample, p.id LIMIT 8`))).map(publicProduct);
    const brands = await db.all(`SELECT b.name, COUNT(p.id) AS n FROM brands b JOIN products p ON p.brand_id=b.id AND p.status='approved' GROUP BY b.id ORDER BY n DESC LIMIT 12`);
    const sellers = await db.all(`SELECT s.id, s.store_name, s.slug, ${IS_SAMPLE} AS sample, sr.a AS rating, COALESCE(sr.n,0) AS review_count FROM sellers s ${starsBy('seller_id', 'sr', 's.id')} WHERE s.status='approved' ORDER BY sample, COALESCE(sr.a,0) DESC, COALESCE(sr.n,0) DESC, s.id`);
    // how much of the catalogue is real, while there are sample stores in it
    const samples = sampleOrders ? 0 : (await db.get(`SELECT COUNT(*) AS n FROM products p JOIN sellers s ON s.id=p.seller_id WHERE p.status='approved' AND s.status='approved' AND ${IS_SAMPLE}=1`)).n;
    return { body: { categories: cats, featured, brands, sellers, samples } };
  });
  r('GET', '/catalog/categories', async () => ({ body: await each(await db.all('SELECT * FROM categories ORDER BY sort'), async (c) => ({ ...c, attributes: await attributeDefs(c.id) })) }));
  r('GET', '/catalog/products', async ({ query }) => {
    const cat = query.category ? await db.get('SELECT * FROM categories WHERE slug=?', [query.category]) : null;
    if (query.category && !cat) notFound();
    let rows = await db.all(`${PRODUCT_SELECT} WHERE p.status='approved' AND s.status='approved' ${cat ? 'AND (p.category_id=? OR c.parent_id=?)' : ''} ${query.seller ? 'AND s.slug=?' : ''} ORDER BY sample, p.id`,
      [...(cat ? [cat.id, cat.id] : []), ...(query.seller ? [query.seller] : [])]);
    await attachAttrs(rows);
    const qt = tokens(query.q || '');
    rows = rows.filter((p) => matches(p, qt));
    const defs = cat ? (await attributeDefs(cat.id)).filter((d) => d.filterable) : [];
    const list = (k) => (query[k] ? String(query[k]).split(',').filter(Boolean) : []);
    const filters = {
      brand: (p, vals) => vals.includes(p.brand_name),
      seller_name: (p, vals) => vals.includes(p.seller_name),
      ...Object.fromEntries(defs.map((d) => [d.key, (p, vals) => vals.includes(String(p.attrs[d.key]))]))
    };
    const active = Object.fromEntries(Object.keys(filters).map((k) => [k, list(k === 'brand' || k === 'seller_name' ? k : 'f_' + k)]).filter(([, v]) => v.length));
    const lim = (v) => { try { return v ? toQepik(v) : null; } catch { return null; } }; // a price limit that is not a number is ignored
    const min = lim(query.min), max = lim(query.max);
    const base = rows.filter((p) => (min == null || p.price_qepik >= min) && (max == null || p.price_qepik <= max) && (!query.instock || p.stock > 0));
    const passes = (p, except) => Object.entries(active).every(([k, vals]) => k === except || filters[k](p, vals));
    const facet = (key, label, valueOf, unit, type) => {
      const counts = new Map();
      for (const p of base) if (passes(p, key)) { const v = valueOf(p); if (v !== undefined && v !== null && v !== '') counts.set(String(v), (counts.get(String(v)) || 0) + 1); }
      const values = [...counts.entries()].map(([value, count]) => ({ value, count, selected: (active[key] || []).includes(value) }));
      values.sort((a, b) => (type === 'number' ? Number(a.value) - Number(b.value) : a.value.localeCompare(b.value)));
      return { key, label, unit, type, param: key === 'brand' || key === 'seller_name' ? key : 'f_' + key, values };
    };
    const facets = [facet('brand', 'Brend', (p) => p.brand_name), ...defs.map((d) => facet(d.key, d.label, (p) => p.attrs[d.key], d.unit, d.type)), facet('seller_name', 'Satıcı', (p) => p.seller_name)]
      .filter((f) => f.values.length > 1 || f.values.some((v) => v.selected));
    let items = base.filter((p) => passes(p, null));
    const sort = { price_asc: (a, b) => a.price_qepik - b.price_qepik, price_desc: (a, b) => b.price_qepik - a.price_qepik, new: (a, b) => b.id - a.id }[query.sort];
    if (sort) items.sort(sort);
    const prices = rows.map((p) => p.price_qepik);
    const store = query.seller ? await db.get(`SELECT s.id, s.store_name, s.slug, ${IS_SAMPLE} AS sample, sr.a AS rating, COALESCE(sr.n,0) AS review_count, s.description, s.return_policy, s.delivery_fee_qepik, s.free_delivery_from_qepik, s.pickup_address, s.legal_type,
      s.pilot_no, s.pilot_from, (SELECT COUNT(*) FROM products p WHERE p.seller_id=s.id AND p.status='approved') AS product_count FROM sellers s ${starsBy('seller_id', 'sr', 's.id')} WHERE s.slug=? AND s.status='approved'`, [query.seller]) : null;
    const offer = store && pilotOf(store, await terms.get('pilot_days'), now());
    const founder = (x) => { if (!x) return x; const { pilot_no, pilot_from, ...rest } = x; return { ...rest, founder: !!offer && offer.phase !== 'free' }; };
    return { body: { category: cat && { ...cat, attributes: await attributeDefs(cat.id) }, store: founder(store) || null, total: items.length, items: items.slice(0, Math.min(5000, Math.max(120, Number(query.limit) || 0))).map(publicProduct), facets,
      price_range: prices.length ? [Math.min(...prices), Math.max(...prices)] : [0, 0] } };
  });
  r('GET', '/catalog/products/:id', async ({ params }) => {
    const p = await db.get(`${PRODUCT_SELECT} WHERE p.id=? AND p.status='approved' AND s.status='approved'`, [Number(params.id)]);
    if (!p) notFound();
    await db.run('UPDATE products SET views=views+1 WHERE id=?', [p.id]);
    await attachAttrs([p]);
    const defs = await attributeDefs(p.category_id);
    const specs = defs.filter((d) => p.attrs[d.key] !== undefined).map((d) => ({ label: d.label, unit: d.unit, type: d.type, value: p.attrs[d.key] }));
    const seller = await db.get('SELECT id, store_name, slug, delivery_fee_qepik, free_delivery_from_qepik, pickup_address, return_policy FROM sellers WHERE id=?', [p.seller_id]);
    const similar = (await attachAttrs(await db.all(`${PRODUCT_SELECT} WHERE p.category_id=? AND p.id<>? AND p.status='approved' AND s.status='approved' ORDER BY sample, ABS(p.price_qepik-?) LIMIT 4`, [p.category_id, p.id, p.price_qepik]))).map(publicProduct);
    return { body: { product: publicProduct(p), specs, seller: { ...seller, ...await reviews.sellerStars(seller.id) }, similar, reviews: await reviews.ofProduct(p.id) } };
  });

  // a seller's own product photo; before approval only the store itself and the admin see it
  r('GET', '/images/:id', async ({ params, user }) => {
    const p = await db.get("SELECT p.image, p.seller_id, p.status, s.status AS store_status FROM products p JOIN sellers s ON s.id=p.seller_id WHERE p.id=?", [Number(params.id)]);
    const m = p && p.image && /^data:(image\/(?:webp|jpeg|png));base64,(.+)$/.exec(p.image);
    if (!m) notFound();
    const open = p.status === 'approved' && p.store_status === 'approved';
    if (!open && !(user && (user.role === 'admin' || (await membership(user.id))?.id === p.seller_id))) notFound();
    return { file: { type: m[1], base64: m[2], open } };
  });

  // --- cart & checkout
  r('POST', '/cart/quote', async ({ body, user }) => ({ body: await quote(body.items, body.pickupSellers || [], user) }));
  r('POST', '/checkout', async ({ body, user }) => {
    const b = body.buyer || {};
    const buyerName = str(b, 'name', { min: 2, max: 80 });
    const phone = normPhone(b.phone); if (!PHONE.test(phone)) bad('invalid', 'phone');
    const method = oneOf(body, 'paymentMethod', ['card', 'cod']);
    if (method === 'card' && payment.name === 'none') bad('no_cards', 'paymentMethod');
    const q = await quote(body.items, body.pickupSellers || [], user);
    const allPickup = q.groups.length > 0 && q.groups.every((g) => g.delivery_method === 'pickup'); // nothing to deliver: no address needed
    const city = str(b, 'city', { max: 60, optional: allPickup }); const address = str(b, 'address', { min: 5, max: 200, optional: allPickup });
    if (q.problems.length) throw Object.assign(new HttpError(409, q.problems.some((x) => x.problem === 'sample') ? 'sample_goods' : 'cart_changed'), { extra: q });
    const result = await tx(async () => {
      const t = iso();
      const number = 'EM-' + now().toISOString().slice(2, 10).replace(/-/g, '') + '-' + randomToken(3).toUpperCase();
      const orderId = Number((await db.run(`INSERT INTO orders (number, buyer_user_id, buyer_name, buyer_phone, city, address, payment_method, total_qepik, status, created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?)`, [number, user ? user.id : null, buyerName, phone, city, address, method, q.total_qepik, method === 'card' ? 'pending_payment' : 'confirmed', t])).lastInsertRowid);
      for (const l of q.groups.flatMap((g) => g.lines).sort(byProduct)) {
        if (!(await db.run('UPDATE products SET stock=stock-? WHERE id=? AND stock>=?', [l.qty, l.productId, l.qty])).changes) throw new HttpError(409, 'cart_changed');
      }
      const chosen = await terms.all();
      for (const g of q.groups) {
        let comm = 0; const offer = { pilot: await terms.pilot(g.seller.id), discount: chosen.pilot_discount_bps, min: chosen.min_commission_qepik };
        const lines = await each(g.lines, async (l) => { const c = await commissionFor(db, g.seller.id, l.category_id, l.line_qepik, offer); comm += c.amount; return { ...l, c }; });
        const status = method === 'card' ? 'pending_payment' : 'placed';
        const soId = Number((await db.run(`INSERT INTO seller_orders (order_id, seller_id, status, delivery_method, items_qepik, delivery_fee_qepik, commission_qepik, created_at, updated_at)
          VALUES (?,?,?,?,?,?,?,?,?)`, [orderId, g.seller.id, status, g.delivery_method, g.items_qepik, g.delivery_fee_qepik, comm, t, t])).lastInsertRowid);
        await db.run('INSERT INTO seller_order_events (seller_order_id, from_status, to_status, actor, created_at) VALUES (?,?,?,?,?)', [soId, null, status, 'buyer', t]);
        for (const l of lines) {
          await db.run(`INSERT INTO order_items (seller_order_id, product_id, title, sku, unit_price_qepik, qty, commission_bps, commission_qepik) VALUES (?,?,?,?,?,?,?,?)`,
            [soId, l.productId, l.title, l.sku, l.unit_price_qepik, l.qty, l.c.bps, l.c.amount]);
        }
        if (method === 'cod') {
          await notify({ sellerId: g.seller.id, text: `Yeni sifariş ${number} (qapıda ödəniş)` });
          await newOrderLetter(g.seller.id, number, lines, g.delivery_method, g.items_qepik + g.delivery_fee_qepik);
        }
      }
      let paymentId = null;
      if (method === 'card') paymentId = Number((await db.run('INSERT INTO payments (order_id, provider, amount_qepik, status, created_at, updated_at) VALUES (?,?,?,?,?,?)',
        [orderId, payment.name, q.total_qepik, 'pending', t, t])).lastInsertRowid);
      if (user && method === 'cod') await orderPlacedLetter(user.email, number, q.total_qepik);
      return { orderId, number, paymentId };
    });
    let redirectUrl = null, paymentRef = null;
    if (result.paymentId) {
      const pr = await payment.createPayment({ paymentId: result.paymentId, amountQ: q.total_qepik, description: 'Sifariş ' + result.number });
      await db.run('UPDATE payments SET provider_ref=? WHERE id=?', [pr.providerRef, result.paymentId]);
      redirectUrl = pr.redirectUrl; paymentRef = pr.providerRef;
    }
    return { body: { number: result.number, phone, total_qepik: q.total_qepik, payment_method: method, redirectUrl, paymentRef } };
  });
  const orderPlacedLetter = (to, number, total) => letter(to, 'order_placed', `Sifarişiniz qeydə alındı: ${number}`, ['Salam!', '', `${number} nömrəli sifarişiniz mağazaya göndərildi.`, `Məbləğ: ${formatAzn(total)}`, '', 'Sifarişin gedişinə baxmaq üçün:'], '/account');
  async function orderDetail(o) {
    const subs = await db.all(`SELECT so.*, s.store_name, s.slug AS seller_slug, s.contact_phone AS seller_phone, s.pickup_address FROM seller_orders so JOIN sellers s ON s.id=so.seller_id WHERE so.order_id=? ORDER BY so.id`, [o.id]);
    for (const so of subs) {
      so.items = await db.all('SELECT id, product_id, title, sku, unit_price_qepik, qty FROM order_items WHERE seller_order_id=? ORDER BY id', [so.id]);
      so.events = await db.all('SELECT to_status, note, created_at FROM seller_order_events WHERE seller_order_id=? ORDER BY id', [so.id]);
      delete so.commission_qepik;
    }
    await returns.forOrder(o.id, subs);
    await reviews.forOrder(o, subs);
    const pay = await db.get("SELECT status, amount_qepik, refunded_qepik, CASE WHEN status='pending' THEN provider_ref END AS ref FROM payments WHERE order_id=? ORDER BY id DESC", [o.id]);
    return { ...o, sub_orders: subs, payment: pay || null };
  }
  r('GET', '/orders/:number', async ({ params, query, user }) => {
    const o = await db.get('SELECT * FROM orders WHERE number=?', [params.number]);
    if (!o) notFound();
    const owner = user && (o.buyer_user_id === user.id || user.role === 'admin');
    if (!owner && normPhone(query.phone) !== o.buyer_phone) notFound(); // guests prove ownership with their phone
    return { body: await orderDetail(o) };
  });
  // the buyer's own order: signed in, or a guest who knows its phone
  async function orderFor(number, phone, user) { const o = await db.get('SELECT * FROM orders WHERE number=?', [number]); if (!o || !(user && o.buyer_user_id === user.id) && normPhone(phone) !== o.buyer_phone) notFound(); return o; }
  r('POST', '/orders/:number/cancel', async ({ params, query, body, user }) => {
    const o = await orderFor(params.number, body.phone || query.phone, user);
    const subs = await db.all('SELECT id, status FROM seller_orders WHERE order_id=?', [o.id]);
    const cancellable = subs.filter((s) => canTransition(s.status, 'cancelled', 'buyer'));
    if (!cancellable.length) throw new HttpError(409, 'not_cancellable');
    for (const s of cancellable) await changeSellerOrderStatus(s.id, 'cancelled', 'buyer', { userId: user && user.id });
    return { body: await orderDetail(await db.get('SELECT * FROM orders WHERE id=?', [o.id])) };
  });
  const returns = makeReturns({ r, db, tx, now, iso, each, HttpError, bad, notFound, str, int, oneOf, ledger, payment, restockLines, notify, notifyAdmins, letter, audit, settingInt, formatAzn, orderFor, may: (seller, perm) => PERMS[perm].includes(seller.member_role),
    storeLetter: (sellerId, subject, lines) => sellerLetter(sellerId, 'return', subject, lines, '/seller/returns') });
  const reviews = makeReviews({ r, db, tx, iso, HttpError, bad, notFound, str, int, notify, notifyAdmins, audit, orderFor, normPhone, may: (seller, perm) => PERMS[perm].includes(seller.member_role) });
  r('GET', '/account/orders', { auth: true }, async ({ user }) => ({
    body: await each(await db.all('SELECT * FROM orders WHERE buyer_user_id=? ORDER BY id DESC', [user.id]), orderDetail)
  }));

  // --- payments (mock hosted page + signed webhook)
  // addressed by the provider's random reference, never by a running number: a payment leads to the buyer's order
  r('GET', '/payments/:ref', async ({ params }) => {
    const p = await db.get('SELECT p.status, p.amount_qepik, o.number FROM payments p JOIN orders o ON o.id=p.order_id WHERE p.provider_ref=?', [params.ref]);
    if (!p) notFound();
    return { body: p };
  });
  async function handleWebhook(raw, signature) {
    if (!(await payment.verifyWebhook(raw, signature))) throw new HttpError(401, 'bad_signature');
    const evt = JSON.parse(raw);
    const ref = await db.get('SELECT id, order_id FROM payments WHERE provider_ref=?', [evt.providerRef]);
    if (!ref) notFound();
    return tx(async () => {
      if (await db.get('SELECT 1 FROM webhook_events WHERE id=?', [evt.eventId])) return { duplicate: true }; // idempotent
      const p = await db.get('SELECT * FROM payments WHERE id=?', [ref.id]);
      const subs = await db.all('SELECT id, status, items_qepik, delivery_fee_qepik FROM seller_orders WHERE order_id=?', [p.order_id]);
      const paid = evt.status === 'succeeded' && evt.amount === p.amount_qepik && ['pending', 'failed'].includes(p.status);
      // money that arrives for parts already cancelled (buyer changed their mind, payment time ran out) goes straight back
      const back = paid ? subs.filter((s) => s.status !== 'pending_payment') : [];
      const backQ = back.reduce((a, s) => a + s.items_qepik + s.delivery_fee_qepik, 0);
      if (backQ) await payment.refund(p.provider_ref, backQ);
      await db.run('INSERT INTO webhook_events (id, provider, received_at) VALUES (?,?,?)', [evt.eventId, payment.name, iso()]);
      if (p.status !== 'pending' && !paid) return { ok: true };
      if (paid) {
        await db.run('UPDATE payments SET status=?, refunded_qepik=?, updated_at=? WHERE id=?', [!backQ ? 'succeeded' : backQ >= p.amount_qepik ? 'refunded' : 'partially_refunded', backQ, iso(), p.id]);
        await ledger('payment', [{ account: 'platform_cash', amount: p.amount_qepik }, { account: 'buyer_clearing', amount: -p.amount_qepik }]);
        if (backQ) { await ledger('refund', [{ account: 'buyer_clearing', amount: backQ }, { account: 'platform_cash', amount: -backQ }]); await audit(null, 'payment.late_refund', 'payment', p.id, { amount: backQ }); }
        const number = (await db.get('SELECT number FROM orders WHERE id=?', [p.order_id])).number;
        for (const s of subs) {
          if (s.status !== 'pending_payment') continue;
          assertTransition(s.status, 'paid', 'system');
          await db.run("UPDATE seller_orders SET status='paid', updated_at=? WHERE id=?", [iso(), s.id]);
          await db.run('INSERT INTO seller_order_events (seller_order_id, from_status, to_status, actor, created_at) VALUES (?,?,?,?,?)', [s.id, s.status, 'paid', 'system', iso()]);
          const so = await db.get('SELECT seller_id, delivery_method FROM seller_orders WHERE id=?', [s.id]);
          await notify({ sellerId: so.seller_id, text: `Yeni ödənilmiş sifariş ${number}` });
          await newOrderLetter(so.seller_id, number, await db.all('SELECT title, qty FROM order_items WHERE seller_order_id=? ORDER BY id', [s.id]), so.delivery_method, s.items_qepik + s.delivery_fee_qepik);
        }
        const b = backQ < p.amount_qepik && await db.get('SELECT u.email FROM orders o JOIN users u ON u.id=o.buyer_user_id WHERE o.id=?', [p.order_id]);
        if (b) await orderPlacedLetter(b.email, number, p.amount_qepik - backQ);
      } else {
        await db.run("UPDATE payments SET status='failed', updated_at=? WHERE id=?", [iso(), p.id]);
        for (const s of subs) {
          if (s.status !== 'pending_payment') continue;
          await db.run("UPDATE seller_orders SET status='cancelled', updated_at=? WHERE id=?", [iso(), s.id]);
          await db.run('INSERT INTO seller_order_events (seller_order_id, from_status, to_status, actor, note, created_at) VALUES (?,?,?,?,?,?)', [s.id, s.status, 'cancelled', 'system', 'payment_failed', iso()]);
        }
        const gone = subs.filter((x) => x.status === 'pending_payment').map((x) => x.id); if (gone.length) await restock(gone);
      }
      await refreshOrderStatus(p.order_id);
      return { ok: true };
    }, 'order:' + ref.order_id);
  }
  r('POST', '/payments/webhook/mock', async ({ raw, headers }) => ({ body: await handleWebhook(raw, headers['x-signature']) }));
  // Only for the mock provider: simulates the buyer paying on the provider's hosted page.
  r('POST', '/payments/:ref/mock-pay', async ({ params, body }) => {
    if (payment.name !== 'mock') notFound();
    const p = await db.get('SELECT * FROM payments WHERE provider_ref=?', [params.ref]);
    if (!p) notFound();
    if (p.status !== 'pending') throw new HttpError(409, 'payment_closed');
    const raw = JSON.stringify({ eventId: 'evt_' + randomToken(8), providerRef: p.provider_ref, status: body.outcome === 'fail' ? 'failed' : 'succeeded', amount: p.amount_qepik });
    await handleWebhook(raw, await payment.sign(raw));
    const o = await db.get('SELECT number, buyer_phone FROM orders WHERE id=?', [p.order_id]);
    return { body: { ok: true, number: o.number, phone: o.buyer_phone } };
  });

  // --- seller onboarding & cabinet
  r('POST', '/seller/apply', { auth: true }, async ({ body, user, token }) => {
    if (await membership(user.id)) bad('already_seller');
    if (user.role === 'admin') forbidden();
    const f = await storeFields(body);
    const id = await tx(async () => {
      const id = await createStore(user.id, f);
      // the account moves to the seller cabinet: from now on it signs in there, not as a buyer
      if (user.role === 'buyer') await db.run("UPDATE users SET role='seller' WHERE id=?", [user.id]);
      await db.run("UPDATE sessions SET portal='seller' WHERE token=?", [token]);
      return id;
    });
    return { status: 201, body: { id, status: 'pending', portal: 'seller' } };
  });
  // a rejected store corrects its details and applies again (its e-mail is taken, so it could not register anew)
  r('PUT', '/seller/apply', { seller: 'staff:write' }, async ({ seller, body, user }) => {
    if (seller.status !== 'rejected') throw new HttpError(409, 'not_rejected');
    const f = await storeFields(body);
    await db.run("UPDATE sellers SET store_name=?, legal_type=?, voen=?, iban=?, legal_address=?, contact_phone=?, status='pending', reject_reason=NULL WHERE id=?",
      [f.store, f.legal, f.voen, f.iban, f.addr, f.phone, seller.id]);
    await audit(user.id, 'seller.reapply', 'seller', seller.id);
    await notifyAdmins(`Yeni mağaza müraciəti: ${f.store}`);
    return { body: { ok: true, status: 'pending' } };
  });
  // VÖEN and IBAN only for the roles that see money
  const storeFor = async (seller) => { const s = await db.get('SELECT * FROM sellers WHERE id=?', [seller.id]); if (!PERMS['finance:read'].includes(seller.member_role)) { delete s.iban; delete s.voen; } return s; };
  r('GET', '/seller/dashboard', { seller: 'orders:read' }, async ({ seller }) => {
    await sweepCompleted();
    const byStatus = Object.fromEntries((await db.all('SELECT status, COUNT(*) AS n FROM seller_orders WHERE seller_id=? GROUP BY status', [seller.id])).map((x) => [x.status, x.n]));
    const since = iso(addDays(now(), -30));
    const rev = await db.get(`SELECT COALESCE(SUM(items_qepik),0) AS revenue, COUNT(*) AS orders FROM seller_orders WHERE seller_id=? AND created_at>=? AND status NOT IN ('cancelled','rejected','pending_payment')`, [seller.id, since]);
    const top = await db.all(`SELECT MAX(oi.title) AS title, SUM(oi.qty) AS qty, SUM(oi.qty*oi.unit_price_qepik) AS revenue FROM order_items oi JOIN seller_orders so ON so.id=oi.seller_order_id
      WHERE so.seller_id=? AND so.status NOT IN ('cancelled','rejected','pending_payment') GROUP BY oi.product_id ORDER BY revenue DESC LIMIT 5`, [seller.id]);
    const views = (await db.get('SELECT COALESCE(SUM(views),0) AS v FROM products WHERE seller_id=?', [seller.id])).v;
    const lowStock = await db.all("SELECT id, title, stock FROM products WHERE seller_id=? AND status IN ('approved','pending') AND stock<=5 ORDER BY stock LIMIT 10", [seller.id]);
    const products = Object.fromEntries((await db.all('SELECT status, COUNT(*) AS n FROM products WHERE seller_id=? GROUP BY status', [seller.id])).map((x) => [x.status, x.n]));
    const s = await storeFor(seller);
    return { body: { seller: s, byStatus, revenue_30d: rev.revenue, orders_30d: rev.orders, aov: rev.orders ? Math.round(rev.revenue / rev.orders) : 0, views, conversion: views ? rev.orders / views : 0,
      top, lowStock, products, balance: PERMS['finance:read'].includes(seller.member_role) ? await sellerBalance(seller.id) : null } };
  });
  r('GET', '/seller/products', { seller: 'orders:read' }, async ({ seller, query }) => {
    const rows = await db.all(`${PRODUCT_SELECT} WHERE p.seller_id=? ${query.status ? 'AND p.status=?' : "AND p.status<>'archived'"} ORDER BY p.updated_at DESC`, query.status ? [seller.id, query.status] : [seller.id]);
    return { body: await attachAttrs(rows) };
  });
  r('GET', '/seller/products/:id', { seller: 'orders:read' }, async ({ seller, params }) => {
    const p = await db.get(`${PRODUCT_SELECT} WHERE p.id=? AND p.seller_id=?`, [Number(params.id), seller.id]); // tenant isolation
    if (!p) notFound();
    return { body: { ...(await attachAttrs([p]))[0], attributes: await attributeDefs(p.category_id) } };
  });
  const categoryOf = async (body) => { const c = await db.get('SELECT * FROM categories WHERE id=?', [int(body, 'category_id', { min: 1 })]); if (!c) bad('invalid', 'category_id'); return c; };
  function readProductBody(body, get = (f) => f()) {
    const price = get(() => money(body, 'price')); const compare = get(() => money(body, 'compare_at', { optional: true }));
    get(() => { if (compare != null && price != null && compare <= price) bad('invalid', 'compare_at'); });
    const image = body.image ? String(body.image) : null;
    get(() => { if (image && (!/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(image) || image.length > 400000)) bad('invalid', 'image'); });
    return { brand: get(() => str(body, 'brand', { max: 60 })), title: get(() => str(body, 'title', { min: 3, max: 160 })), description: get(() => str(body, 'description', { optional: true, max: 4000 })),
      sku: get(() => str(body, 'sku', { max: 60 })), part_number: get(() => str(body, 'part_number', { optional: true, max: 60 })),
      ean: get(() => { const ean = str(body, 'ean', { optional: true, max: 14 }); if (ean && !/^\d{8,14}$/.test(ean)) bad('invalid', 'ean'); return ean; }),
      price_qepik: price, compare_at_qepik: compare, stock: get(() => int(body, 'stock', { max: 1000000 })), warranty_months: get(() => int(body, 'warranty_months', { max: 120 })),
      country: get(() => str(body, 'country', { max: 60 })), image };
  }
  async function brandId(name) { // "iek" and "IEK" are one brand in the filters
    const find = async () => (await db.get('SELECT id FROM brands WHERE name=?', [name])) || (await db.get('SELECT id FROM brands WHERE lower(name)=lower(?) ORDER BY id LIMIT 1', [name]));
    let b = await find(); if (!b) { await db.run('INSERT INTO brands (name) VALUES (?) ON CONFLICT(name) DO NOTHING', [name]); b = await find(); } return b.id;
  }
  async function addProduct(seller, user, categoryId, d, attrs, brand) {
    const t = iso(); const status = seller.trusted ? 'approved' : 'pending';
    const id = Number((await db.run(`INSERT INTO products (seller_id, category_id, brand_id, title, description, sku, part_number, ean, price_qepik, compare_at_qepik, stock, warranty_months, country, image, status, created_at, updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, [seller.id, categoryId, brand ?? (await brandId(d.brand)), d.title, d.description, d.sku, d.part_number || null, d.ean || null, d.price_qepik, d.compare_at_qepik, d.stock, d.warranty_months, d.country, d.image, status, t, t])).lastInsertRowid);
    await writeAttributes(id, attrs, true);
    await audit(user.id, 'product.create', 'product', id, { price: d.price_qepik, stock: d.stock });
    return { id, status };
  }
  r('POST', '/seller/products', { seller: 'products:write' }, async ({ seller, body, user }) => {
    if (seller.status !== 'approved') throw new HttpError(403, 'seller_not_approved');
    const { id } = await tx(async () => {
      const category = await categoryOf(body); const d = readProductBody(body);
      if (await db.get('SELECT 1 FROM products WHERE seller_id=? AND sku=?', [seller.id, d.sku])) bad('sku_taken', 'sku');
      return addProduct(seller, user, category.id, d, readAttributes(await attributeDefs(category.id), body.attributes || {}));
    });
    return { status: 201, body: { id } };
  });
  // Many products of one category from a table (public/bulk.js), up to 200 rows a call. dry: only say what would happen.
  // A new SKU makes a product. A SKU the store has gets a new price and stock, as in the products list; its texts stay, so it
  // does not go back to moderation. A row with an error is left out and named, the others are saved, and sending the same
  // table again changes nothing.
  r('POST', '/seller/products/import', { seller: 'products:write' }, async ({ seller, body, user }) => {
    if (seller.status !== 'approved') throw new HttpError(403, 'seller_not_approved');
    const category = await categoryOf(body); const defs = await attributeDefs(category.id); const dry = body.dry !== false;
    if (!Array.isArray(body.rows) || !body.rows.length || body.rows.length > 200) bad('invalid', 'rows');
    const work = async () => {
      const have = new Map((await db.all('SELECT id, sku, status, price_qepik, compare_at_qepik, stock FROM products WHERE seller_id=?', [seller.id])).map((p) => [p.sku, p])); const seen = new Set(), brands = new Map(); const out = []; // few questions to the database per row: it may be far from here
      for (const raw of body.rows) {
        const row = raw && typeof raw === 'object' ? { ...raw, image: null } : {}; const errors = [];
        const get = (f) => { try { return f(); } catch (e) { if (!(e instanceof HttpError)) throw e; errors.push({ field: e.field, error: e.code }); return null; } };
        const sku = String(row.sku ?? '').trim(); const p = have.get(sku);
        if (sku && seen.has(sku)) { out.push({ action: 'error', errors: [{ field: 'sku', error: 'sku_repeated' }] }); continue; } seen.add(sku);
        if (p) {
          const price = get(() => money(row, 'price', { optional: true })) ?? p.price_qepik, stock = get(() => int(row, 'stock', { optional: true, max: 1000000 })) ?? p.stock; let was = get(() => money(row, 'compare_at', { optional: true }));
          if (p.status === 'archived') errors.push({ field: 'sku', error: 'sku_archived' }); else if (was != null && was <= price) errors.push({ field: 'compare_at', error: 'invalid' });
          if (errors.length) { out.push({ action: 'error', errors }); continue; }
          was ??= p.compare_at_qepik != null && p.compare_at_qepik > price ? p.compare_at_qepik : null; // a price at or above the old one ends the discount
          if (price === p.price_qepik && stock === p.stock && was === (p.compare_at_qepik ?? null)) { out.push({ action: 'same' }); continue; }
          if (!dry) {
            await db.run('UPDATE products SET price_qepik=?, compare_at_qepik=?, stock=?, updated_at=? WHERE id=?', [price, was, stock, iso(), p.id]);
            await audit(user.id, 'product.quick_edit', 'product', p.id, { price: price !== p.price_qepik ? [p.price_qepik, price] : undefined, stock: stock !== p.stock ? [p.stock, stock] : undefined });
          }
          out.push({ action: 'update', done: !dry }); continue;
        }
        const d = readProductBody(row, get), attrs = readAttributes(defs, row.attributes && typeof row.attributes === 'object' ? row.attributes : {}, get);
        if (errors.length) { out.push({ action: 'error', errors }); continue; }
        if (dry) { out.push({ action: 'create' }); continue; }
        if (!brands.has(d.brand)) brands.set(d.brand, await brandId(d.brand));
        out.push({ action: 'create', done: true, ...(await addProduct(seller, user, category.id, d, attrs, brands.get(d.brand))) });
      }
      if (!dry && out.some((x) => x.status === 'pending')) { // one notice for a whole table, however many calls it takes
        const text = `Yoxlama gözləyən yeni məhsullar: ${seller.store_name}`;
        if (!(await db.get('SELECT 1 FROM notifications WHERE text=? AND read=0 AND user_id IS NOT NULL LIMIT 1', [text]))) await notifyAdmins(text);
      }
      return out;
    };
    return { body: { rows: dry ? await work() : await tx(work, 'products:' + seller.id) } };
  });
  r('PUT', '/seller/products/:id', { seller: 'products:write' }, async ({ seller, body, user, params }) => {
    const p = await db.get('SELECT * FROM products WHERE id=? AND seller_id=?', [Number(params.id), seller.id]);
    if (!p) notFound();
    await tx(async () => {
      const category = await categoryOf(body); const d = readProductBody(body); const brand = await brandId(d.brand); const attrs = readAttributes(await attributeDefs(category.id), body.attributes || {});
      if (await db.get('SELECT 1 FROM products WHERE seller_id=? AND sku=? AND id<>?', [seller.id, d.sku, p.id])) bad('sku_taken', 'sku');
      const status = p.status === 'archived' ? 'archived' : seller.trusted ? 'approved' : 'pending'; // content edits go back to moderation
      await db.run(`UPDATE products SET category_id=?, brand_id=?, title=?, description=?, sku=?, part_number=?, ean=?, price_qepik=?, compare_at_qepik=?, stock=?, warranty_months=?, country=?, image=COALESCE(?,image), status=?, reject_reason=NULL, updated_at=? WHERE id=?`,
        [category.id, brand, d.title, d.description, d.sku, d.part_number || null, d.ean || null, d.price_qepik, d.compare_at_qepik, d.stock, d.warranty_months, d.country, d.image, status, iso(), p.id]);
      await writeAttributes(p.id, attrs);
      await audit(user.id, 'product.update', 'product', p.id, { price: [p.price_qepik, d.price_qepik], stock: [p.stock, d.stock] });
    });
    return { body: { ok: true } };
  });
  // inline price/stock edits do not need re-moderation
  r('PATCH', '/seller/products/:id', { seller: 'products:write' }, async ({ seller, body, user, params }) => {
    const p = await db.get('SELECT * FROM products WHERE id=? AND seller_id=?', [Number(params.id), seller.id]);
    if (!p) notFound();
    const price = money(body, 'price', { optional: true }); const stock = int(body, 'stock', { optional: true, max: 1000000 });
    const status = body.status === 'archived' ? 'archived' : body.status === 'restore' ? 'pending' : null;
    // a new price at or above the old "was" price ends the discount
    if (price != null && p.compare_at_qepik != null && price >= p.compare_at_qepik) await db.run('UPDATE products SET compare_at_qepik=NULL WHERE id=?', [p.id]);
    await db.run('UPDATE products SET price_qepik=COALESCE(?,price_qepik), stock=COALESCE(?,stock), status=COALESCE(?,status), updated_at=? WHERE id=?', [price, stock, status, iso(), p.id]);
    await audit(user.id, 'product.quick_edit', 'product', p.id, { price: price != null ? [p.price_qepik, price] : undefined, stock: stock != null ? [p.stock, stock] : undefined, status: status || undefined });
    return { body: { ok: true } };
  });
  r('POST', '/seller/products/:id/duplicate', { seller: 'products:write' }, async ({ seller, user, params }) => {
    const p = await db.get('SELECT * FROM products WHERE id=? AND seller_id=?', [Number(params.id), seller.id]);
    if (!p) notFound();
    const id = await tx(async () => {
      const t = iso();
      const id = Number((await db.run(`INSERT INTO products (seller_id, category_id, brand_id, title, description, sku, part_number, ean, price_qepik, compare_at_qepik, stock, warranty_months, country, image, status, created_at, updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,'draft',?,?)`, [seller.id, p.category_id, p.brand_id, p.title + ' (surət)', p.description, p.sku + '-copy-' + randomToken(2), p.part_number, null, p.price_qepik, p.compare_at_qepik, 0, p.warranty_months, p.country, p.image, t, t])).lastInsertRowid);
      await db.run('INSERT INTO product_attribute_values (product_id, attribute_id, num_value, text_value, bool_value) SELECT CAST(? AS INTEGER), attribute_id, num_value, text_value, bool_value FROM product_attribute_values WHERE product_id=?', [id, p.id]);
      await audit(user.id, 'product.duplicate', 'product', id, { from: p.id });
      return id;
    });
    return { status: 201, body: { id } };
  });
  r('GET', '/seller/orders', { seller: 'orders:read' }, async ({ seller, query }) => {
    const rows = await db.all(`SELECT so.*, o.number, o.buyer_name, o.buyer_phone, o.city, o.address, o.payment_method FROM seller_orders so JOIN orders o ON o.id=so.order_id
      WHERE so.seller_id=? AND so.status<>'pending_payment' ${query.status ? 'AND so.status=?' : ''} ORDER BY so.id DESC`, query.status ? [seller.id, query.status] : [seller.id]);
    for (const so of rows) {
      so.items = await db.all('SELECT title, sku, unit_price_qepik, qty, commission_qepik FROM order_items WHERE seller_order_id=?', [so.id]);
      so.next = ['accepted', 'rejected', 'packed', 'shipped', 'delivered'].filter((to) => PERMS['orders:write'].includes(seller.member_role) && canTransition(so.status, to, 'seller'));
    }
    return { body: rows };
  });
  r('POST', '/seller/orders/:id/status', { seller: 'orders:write' }, async ({ seller, body, user, params }) => {
    const so = await db.get('SELECT id FROM seller_orders WHERE id=? AND seller_id=?', [Number(params.id), seller.id]);
    if (!so) notFound();
    await changeSellerOrderStatus(so.id, String(body.to), 'seller', { userId: user.id, reason: body.reason ? String(body.reason).slice(0, 300) : null, tracking: body.tracking ? String(body.tracking).slice(0, 60) : null });
    return { body: { ok: true } };
  });
  r('GET', '/seller/finance', { seller: 'finance:read' }, async ({ seller }) => {
    await sweepCompleted(); const t = await terms.all(), pilot = await terms.pilot(seller.id);
    const entries = (await db.all(`SELECT le.kind, le.amount_qepik, le.available_at, le.created_at, o.number FROM ledger_entries le
      LEFT JOIN seller_orders so ON so.id=le.seller_order_id LEFT JOIN orders o ON o.id=so.order_id
      WHERE le.account='seller_payable' AND le.seller_id=? ORDER BY le.id DESC LIMIT 200`, [seller.id])).map((e) => ({ ...e, amount_qepik: -e.amount_qepik }));
    const commission = (await db.get(`SELECT COALESCE(SUM(commission_qepik),0) AS v FROM seller_orders WHERE seller_id=? AND status IN ('delivered','completed')`, [seller.id])).v - (await db.get("SELECT COALESCE(SUM(x.commission_qepik),0) AS v FROM order_returns x JOIN seller_orders so ON so.id=x.seller_order_id WHERE so.seller_id=? AND x.status='refunded'", [seller.id])).v;
    return { body: { balance: await sellerBalance(seller.id), entries, commission_total: commission, hold_days: await settingInt('hold_days', 14),
      payouts: await db.all('SELECT * FROM payouts WHERE seller_id=? ORDER BY id DESC', [seller.id]), commission_bps: await resolveCommissionBps(db, seller.id, null, { pilot, discount: t.pilot_discount_bps }), pilot, min_commission_qepik: t.min_commission_qepik, min_payout_qepik: t.min_payout_qepik, payout_day: payoutDay(now()) } };
  });
  r('GET', '/seller/store', { seller: 'orders:read' }, async ({ seller }) => ({ body: await storeFor(seller) }));
  r('PUT', '/seller/store', { seller: 'store:write' }, async ({ seller, body, user }) => {
    const fee = money(body, 'delivery_fee', { optional: true, zero: true }) ?? 0; const free = money(body, 'free_delivery_from', { optional: true, zero: true }) ?? 0;
    await db.run('UPDATE sellers SET description=?, return_policy=?, pickup_address=?, delivery_fee_qepik=?, free_delivery_from_qepik=? WHERE id=?',
      [str(body, 'description', { optional: true, max: 2000 }), str(body, 'return_policy', { optional: true, max: 2000 }), str(body, 'pickup_address', { optional: true, max: 200 }), fee, free, seller.id]);
    await audit(user.id, 'seller.update_store', 'seller', seller.id, { fee, free });
    return { body: { ok: true } };
  });
  // Papers for the store check. Files go to private storage; only the store's owner and manager and the admin can open them.
  const DOC_KINDS = ['voen', 'registry', 'bank', 'other'], DOC_MAX = 3 * 1024 * 1024;
  const MAGIC = { 'application/pdf': '%PDF-', 'image/jpeg': '\xff\xd8\xff', 'image/png': '\x89PNG' };
  const docList = (sellerId) => db.all('SELECT id, kind, name, type, size, created_at FROM seller_documents WHERE seller_id=? ORDER BY id', [sellerId]);
  if (files) {
    r('GET', '/seller/documents', { seller: 'docs' }, async ({ seller }) => ({ body: await docList(seller.id) }));
    r('POST', '/seller/documents', { seller: 'docs' }, async ({ seller, body, user }) => {
      const kind = oneOf(body, 'kind', DOC_KINDS);
      const name = str(body, 'name', { max: 300 }).replace(/[\u0000-\u001f\u007f"\\/]/g, ' ').trim().slice(-120) || 'sənəd';
      const m = /^data:(application\/pdf|image\/jpeg|image\/png);base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(body.file || '')); if (!m) bad('bad_file', 'file');
      if (m[2].length > DOC_MAX * 1.34) bad('file_too_large', 'file');
      let bin; try { bin = atob(m[2]); } catch { bad('bad_file', 'file'); }
      if (bin.length > DOC_MAX) bad('file_too_large', 'file');
      if (!bin.startsWith(MAGIC[m[1]])) bad('bad_file', 'file'); // the content must be what the name says
      const key = `${seller.id}/${randomToken(16)}`; const full = () => { throw new HttpError(409, 'too_many_documents'); };
      if ((await docList(seller.id)).length >= 8) full();
      await files.put(key, Uint8Array.from(bin, (c) => c.charCodeAt(0)), m[1]);
      let id;
      try {
        id = await tx(async () => {
          if ((await docList(seller.id)).length >= 8) full();
          const id = Number((await db.run('INSERT INTO seller_documents (seller_id, kind, name, type, size, file_key, uploaded_by, created_at) VALUES (?,?,?,?,?,?,?,?)', [seller.id, kind, name, m[1], bin.length, key, user.id, iso()])).lastInsertRowid);
          await audit(user.id, 'seller.document_add', 'seller', seller.id, { document: id, kind });
          if (seller.status !== 'approved') await notifyAdmins(`Mağaza sənəd yüklədi: ${seller.store_name}`);
          return id;
        }, 'seller:' + seller.id);
      } catch (e) { await files.del(key).catch(() => {}); throw e; }
      return { status: 201, body: { id } };
    });
    // after approval the papers stay as the record of what was checked
    r('POST', '/seller/documents/:id/remove', { seller: 'docs' }, async ({ seller, params, user }) => {
      const d = await db.get('SELECT id, file_key FROM seller_documents WHERE id=? AND seller_id=?', [Number(params.id) || 0, seller.id]); if (!d) notFound();
      if (['approved', 'suspended'].includes(seller.status)) throw new HttpError(409, 'documents_locked');
      await files.del(d.file_key);
      await db.run('DELETE FROM seller_documents WHERE id=?', [d.id]);
      await audit(user.id, 'seller.document_remove', 'seller', seller.id, { document: d.id });
      return { body: { ok: true } };
    });
    r('GET', '/documents/:id', { auth: true }, async ({ params, user }) => {
      const d = await db.get('SELECT * FROM seller_documents WHERE id=?', [Number(params.id) || 0]); if (!d) notFound();
      const admin = user.role === 'admin' && user.portal === 'admin'; const m = !admin && user.portal === 'seller' ? await membership(user.id) : null;
      if (!admin && !(m && m.id === d.seller_id && PERMS.docs.includes(m.member_role))) notFound();
      const bytes = await files.get(d.file_key); if (!bytes) notFound();
      if (admin) await audit(user.id, 'seller.document_open', 'seller', d.seller_id, { document: d.id });
      return { file: { type: d.type, bytes, open: false, name: d.name } };
    });
  }
  r('GET', '/seller/staff', { seller: 'orders:read' }, async ({ seller }) => ({ body: await db.all('SELECT u.id, u.name, u.email, m.role FROM seller_members m JOIN users u ON u.id=m.user_id WHERE m.seller_id=?', [seller.id]) }));
  // the owner creates a separate account for each team member; it gets a one-time password that must be changed at first sign-in
  r('POST', '/seller/staff', { seller: 'staff:write' }, async ({ seller, body, user }) => {
    const role = oneOf(body, 'role', ['manager', 'warehouse', 'accountant']);
    const name = str(body, 'name', { min: 2, max: 80 });
    const email = str(body, 'email', { max: 120 }).toLowerCase(); if (!EMAIL.test(email)) bad('invalid', 'email');
    if (await db.get('SELECT 1 FROM users WHERE email=?', [email])) bad('email_taken', 'email');
    const temp = randomPassword(12); const hash = await hashPassword(temp);
    const uid = await tx(async () => {
      const uid = Number((await db.run('INSERT INTO users (email, phone, name, password_hash, role, must_change_pw, created_at) VALUES (?,?,?,?,?,1,?)', [email, null, name, hash, 'seller', iso()])).lastInsertRowid);
      await db.run('INSERT INTO seller_members (seller_id, user_id, role) VALUES (?,?,?)', [seller.id, uid, role]);
      await audit(user.id, 'seller.staff_add', 'seller', seller.id, { user: uid, role });
      return uid;
    });
    return { status: 201, body: { ok: true, id: uid, email, temp_password: temp } };
  });
  r('POST', '/seller/staff/:id/reset', { seller: 'staff:write' }, async ({ seller, params, user }) => {
    const m = await db.get('SELECT m.role FROM seller_members m WHERE m.seller_id=? AND m.user_id=?', [seller.id, Number(params.id)]);
    if (!m || m.role === 'owner') notFound();
    const temp = randomPassword(12);
    await db.run('UPDATE users SET password_hash=?, must_change_pw=1 WHERE id=?', [await hashPassword(temp), Number(params.id)]);
    await db.run('DELETE FROM sessions WHERE user_id=?', [Number(params.id)]);
    await audit(user.id, 'seller.staff_reset', 'seller', seller.id, { user: Number(params.id) });
    return { body: { ok: true, temp_password: temp } };
  });
  r('POST', '/seller/staff/:id/remove', { seller: 'staff:write' }, async ({ seller, params, user }) => {
    const m = await db.get('SELECT m.role FROM seller_members m WHERE m.seller_id=? AND m.user_id=?', [seller.id, Number(params.id)]);
    if (!m || m.role === 'owner') notFound();
    await tx(async () => {
      await db.run('DELETE FROM seller_members WHERE seller_id=? AND user_id=?', [seller.id, Number(params.id)]);
      await db.run('DELETE FROM sessions WHERE user_id=?', [Number(params.id)]);
      await audit(user.id, 'seller.staff_remove', 'seller', seller.id, { user: Number(params.id) });
    });
    return { body: { ok: true } };
  });

  // --- admin
  r('GET', '/admin/reports', { admin: true }, async () => {
    await sweepCompleted();
    const ok = "so.status NOT IN ('cancelled','rejected','pending_payment')";
    const gmv = await db.get(`SELECT COALESCE(SUM(items_qepik+delivery_fee_qepik),0) AS v, COUNT(*) AS n FROM seller_orders so WHERE ${ok}`);
    const commission = -(await db.get("SELECT COALESCE(SUM(amount_qepik),0) AS v FROM ledger_entries WHERE account='commission_revenue'")).v;
    const expected = (await db.get(`SELECT COALESCE(SUM(commission_qepik),0) AS v FROM seller_orders so WHERE ${ok}`)).v - (await db.get("SELECT COALESCE(SUM(commission_qepik),0) AS v FROM order_returns WHERE status='refunded'")).v;
    const sellers = Object.fromEntries((await db.all('SELECT status, COUNT(*) AS n FROM sellers GROUP BY status')).map((x) => [x.status, x.n]));
    const topCats = await db.all(`SELECT c.name, SUM(oi.qty*oi.unit_price_qepik) AS revenue FROM order_items oi JOIN seller_orders so ON so.id=oi.seller_order_id
      JOIN products p ON p.id=oi.product_id JOIN categories c ON c.id=p.category_id WHERE ${ok} GROUP BY c.id ORDER BY revenue DESC LIMIT 6`);
    const bySeller = await db.all(`SELECT s.store_name, COALESCE(SUM(so.items_qepik+so.delivery_fee_qepik),0) AS gmv, COUNT(so.id) AS orders FROM sellers s LEFT JOIN seller_orders so ON so.seller_id=s.id AND ${ok} WHERE s.status='approved' GROUP BY s.id ORDER BY gmv DESC`);
    const pending = { sellers: sellers.pending || 0, products: (await db.get("SELECT COUNT(*) AS n FROM products WHERE status='pending'")).n };
    return { body: { gmv: gmv.v, orders: gmv.n, commission_earned: commission, commission_expected: expected, sellers, topCats, bySeller, pending } };
  });
  r('GET', '/admin/sellers', { admin: true }, async ({ query }) => ({
    body: await each(await db.all(`SELECT s.*, u.email AS owner_email, u.name AS owner_name, (SELECT pct_bps FROM commission_rules WHERE scope='seller' AND ref_id=s.id) AS commission_bps,
      (SELECT COUNT(*) FROM products p WHERE p.seller_id=s.id AND p.status='approved') AS products
      FROM sellers s LEFT JOIN seller_members m ON m.seller_id=s.id AND m.role='owner' LEFT JOIN users u ON u.id=m.user_id ${query.status ? 'WHERE s.status=?' : ''} ORDER BY s.id DESC`, query.status ? [query.status] : []), async (s) => ({ ...s, pilot: await terms.pilot(s.id), ...(files ? { documents: await docList(s.id) } : {}) }))
  }));
  if (mail) r('GET', '/admin/emails', { admin: true }, async () => ({ body: { preview: !!mail.preview, sending: !!mail.send,
    list: await db.all(`SELECT id, to_addr, kind, subject, status, created_at, sent_at${mail.preview ? ', body' : ''} FROM emails ORDER BY id DESC LIMIT 100`) } }));
  r('POST', '/admin/sellers/:id/decision', { admin: true }, async ({ params, body, user }) => {
    const s = await db.get('SELECT * FROM sellers WHERE id=?', [Number(params.id)]); if (!s) notFound();
    const decision = oneOf(body, 'decision', ['approve', 'reject', 'suspend']);
    const to = { approve: 'approved', reject: 'rejected', suspend: 'suspended' }[decision];
    const reason = decision === 'approve' ? null : str(body, 'reason', { min: 3, max: 300 });
    // the site promises buyers that a store is checked by its papers
    if (files && to === 'approved' && s.status !== 'suspended' && !await db.get("SELECT 1 AS x FROM seller_documents WHERE seller_id=? AND kind='voen'", [s.id])) throw new HttpError(409, 'documents_missing');
    const place = await tx(async () => {
      await db.run('UPDATE sellers SET status=?, reject_reason=? WHERE id=?', [to, reason, s.id]);
      const no = to === 'approved' && s.status !== 'suspended' ? await terms.givePlace(s.id) : null;
      await audit(user.id, 'seller.' + decision, 'seller', s.id, { reason, ...(no ? { pilot_no: no } : {}) });
      return no;
    }, 'pilot');
    const free = place ? await terms.get('pilot_days') : 0;
    if (place) await notify({ sellerId: s.id, text: `İlk mağazalardan birisiniz: ${free} gün komissiya 0%` });
    await notify({ sellerId: s.id, text: decision === 'approve' ? 'Mağazanız təsdiqləndi. İndi məhsul əlavə edə bilərsiniz.' : `Mağaza statusu: ${to}. Səbəb: ${reason}` });
    await letter(await ownerEmail(s.id), 'store_' + decision, decision === 'approve' ? 'Mağazanız təsdiqləndi' : decision === 'reject' ? 'Mağaza müraciəti rədd edildi' : 'Mağazanız dayandırıldı',
      ['Salam!', '', decision === 'approve' ? `“${s.store_name}” mağazası təsdiqləndi. İndi məhsul əlavə edə bilərsiniz.${place ? ` İlk mağazalardan birisiniz: ${free} gün komissiya 0%.` : ''}` : `“${s.store_name}”: ${decision === 'reject' ? 'müraciət rədd edildi' : 'mağaza dayandırıldı'}.`, ...(reason ? [`Səbəb: ${reason}`] : []), '', 'Satıcı kabineti:'], '/seller');
    return { body: { ok: true } };
  });
  r('PUT', '/admin/sellers/:id', { admin: true }, async ({ params, body, user }) => {
    const s = await db.get('SELECT * FROM sellers WHERE id=?', [Number(params.id)]); if (!s) notFound();
    if (body.trusted !== undefined) await db.run('UPDATE sellers SET trusted=? WHERE id=?', [body.trusted ? 1 : 0, s.id]);
    if (body.commission_bps !== undefined) {
      if (body.commission_bps === null || body.commission_bps === '') await db.run("DELETE FROM commission_rules WHERE scope='seller' AND ref_id=?", [s.id]);
      else { const bps = int(body, 'commission_bps', { max: 5000 }); await db.run("INSERT INTO commission_rules (scope, ref_id, pct_bps) VALUES ('seller',?,?) ON CONFLICT(scope, ref_id) DO UPDATE SET pct_bps=excluded.pct_bps", [s.id, bps]); }
    }
    await audit(user.id, 'seller.settings', 'seller', s.id, body);
    return { body: { ok: true } };
  });
  r('GET', '/admin/moderation', { admin: true }, async () => ({
    body: await each(await attachAttrs(await db.all(`${PRODUCT_SELECT} WHERE p.status='pending' ORDER BY p.updated_at`)), async (p) => ({ ...p, specs: (await attributeDefs(p.category_id)).map((d) => ({ label: d.label, unit: d.unit, value: p.attrs[d.key] })) }))
  }));
  r('POST', '/admin/products/:id/decision', { admin: true }, async ({ params, body, user }) => {
    const p = await db.get('SELECT * FROM products WHERE id=?', [Number(params.id)]); if (!p) notFound();
    const decision = oneOf(body, 'decision', ['approve', 'reject']);
    const reason = decision === 'reject' ? str(body, 'reason', { min: 3, max: 300 }) : null;
    await db.run('UPDATE products SET status=?, reject_reason=?, updated_at=? WHERE id=?', [decision === 'approve' ? 'approved' : 'rejected', reason, iso(), p.id]);
    await audit(user.id, 'product.' + decision, 'product', p.id, { reason });
    await notify({ sellerId: p.seller_id, text: decision === 'approve' ? `“${p.title}” təsdiqləndi və vitrində görünür` : `“${p.title}” rədd edildi: ${reason}` });
    return { body: { ok: true } };
  });
  r('GET', '/admin/categories', { admin: true }, async () => ({
    body: await each(await db.all('SELECT c.*, (SELECT pct_bps FROM commission_rules WHERE scope=\'category\' AND ref_id=c.id) AS commission_bps FROM categories c ORDER BY sort'), async (c) => ({ ...c, attributes: await attributeDefs(c.id) }))
  }));
  r('PUT', '/admin/categories/:id/commission', { admin: true }, async ({ params, body, user }) => {
    const c = await db.get('SELECT id FROM categories WHERE id=?', [Number(params.id)]); if (!c) notFound();
    if (body.pct_bps === null || body.pct_bps === '') await db.run("DELETE FROM commission_rules WHERE scope='category' AND ref_id=?", [c.id]);
    else { const bps = int(body, 'pct_bps', { max: 5000 }); await db.run("INSERT INTO commission_rules (scope, ref_id, pct_bps) VALUES ('category',?,?) ON CONFLICT(scope, ref_id) DO UPDATE SET pct_bps=excluded.pct_bps", [c.id, bps]); }
    await audit(user.id, 'commission.category', 'category', c.id, body);
    return { body: { ok: true } };
  });
  r('POST', '/admin/categories/:id/attributes', { admin: true }, async ({ params, body, user }) => {
    const c = await db.get('SELECT id FROM categories WHERE id=?', [Number(params.id)]); if (!c) notFound();
    const key = str(body, 'key', { max: 40 }); if (!/^[a-z][a-z0-9_]*$/.test(key)) bad('invalid', 'key');
    const type = oneOf(body, 'type', ['number', 'enum', 'bool', 'text']);
    const values = type === 'enum' ? String(body.enum_values || '').split(',').map((s) => s.trim()).filter(Boolean) : null;
    if (type === 'enum' && values.length < 2) bad('invalid', 'enum_values');
    if (await db.get('SELECT 1 FROM attribute_definitions WHERE category_id=? AND key=?', [c.id, key])) bad('key_taken', 'key');
    await db.run('INSERT INTO attribute_definitions (category_id, key, label, type, unit, enum_values, filterable, required, sort) VALUES (?,?,?,?,?,?,?,?,?)',
      [c.id, key, str(body, 'label', { max: 60 }), type, str(body, 'unit', { optional: true, max: 10 }) || null, values ? JSON.stringify(values) : null, body.filterable ? 1 : 0, body.required ? 1 : 0, 99]);
    await audit(user.id, 'category.add_attribute', 'category', c.id, { key, type });
    return { status: 201, body: { ok: true } };
  });
  r('GET', '/admin/settings', { admin: true }, async () => ({ body: { default_commission_bps: (await db.get("SELECT pct_bps FROM commission_rules WHERE scope='default'")).pct_bps, hold_days: await settingInt('hold_days', 14), vat_bps: await settingInt('vat_bps', 1800), ...await terms.publicTerms() } }));
  r('PUT', '/admin/settings', { admin: true }, async ({ body, user }) => {
    const bps = int(body, 'default_commission_bps', { max: 5000 }); const hold = int(body, 'hold_days', { max: 60 });
    const least = {}; for (const [k, f] of [['min_commission_qepik', 'min_commission'], ['min_payout_qepik', 'min_payout']]) if (body[f] !== undefined) { least[k] = money(body, f, { zero: true }); if (least[k] > 100000) bad('invalid', f); }
    await db.run("UPDATE commission_rules SET pct_bps=? WHERE scope='default'", [bps]);
    await db.run("INSERT INTO settings (key, value) VALUES ('hold_days', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", [String(hold)]);
    for (const [k, v] of Object.entries(least)) await db.run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', [k, String(v)]);
    await audit(user.id, 'settings.update', 'settings', null, { bps, hold, ...least });
    return { body: { ok: true } };
  });
  r('GET', '/admin/orders', { admin: true }, async () => ({
    body: (await db.all(`SELECT so.*, o.number, o.buyer_name, o.payment_method, s.store_name FROM seller_orders so JOIN orders o ON o.id=so.order_id JOIN sellers s ON s.id=so.seller_id ORDER BY so.id DESC LIMIT 200`))
      .map((so) => ({ ...so, next: ['accepted', 'rejected', 'packed', 'shipped', 'delivered', 'completed', 'cancelled'].filter((to) => canTransition(so.status, to, 'admin')) }))
  }));
  r('POST', '/admin/seller-orders/:id/status', { admin: true }, async ({ params, body, user }) => {
    await changeSellerOrderStatus(Number(params.id), String(body.to), 'admin', { userId: user.id, reason: body.reason || null, tracking: body.tracking || null });
    return { body: { ok: true } };
  });
  r('POST', '/admin/release-holds', { admin: true }, async ({ user }) => { // test helper, only while payments are not real: makes pending seller funds available now
    if (!demo && payment.name !== 'mock') notFound();
    await db.run("UPDATE ledger_entries SET available_at=? WHERE account='seller_payable' AND available_at > ?", [iso(), iso()]);
    await audit(user.id, 'ledger.release_holds', 'ledger', null);
    return { body: { ok: true } };
  });
  r('GET', '/admin/payouts', { admin: true }, async () => {
    await sweepCompleted();
    const sellers = await each(await db.all("SELECT id, store_name, iban FROM sellers WHERE status IN ('approved','suspended')"), async (s) => ({ ...s, ...await sellerBalance(s.id) }));
    const payouts = await db.all('SELECT p.*, s.store_name FROM payouts p JOIN sellers s ON s.id=p.seller_id ORDER BY p.id DESC');
    return { body: { sellers, payouts, min_payout_qepik: await terms.get('min_payout_qepik'), payout_day: payoutDay(now()) } };
  });
  r('POST', '/admin/payouts', { admin: true }, async ({ body, user }) => {
    const s = await db.get('SELECT * FROM sellers WHERE id=?', [int(body, 'seller_id', { min: 1 })]); if (!s) notFound();
    const id = await tx(async () => {
      const { available } = await sellerBalance(s.id);
      if (available <= 0) throw new HttpError(409, 'nothing_to_pay');
      if (available < await terms.get('min_payout_qepik')) throw new HttpError(409, 'payout_below_min'); // waits for the next payout
      const onDay = payoutDay(now()).today; if (!onDay && body.off_day !== true) throw new HttpError(409, 'not_payout_day'); // another day only when the admin says so
      const id = Number((await db.run("INSERT INTO payouts (seller_id, amount_qepik, status, iban, created_at) VALUES (?,?,'approved',?,?)", [s.id, available, s.iban, iso()])).lastInsertRowid);
      await ledger('payout', [{ account: 'seller_payable', sellerId: s.id, payoutId: id, amount: available, availableAt: iso() }, { account: 'platform_cash', payoutId: id, amount: -available }]);
      await audit(user.id, 'payout.approve', 'payout', id, { amount: available, ...(onDay ? {} : { off_day: true }) });
      await notify({ sellerId: s.id, text: 'Ödəniş təsdiqləndi, bank köçürməsi hazırlanır' });
      return id;
    }, 'seller:' + s.id);
    return { status: 201, body: { id } };
  });
  r('POST', '/admin/payouts/:id/paid', { admin: true }, async ({ params, user }) => {
    const p = await db.get("SELECT * FROM payouts WHERE id=? AND status='approved'", [Number(params.id)]); if (!p) notFound();
    if (!(await db.run("UPDATE payouts SET status='paid', paid_at=? WHERE id=? AND status='approved'", [iso(), p.id])).changes) notFound();
    await audit(user.id, 'payout.paid', 'payout', p.id, { amount: p.amount_qepik });
    return { body: { ok: true } };
  });
  r('GET', '/admin/payouts/export', { admin: true }, async () => {
    const rows = await db.all("SELECT p.id, s.store_name, p.iban, p.amount_qepik FROM payouts p JOIN sellers s ON s.id=p.seller_id WHERE p.status='approved' ORDER BY p.id");
    const csv = ['payout_id,beneficiary,iban,amount_azn,currency,purpose', ...rows.map((x) => [x.id, '"' + x.store_name.replace(/"/g, '""') + '"', x.iban, (x.amount_qepik / 100).toFixed(2), 'AZN', '"Marketplace payout #' + x.id + '"'].join(','))].join('\n');
    return { body: { csv } };
  });
  r('GET', '/admin/audit', { admin: true }, async () => ({ body: await db.all('SELECT a.*, u.email FROM audit_log a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT 200') }));
  r('GET', '/admin/ledger/check', { admin: true }, async () => ({ body: await db.all('SELECT txn_id, SUM(amount_qepik) AS sum FROM ledger_entries GROUP BY txn_id HAVING SUM(amount_qepik)<>0') }));

  /* ---------------- dispatcher */
  let queue = Promise.resolve(); // serialise requests: SQLite is single-writer and handlers use transactions
  async function dispatch({ method, path, query = {}, body = {}, token = null, raw = '', headers = {} }) {
    const route = routes.find((x) => x.method === method && x.re.test(path));
    if (!route) return { status: 404, body: { error: 'not_found' } };
    const m = path.match(route.re); let params;
    try { params = Object.fromEntries(route.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])); } catch { return { status: 404, body: { error: 'not_found' } }; }
    try {
      await sweepUnpaid();
      const user = await loadUser(token);
      let seller = null;
      if ((route.opts.auth || route.opts.admin || route.opts.seller) && !user) throw new HttpError(401, 'login_required');
      // a session opens only its own cabinet; the client then sends the user to that cabinet's sign-in
      if (route.opts.admin && (user.role !== 'admin' || user.portal !== 'admin')) throw new HttpError(401, 'login_required', null, { portal: 'admin' });
      if (route.opts.seller && user.portal !== 'seller') throw new HttpError(401, 'login_required', null, { portal: 'seller' });
      if (user && user.must_change_pw && method !== 'GET' && route.opts.seller) throw new HttpError(403, 'password_change_required');
      if (route.opts.seller) {
        seller = await membership(user.id); // seller_id always comes from the session, never from the request
        if (!seller) forbidden();
        if (!PERMS[route.opts.seller].includes(seller.member_role)) forbidden();
        // a suspended store still has to finish the orders it already has
        if (seller.status === 'suspended' && method !== 'GET' && !['orders:write', 'returns:write'].includes(route.opts.seller)) throw new HttpError(403, 'seller_suspended');
      }
      const res = await route.fn({ params, query, body: body || {}, user, seller, token, raw, headers });
      return { status: res.status || 200, body: res.body, setToken: res.setToken, file: res.file };
    } catch (e) {
      if (e instanceof HttpError) return { status: e.status, body: { error: e.code, field: e.field, ...(e.extra || {}) } };
      if (/^bad_transition/.test(e.message)) return { status: 409, body: { error: 'bad_transition', detail: e.message } };
      if (/UNIQUE constraint|unique constraint/.test(e.message)) return { status: 409, body: { error: 'duplicate' } };
      console.error(e);
      return { status: 500, body: { error: 'server_error' } };
    }
  }
  return {
    sendLetters: () => { const p = queue.then(sendLetters); queue = p.catch(() => {}); return p; },
    handle: (req) => { const p = queue.then(async () => await dispatch(req)); queue = p.catch(() => {}); return p; },
    internals: { changeSellerOrderStatus, sellerBalance, quote, sweepCompleted,
      sessionFor: async (email, portal) => await createSession((await db.get('SELECT id FROM users WHERE email=?', [email])).id, portal) }
  };
}

export async function migrate(db) { // SQLite only; PostgreSQL gets its tables from supabase/migrations
  await db.exec(SCHEMA);
  // databases made before separate cabinets: add the new columns, ignore "duplicate column"
  for (const sql of ["ALTER TABLE users ADD COLUMN must_change_pw INTEGER NOT NULL DEFAULT 0", "ALTER TABLE sessions ADD COLUMN portal TEXT NOT NULL DEFAULT 'buyer'", 'ALTER TABLE sellers ADD COLUMN pilot_no INTEGER', 'ALTER TABLE sellers ADD COLUMN pilot_from TEXT']) { try { await db.exec(sql); } catch {} }
}
