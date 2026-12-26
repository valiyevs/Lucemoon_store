// Reviews as each side sees them: the buyer writes one in the order, everyone reads them on the product page, the store
// answers, the platform hides. Who may do what is decided on the server (src/core/reviews.js).
export const REVIEW_ERR = { review_not_bought: 'Rəyi yalnız malı alandan sonra yazmaq olar', review_own_store: 'Mağaza öz malına rəy yaza bilməz', review_exists: 'Bu məhsula artıq rəy yazmısınız', review_hidden: 'Bu rəy platforma tərəfindən gizlədilib', review_link: 'Rəydə keçid yazmaq olmaz', review_reported: 'Bu rəydən artıq şikayət etmisiniz' };
const GRADE = { 5: 'Əla', 4: 'Yaxşı', 3: 'Orta', 2: 'Zəif', 1: 'Çox pis' };
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"';
const PATH = '><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>';
const five = (n) => `<span class="stars" role="img" aria-label="Qiymət: ${n} / 5">${Array.from({ length: 5 }, (_, i) => STAR + (i < n ? '' : ' style="fill:none"') + PATH).join('')}</span>`;
// a rating with the number of reviews behind it; nothing at all while there are none
export const rated = (r, n) => (n ? `<span class="stars" aria-label="Reytinq ${(+r).toFixed(1)}">${STAR + PATH} ${(+r).toFixed(1)} <span class="muted" style="font-weight:500">(${n})</span></span>` : '');
const answer = (v, h, date) => (v.reply ? `<p class="small" style="margin:8px 0 0;padding-left:12px;border-left:2px solid var(--line)"><b>Mağazanın cavabı</b>${v.replied_at ? ` <span class="muted">${date(v.replied_at)}</span>` : ''}<br><span data-notr>${h(v.reply)}</span></p>` : '');
const words = (v, h) => (v.body ? `<p style="margin:6px 0 0;overflow-wrap:anywhere" data-notr>${h(v.body)}</p>` : '');

/* ---------------- product page */
const row = (v, { h, date }) => `<div style="padding:12px 0;border-top:1px solid var(--line)"><div class="top2"><span>${five(v.stars)}</span><span class="small muted">${date(v.created_at)}</span></div><p class="small" style="margin:6px 0 0"><b data-notr>${h(v.author)}</b> <span class="verified">Malı alıb</span></p>${words(v, h)}${answer(v, h, date)}</div>`;
export const productReviews = (p, rv, t) => `<section class="card" id="reviews" style="margin-top:20px"><h2 style="margin-top:0;font-size:20px">Alıcı rəyləri</h2>${p.review_count ? `<p style="margin:0 0 10px">${rated(p.rating, p.review_count)}</p><div data-vlist>${rv.items.map((v) => row(v, t)).join('')}</div>${rv.more ? '<div class="actions"><button type="button" class="btn soft sm" data-vmore>Daha çox göstər</button></div>' : ''}` : '<p class="muted" style="margin:0">Hələ rəy yoxdur. Rəyi yalnız bu malı Lucemoon-dan alan yaza bilər.</p>'}</section>`;
export function bindProductReviews(root, p, rv, t) {
  const b = root.querySelector('[data-vmore]'); if (!b) return; let last = rv.items.at(-1).id;
  b.onclick = async () => { b.disabled = true; try { const x = await t.api('GET', `/catalog/products/${p.id}/reviews?before=${last}`); root.querySelector('[data-vlist]').insertAdjacentHTML('beforeend', x.items.map((v) => row(v, t)).join('')); last = x.items.at(-1)?.id ?? last; if (!x.more) b.remove(); } catch (e) { t.toast(e.message); } b.disabled = false; };
}

/* ---------------- buyer: inside each store's part of a delivered order */
export function buyerReviews(o, so, { h, date }) {
  const free = so.items.filter((i) => i.can_review), done = so.items.filter((i) => i.review);
  const past = done.map(({ id, title, review: v }) => `<div class="card" style="margin-top:12px;padding:14px"><div class="top2"><b>Rəyiniz</b>${five(v.stars)}</div><p class="small muted" style="margin:6px 0 0"><span>${h(title)}</span>, <span>${date(v.created_at)}</span></p>${words(v, h)}${answer(v, h, date)}
    ${v.status === 'hidden' ? `<p class="small" style="margin:8px 0 0;color:var(--bad)"><span>Platforma bu rəyi gizlədib. Səbəb:</span> <span data-notr>${h(v.hidden_reason)}</span></p>` : `<div class="actions"><button type="button" class="btn ghost sm" data-vedit="${id}">Rəyi dəyiş</button><button type="button" class="btn ghost sm" data-vdel="${v.id}" data-n="${h(o.number)}">Rəyi sil</button></div>`}</div>`).join('');
  if (!free.length && !done.some((i) => i.review.status === 'visible')) return past;
  return past + (free.length ? '<div class="actions"><button type="button" class="btn ghost sm" data-vopen aria-expanded="false">Rəy yaz</button></div>' : '') + `<form class="card" data-vform data-n="${h(o.number)}" style="margin-top:12px;padding:14px" hidden>
      <label>Məhsul<select name="line">${[...free, ...done.filter((i) => i.review.status === 'visible')].map((i) => `<option value="${i.id}" data-s="${i.review ? i.review.stars : ''}" ${i.review ? 'hidden' : ''}>${h(i.title)}</option>`).join('')}</select></label>
      <label>Qiymətiniz<select name="stars" required><option value="">Seçin</option>${[5, 4, 3, 2, 1].map((n) => `<option value="${n}">${n}: ${GRADE[n]}</option>`).join('')}</select></label>
      <label>Rəyiniz (məcburi deyil)<textarea name="body" rows="3" maxlength="1000" placeholder="Malın keyfiyyəti və uyğunluğu haqqında yazın"></textarea></label>
      <p class="small muted">Rəy məhsulun səhifəsində adınızla və soyadınızın ilk hərfi ilə görünəcək.</p>
      <div class="actions"><button class="btn sm">Rəyi göndər</button></div><p class="small" style="color:var(--bad)" role="alert" data-verr></p></form>`;
}
export function bindReviews(root, orders, { api, ask, toast, phoneOf, again }) {
  const items = new Map(orders.flatMap((o) => o.sub_orders).flatMap((s) => s.items).map((i) => [i.id, i]));
  const formOf = (b) => b.closest('.ocard').querySelector('[data-vform]');
  root.querySelectorAll('[data-vopen]').forEach((b) => (b.onclick = () => { const f = formOf(b); const editing = items.get(+f.elements.line.value)?.review; if (editing) { f.reset(); f.hidden = true; } f.hidden = !f.hidden; b.setAttribute('aria-expanded', String(!f.hidden)); }));
  root.querySelectorAll('[data-vedit]').forEach((b) => (b.onclick = () => { const f = formOf(b), v = items.get(+b.dataset.vedit).review; f.hidden = false; f.elements.line.value = b.dataset.vedit; f.elements.stars.value = String(v.stars); f.elements.body.value = v.body || ''; f.scrollIntoView?.({ block: 'center' }); f.elements.stars.focus(); }));
  root.querySelectorAll('[data-vform]').forEach((f) => (f.onsubmit = async (e) => {
    e.preventDefault(); const b = f.querySelector('button'), err = f.querySelector('[data-verr]'); err.textContent = ''; const { line, stars, body } = f.elements;
    if (!stars.value) { err.textContent = 'Qiymət seçin'; return; } b.disabled = true;
    try { await api('POST', `/orders/${f.dataset.n}/reviews`, { order_item_id: +line.value, stars: +stars.value, body: body.value, phone: phoneOf(f.dataset.n) }); toast('Rəyiniz üçün təşəkkür edirik'); again(); } catch (x) { err.textContent = x.message; b.disabled = false; }
  }));
  root.querySelectorAll('[data-vdel]').forEach((b) => (b.onclick = async () => { if (!(await ask('Rəy silinsin?', [], 'Bəli, sil'))) return; try { await api('POST', `/orders/${b.dataset.n}/reviews/${b.dataset.vdel}/delete`, { phone: phoneOf(b.dataset.n) }); toast('Rəy silindi'); again(); } catch (x) { toast(x.message); } }));
}

/* ---------------- store and platform: a page of their own */
export async function reviewsPage(el, side, { api, h, date, ask, toast, empty, again }) {
  const d = await api('GET', `/${side}/reviews`), store = side === 'seller';
  const act = (v) => (store ? (d.can_write ? `<button type="button" class="btn sm ${v.reply ? 'ghost' : ''}" data-va="reply" data-id="${v.id}">${v.reply ? 'Cavabı dəyiş' : 'Cavab yaz'}</button>${v.reported_at ? '' : `<button type="button" class="btn ghost sm" data-va="report" data-id="${v.id}">Şikayət et</button>`}` : '')
    : (v.reported_at ? `<button type="button" class="btn sm" data-va="visible" data-id="${v.id}">Rəyi saxla</button>` : '') + (v.status === 'hidden' ? `<button type="button" class="btn ghost sm" data-va="visible" data-id="${v.id}">Yenidən göstər</button>` : `<button type="button" class="btn ghost sm" data-va="hidden" data-id="${v.id}">Rəyi gizlət</button>`));
  el.innerHTML = `<p class="section-note" style="margin-top:0">${store ? 'Rəyi yalnız malı alan alıcı yaza bilər. Siz ona cavab verə bilərsiniz, silmək isə olmaz. Təhqir və ya yalan varsa, şikayət edin, qərarı platforma verəcək.' : 'Rəyi yalnız səbəblə gizlətmək olar, alıcı səbəbi görür. Gizlədilən rəy reytinqdə sayılmır. Mağazanın şikayət etdiyi rəylər yuxarıdadır.'}</p>${store && d.review_count ? `<p>${rated(d.rating, d.review_count)}</p>` : ''}`
    + (d.items.map((v) => `<div class="ocard"><div class="top2">${five(v.stars)}${v.status === 'hidden' ? '<span class="st bad">Gizlədilib</span>' : v.reported_at ? '<span class="st warn">Şikayət var</span>' : `<span class="small muted">${date(v.created_at)}</span>`}</div>
      <p class="small" style="margin:8px 0 0">${v.product_status === 'approved' ? `<a href="/p/${v.product_id}" data-go="/p/${v.product_id}">${h(v.title)}</a>` : `<span>${h(v.title)}</span>`}${store ? '' : `, <b data-notr>${h(v.store_name)}</b>`}</p><p class="small muted" style="margin:4px 0 0"><span data-notr>${h(v.author)}</span></p>${words(v, h)}${answer(v, h, date)}
      ${v.report_reason ? `<p class="small" style="margin:8px 0 0"><b>Mağazanın şikayəti</b><br><span data-notr>${h(v.report_reason)}</span></p>` : ''}${v.hidden_reason ? `<p class="small" style="margin:8px 0 0"><b>Gizlədilmə səbəbi</b><br><span data-notr>${h(v.hidden_reason)}</span></p>` : ''}
      ${act(v) ? `<div class="actions">${act(v)}</div>` : ''}</div>`).join('') || empty('star', 'Hələ rəy yoxdur', store ? 'Alıcı aldığı mala rəy yazanda burada görünəcək və bildiriş alacaqsınız.' : 'Alıcıların rəyləri burada görünəcək.'));
  el.querySelectorAll('[data-va]').forEach((b) => (b.onclick = async () => {
    const id = b.dataset.id, a = b.dataset.va, v = d.items.find((x) => x.id === +id);
    const q = { reply: ['Rəyə cavab', [{ name: 'reply', label: 'Cavabınız (hamı görəcək)', value: v.reply || '', required: true }]], report: ['Rəydən şikayət', [{ name: 'reason', label: 'Rəydə nə düzgün deyil', required: true }]], hidden: ['Rəyi gizlət', [{ name: 'reason', label: 'Alıcıya göstəriləcək səbəb', required: true }]] }[a];
    const x = q ? await ask(q[0], q[1], 'Göndər') : {}; if (!x) return;
    b.disabled = true; try { await api('POST', `/${side}/reviews/${id}/${store ? a : 'status'}`, store ? x : { to: a, ...x }); toast('Yeniləndi'); again(); } catch (e) { toast(e.message); b.disabled = false; }
  }));
}
