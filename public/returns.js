// Returns after delivery, as each side sees them. What is allowed at any moment comes from the server (x.next, so.returnable);
// the rules are in src/core/returns.js.
const ST = { requested: ['Mağazanın cavabı gözlənilir', 'warn'], accepted: ['Qəbul edilib, mal gözlənilir', 'mid'], declined: ['Mağaza imtina edib', 'bad'], disputed: ['Platforma baxır', 'warn'], refunded: ['Qaytarılıb', 'ok'], refused: ['Rədd edilib', 'bad'], withdrawn: ['Geri götürülüb', 'mid'] };
const REASON = { changed_mind: 'Fikrimi dəyişdim', defective: 'Qüsurludur və ya işləmir', wrong_item: 'Başqa mal gəlib', not_as_described: 'Təsvirə uyğun deyil' };
const WHO = { buyer: 'Alıcı', seller: 'Mağaza', admin: 'Platforma' };
export const RETURN_ERR = { return_open: 'Bu mağaza üzrə açıq qaytarma sorğunuz var', return_late: 'Qaytarma müddəti bitib', return_too_many: 'Bu sifariş üzrə çox sorğu göndərilib, bizə yazın', not_returnable: 'Yalnız çatdırılmış malı qaytarmaq olar', refund_impossible: 'Pulu qaytarmaq alınmadı, bizə yazın' };
const card = (x) => x.payment_method === 'card';

function hint(x, h) {
  const p = [];
  if (x.status === 'requested') p.push('Mağaza cavab verməlidir. 3 gün ərzində cavab verməsə, platformaya müraciət edə bilərsiniz.');
  if (x.status === 'accepted') p.push(card(x) ? 'Malı mağazaya qaytarın. Mağaza malı alandan sonra pul kartınıza qaytarılacaq.' : 'Malı mağazaya qaytarın. Mağaza malı alandan sonra pulu nağd qaytaracaq.');
  if (x.status === 'declined' && x.next.includes('disputed')) p.push('Razı deyilsinizsə, 7 gün ərzində platformaya müraciət edə bilərsiniz.');
  if (x.status === 'disputed') p.push('Qərarı platforma verəcək.');
  if (x.status === 'refunded') p.push(card(x) ? 'Pul ödəniş etdiyiniz karta qaytarılıb.' : 'Mağaza malı aldığını və pulu nağd qaytardığını bildirib. Pulu almamısınızsa, bizə yazın.');
  return p.map((t) => `<p class="small" style="margin:8px 0 0">${t}</p>`).join('') + (x.status === 'accepted' ? `<p class="small muted" style="margin:6px 0 0">${x.pickup_address ? `<span>Mağazanın ünvanı:</span> <span data-notr>${h(x.pickup_address)}</span>, ` : ''}<span>telefon:</span> <a href="tel:${h(x.seller_phone)}">${h(x.seller_phone)}</a></p>` : '');
}
const notes = (x, h, date) => x.events.filter((e) => e.note).map((e) => `<p class="small" style="margin:6px 0 0"><b>${WHO[e.actor] || ''}</b> <span class="muted">${date(e.created_at)}</span><br><span data-notr>${h(e.note)}</span></p>`).join('');
const lines = (x, h, azn) => `<div class="lines">${x.items.map((i) => `<div><span>${h(i.title)} × ${i.qty}</span><span>${azn(i.unit_price_qepik * i.qty)}</span></div>`).join('')}${x.fee_qepik ? `<div><span>Çatdırılma haqqı</span><span>${azn(x.fee_qepik)}</span></div>` : ''}<div><span><b>Qaytarılacaq məbləğ</b></span><span>${azn(x.amount_qepik)}</span></div></div>`;
const pill = (x) => `<span class="st ${ST[x.status][1]}">${ST[x.status][0]}</span>`;

/* ---------------- buyer: inside each store's part of an order */
const B_ACT = { withdrawn: 'Sorğunu geri götür', disputed: 'Platformaya müraciət et' };
export function buyerReturns(o, so, { h, azn, date }) {
  const past = (so.returns || []).map((x) => `<div class="card" style="margin-top:12px;padding:14px"><div class="top2"><b>Qaytarma</b>${pill(x)}</div><p class="small muted" style="margin:6px 0 0"><span>${date(x.created_at)}</span>, <span>${REASON[x.reason]}</span></p>${lines(x, h, azn)}${notes(x, h, date)}${hint(x, h)}
    ${x.next.length ? `<div class="actions">${x.next.map((to) => `<button type="button" class="btn ghost sm" data-rb="${x.id}" data-to="${to}" data-n="${h(o.number)}">${B_ACT[to]}</button>`).join('')}</div>` : ''}</div>`).join('');
  if (!so.returnable) return past;
  const one = so.returnable.items.length === 1;
  return past + `<div class="actions"><button type="button" class="btn ghost sm" data-ropen aria-expanded="false">Malı qaytar</button></div>
    <form class="card" data-rform="${so.id}" data-n="${h(o.number)}" style="margin-top:12px;padding:14px" hidden><p class="section-note" style="margin-top:0"><span>Son gün:</span> <b>${date(so.returnable.until)}</b></p>
      ${so.returnable.items.map((r) => { const i = so.items.find((y) => y.id === r.id); return `<label>${h(i.title)}<select data-ri="${r.id}" data-p="${i.unit_price_qepik}">${Array.from({ length: Math.min(r.left, 200) + 1 }, (_, n) => `<option value="${n}" ${one && n === r.left ? 'selected' : ''}>${n ? n + ' əd' : 'Qaytarmıram'}</option>`).join('')}</select></label>`; }).join('')}
      <label>Səbəb<select name="reason">${Object.entries(REASON).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label>
      <label>Qeyd<textarea name="note" rows="3" maxlength="1000" placeholder="Mağazaya nə baş verdiyini yazın"></textarea></label>
      <p class="small muted">Çatdırılma haqqı yalnız mağazanın səhvi olanda və bütün mallar qaytarılanda geri verilir.</p>
      <p><span>Malların məbləği:</span> <b data-rsum></b></p>
      <div class="actions"><button class="btn sm">Sorğunu göndər</button></div><p class="small" style="color:var(--bad)" role="alert" data-rerr></p></form>`;
}
export function bindReturns(root, { api, ask, toast, azn, phoneOf, again }) {
  root.querySelectorAll('[data-ropen]').forEach((b) => (b.onclick = () => { const f = b.closest('.ocard').querySelector('[data-rform]'); f.hidden = !f.hidden; b.setAttribute('aria-expanded', String(!f.hidden)); }));
  root.querySelectorAll('[data-rform]').forEach((f) => {
    const picks = [...f.querySelectorAll('[data-ri]')], sum = () => { f.querySelector('[data-rsum]').textContent = azn(picks.reduce((a, s) => a + s.value * s.dataset.p, 0)); }; sum(); picks.forEach((s) => (s.onchange = sum));
    const { note, reason } = f.elements; const need = () => { note.required = reason.value !== 'changed_mind'; note.minLength = note.required ? 5 : 0; }; reason.onchange = need; need();
    f.onsubmit = async (e) => { e.preventDefault(); const b = f.querySelector('button'), err = f.querySelector('[data-rerr]'); const items = picks.filter((s) => +s.value).map((s) => ({ id: +s.dataset.ri, qty: +s.value })); err.textContent = '';
      if (!items.length) { err.textContent = 'Qaytardığınız malın sayını seçin'; return; } b.disabled = true;
      try { await api('POST', `/orders/${f.dataset.n}/returns`, { seller_order_id: +f.dataset.rform, items, reason: reason.value, note: note.value, phone: phoneOf(f.dataset.n) }); toast('Qaytarma sorğusu göndərildi'); again(); } catch (x) { err.textContent = x.message; b.disabled = false; } };
  });
  root.querySelectorAll('[data-rb]').forEach((b) => (b.onclick = async () => {
    const to = b.dataset.to; const v = await ask(B_ACT[to], to === 'disputed' ? [{ name: 'note', label: 'Platformaya izah edin', required: true }] : [], to === 'disputed' ? 'Göndər' : 'Bəli, geri götür'); if (!v) return;
    try { await api('POST', `/orders/${b.dataset.n}/returns/${b.dataset.rb}/status`, { to, ...v, phone: phoneOf(b.dataset.n) }); toast('Yeniləndi'); again(); } catch (x) { toast(x.message); }
  }));
}

/* ---------------- store and platform: a page of their own */
const label = (x, to, side) => ({ accepted: 'Qəbul et', declined: 'İmtina et', refused: 'Rədd et', refunded: card(x) ? (side === 'seller' ? 'Malı aldım, pulu qaytar' : 'Pulu alıcıya qaytar') : (side === 'seller' ? 'Malı aldım, pulu nağd qaytardım' : 'Pul qaytarılıb, bağla') })[to];
export async function returnsPage(el, side, { api, h, azn, date, ask, toast, empty, again }) {
  const all = await api('GET', `/${side}/returns`); const open = (x) => (x.next.length && x.status !== 'declined') || ['requested', 'accepted', 'disputed'].includes(x.status); const list = [...all.filter(open), ...all.filter((x) => !open(x))];
  el.innerHTML = (side === 'seller' ? '<p class="section-note" style="margin-top:0">Alıcıya 3 gün ərzində cavab verin. Pul yalnız malı aldığınızı təsdiqləyəndən sonra qaytarılır. Kartla satışda məbləğ balansınızdan çıxılır, komissiya geri verilir.</p>' : '<p class="section-note" style="margin-top:0">Mağaza imtina edəndə və ya 3 gün cavab verməyəndə alıcı platformaya müraciət edir. Platformanın qərarı sondur.</p>')
    + (list.map((x) => `<div class="ocard"><div class="top2"><span><span class="onum">${h(x.number)}</span><br><span class="small muted">${date(x.created_at)}</span></span>${pill(x)}</div>
      <div class="actions mt0" style="margin-top:8px"><span class="tag">${REASON[x.reason]}</span><span class="tag">${card(x) ? 'Kartla ödənilib' : 'Qapıda nağd'}</span></div>
      <p class="small" style="margin:10px 0 0">${side === 'admin' ? `<b data-notr>${h(x.store_name)}</b>, <a href="tel:${h(x.seller_phone)}">${h(x.seller_phone)}</a><br>` : ''}<span>Alıcı:</span> <b data-notr>${h(x.buyer_name)}</b>, <a href="tel:${h(x.buyer_phone)}">${h(x.buyer_phone)}</a></p>
      ${lines(x, h, azn)}<p class="small muted" style="margin:6px 0 0"><span>Geri verilən komissiya:</span> ${azn(x.commission_qepik)}${x.restocked ? ', <span>mal stoka qaytarılıb</span>' : ''}</p>${notes(x, h, date)}
      ${x.next.length ? `<div class="actions">${x.next.map((to) => `<button type="button" class="btn sm ${['declined', 'refused'].includes(to) ? 'ghost' : ''}" data-rs="${x.id}" data-to="${to}">${label(x, to, side)}</button>`).join('')}</div>` : ''}</div>`).join('')
    || empty('box', 'Qaytarma yoxdur', side === 'seller' ? 'Alıcı malı qaytarmaq istəyəndə burada görünəcək və bildiriş alacaqsınız.' : 'Alıcıların qaytarma sorğuları burada görünəcək.'));
  el.querySelectorAll('[data-rs]').forEach((b) => (b.onclick = async () => {
    const x = all.find((y) => y.id === +b.dataset.rs), to = b.dataset.to;
    const fields = to === 'refunded' ? [{ name: 'restock', label: 'Malı stoka qaytar', type: 'check', checked: x.reason === 'changed_mind' }] : [{ name: 'note', label: to === 'accepted' ? 'Alıcıya qeyd (məcburi deyil)' : 'Alıcıya göstəriləcək səbəb', required: to !== 'accepted' }];
    const v = await ask(label(x, to, side), fields, 'Təsdiqlə'); if (!v) return;
    b.disabled = true; try { await api('POST', `/${side}/returns/${x.id}/status`, { to, ...v }); toast('Yeniləndi'); again(); } catch (e) { toast(e.message); b.disabled = false; }
  }));
}
