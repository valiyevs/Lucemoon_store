/* Lucemoon: single-page frontend (storefront, seller cabinet, admin).
   Talks to the JSON API through `api()`; in the demo build the same API runs in the browser.
   Design: docs/DESIGN.md (v7, Stitch "Bright Marketplace Minimalism": navy, electric amber, moon blue; Onest, Inter, Red Hat Mono). */
import { productArt, categoryArt, TINT, BRAND } from './art.js';
import { PHOTOS } from './photos.js';
import { SCENES } from './scenes.js';
import { installI18n, setTitle } from './i18n.js';
import { autoJob } from './3d/auto.js';
import { PAGES, waLink } from './pages.js';
import { pageview, track } from './analytics.js';
import { SITE } from './site-config.js';
const DEMO = !!window.__DEMO_API__;
const EMBED = window.__EMBED__ || null; // design preview inside another page: addresses stay in memory
const DIR = (EMBED && EMBED.dir) || (() => { try { const v = new URLSearchParams(location.search).get('dizayn'); if (v) sessionStorage.setItem('lm_dir', v); const d = sessionStorage.getItem('lm_dir'); return d === 'a' || d === 'c' ? d : 'b'; } catch { return 'b'; } })(); // a: Vitrin, b: Usta, c: Bazar
const C = DIR === 'c';
const $ = (s, r = document) => r.querySelector(s);
const view = $('#view');
const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const azn = (q) => { const n = Math.abs(q || 0); return (q < 0 ? '−' : '') + String(Math.floor(n / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + '.' + String(n % 100).padStart(2, '0') + '\u00a0₼'; };
const pct = (bps) => (bps / 100).toLocaleString('az', { maximumFractionDigits: 2 }) + '%';
const MON = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avq', 'sen', 'okt', 'noy', 'dek'];
const date = (s) => { if (!s) return ''; const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Baku' }).formatToParts(new Date(s)).map((x) => [x.type, x.value])); return `${p.day} ${MON[p.month - 1]}, ${p.hour}:${p.minute}`; };

const ERR = { invalid: 'Bu xana düzgün doldurulmayıb', required: 'Bu xana mütləqdir', email_taken: 'Bu e-poçt artıq qeydiyyatdadır', bad_credentials: 'E-poçt və ya parol səhvdir', google_failed: 'Google ilə giriş alınmadı, yenidən cəhd edin', google_no_account: 'Bu Google hesabının e-poçtu ilə bu kabinetdə hesab yoxdur',
  too_many_attempts: 'Çox sayda cəhd. 10 dəqiqə sonra yenidən yoxlayın', unauthorized: 'Davam etmək üçün daxil olun', forbidden: 'Bu əməliyyata icazəniz yoxdur', not_found: 'Tapılmadı',
  seller_not_approved: 'Mağazanız hələ təsdiqlənməyib', sku_taken: 'Bu SKU artıq var', out_of_stock: 'Stokda kifayət qədər yoxdur', bad_transition: 'Bu status dəyişikliyi mümkün deyil',
  empty_cart: 'Səbət boşdur', nothing_to_pay: 'Ödəniləcək məbləğ yoxdur', key_taken: 'Bu açar artıq var', already_seller: 'Artıq mağazanız var', user_not_found: 'Bu e-poçtla istifadəçi tapılmadı',
  already_member: 'Bu istifadəçi artıq komandadadır', csrf: 'Sorğu rədd edildi, səhifəni yeniləyin', wrong_password: 'Cari parol səhvdir',
  same_password: 'Yeni parol köhnəsi ilə eyni ola bilməz', password_change_required: 'Əvvəlcə müvəqqəti parolu dəyişin', login_required: 'Davam etmək üçün bu kabinetə daxil olun', cart_changed: 'Səbətdəki malların stoku dəyişib. Səbəti yoxlayın', payment_closed: 'Bu ödəniş artıq bağlanıb',
  not_cancellable: 'Mağaza sifarişi qəbul edib, onu buradan ləğv etmək olmur', duplicate: 'Bu məlumat artıq var', server_error: 'Xəta baş verdi, bir az sonra yenidən cəhd edin', seller_suspended: 'Mağaza dayandırılıb' };
const FIELD = { current_password: 'Cari parol', new_password: 'Yeni parol (ən az 8 simvol)', name: 'Ad', email: 'E-poçt', phone: 'Telefon', password: 'Parol (ən az 8 simvol)', voen: 'VÖEN (10 rəqəm)', iban: 'IBAN (AZ ilə başlayır)', title: 'Ad', sku: 'SKU', price: 'Qiymət', stock: 'Stok', address: 'Ünvan', reason: 'Səbəb', tracking: 'İzləmə nömrəsi', compare_at: 'Köhnə qiymət (indikindən böyük olmalıdır)', ean: 'EAN (8–14 rəqəm)', image: 'Şəkil', contact_phone: 'Telefon', legal_address: 'Hüquqi ünvan', store_name: 'Mağaza adı', category_id: 'Kateqoriya', brand: 'Brend', country: 'İstehsal ölkəsi', warranty_months: 'Zəmanət' };
const errText = (b) => { const base = ERR[(b.error || '').split(':')[0]] || b.error || 'Xəta baş verdi'; if (!b.field) return base; const box = b.field.startsWith('attr_') ? document.querySelector(`[name="${CSS.escape(b.field)}"]`)?.closest('label') : null;
  const f = b.field.startsWith('attr_') ? (box?.textContent && box.firstChild.data?.replace(/ \*$/, '').trim()) || 'Texniki göstərici' : FIELD[b.field] || b.field; return `${f}: ${base[0].toLocaleLowerCase('az')}${base.slice(1)}`; };

async function api(method, path, body) {
  if (DEMO) { const r = await window.__DEMO_API__(method, path, body); if (r.status >= 400) throw Object.assign(new Error(errText(r.body)), { body: r.body, status: r.status }); return r.body; }
  const res = await fetch('/api' + path, { method, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch' }, body: body && method !== 'GET' ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(errText(data)), { body: data, status: res.status });
  return data;
}
const qs = (o) => { const p = Object.entries(o).filter(([, v]) => v !== '' && v != null && !(Array.isArray(v) && !v.length)).map(([k, v]) => k + '=' + encodeURIComponent(Array.isArray(v) ? v.join(',') : v)); return p.length ? '?' + p.join('&') : ''; };
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2600); }

// small dialog in place of prompt(), which the demo frame blocks
function ask(title, fields, okLabel = 'Təsdiqlə') {
  const d = $('#dlg'), f = $('#dlgForm');
  f.innerHTML = `<h3>${h(title)}</h3>${fields.map((x) => `<label>${h(x.label)}<input name="${x.name}" value="${h(x.value || '')}" ${x.required ? 'required minlength="3"' : ''}></label>`).join('')}
    <div class="actions"><button class="btn" value="ok">${h(okLabel)}</button><button class="btn ghost" value="cancel" formnovalidate>Bağla</button></div>`;
  d.showModal();
  return new Promise((res) => { d.onclose = () => res(d.returnValue === 'ok' ? Object.fromEntries(new FormData(f)) : null); });
}

/* ---------------------------------------------------------------- icons (one line family, 24px grid) */
const ICONS = {
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m10.8 12.2 9.2-9.2M17 6l3 3M15 8l2 2"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>', heart: '<path d="M12 20.3 4.6 13a4.9 4.9 0 0 1 0-7 4.9 4.9 0 0 1 7 0l.4.5.4-.5a4.9 4.9 0 0 1 7 0 4.9 4.9 0 0 1 0 7z"/>',
  chev: '<path d="m6 9 6 6 6-6"/>', left: '<path d="m15 6-6 6 6 6"/>', chat: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8.5 9.5h7M8.5 12.5h4"/>', tune: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>', bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  cube: '<path d="M12 2.5 20.5 7v10L12 21.5 3.5 17V7z"/><path d="M3.5 7 12 11.5 20.5 7M12 11.5v10"/>',
  orbit: '<path d="M21 12a9 9 0 1 1-3.2-6.9"/><path d="M21 4v5h-5"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  shrink: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
  pause: '<path d="M9 5v14M15 5v14"/>',
  play: '<path d="M7 4.5v15l12-7.5z"/>',
  home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/>',
  cable: '<path d="M4 20c4 0 4-6 8-6s4 6 8 6"/><path d="M4 14c4 0 4-6 8-6s4 6 8 6"/><circle cx="4" cy="17" r="1"/><path d="M20 4v4"/>',
  breaker: '<rect x="6" y="3" width="12" height="18" rx="2"/><rect x="10" y="7" width="4" height="7" rx="1"/><path d="M9 18h6"/>',
  socket: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="9" cy="12" r="1.3"/><circle cx="15" cy="12" r="1.3"/><path d="M12 6v2M12 16v2"/>',
  bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.6 1 2.5h6c0-.9.2-1.7 1-2.5A6 6 0 0 0 12 3z"/>',
  drill: '<path d="M3 8h11l3 2v2l-3 2H3z"/><path d="M17 11h4"/><path d="M7 14l-1 7h4l1-7"/>',
  meter: '<rect x="5" y="2" width="14" height="20" rx="3"/><rect x="8" y="5" width="8" height="5" rx="1"/><circle cx="12" cy="15" r="2.5"/><path d="M12 15l1.5-1.5"/>',
  solar: '<path d="M4 18 7 8h10l3 10z"/><path d="M5.5 13h13M10 8l-1 10M14 8l1 10"/><path d="M12 2v2M5 4l1 1M19 4l-1 1"/>',
  box: '<path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/>',
  plug: '<path d="M9 2v5M15 2v5M6 7h12v4a6 6 0 0 1-12 0zM12 17v5"/>',
  home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  cart: '<path d="M3 4h2l2.4 11.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.4-1.1L21 8H6.2"/><circle cx="9.5" cy="20" r="1.4"/><circle cx="17" cy="20" r="1.4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  store: '<path d="M4 9 5.5 4h13L20 9"/><path d="M4 9h16a3 3 0 0 1-5.3 1.9A3 3 0 0 1 12 12a3 3 0 0 1-2.7-1.1A3 3 0 0 1 4 9z"/><path d="M5 12v8h14v-8"/><path d="M10 20v-4h4v4"/>',
  shield: '<path d="M12 3 4.5 6v6c0 4.4 3.2 7.8 7.5 9 4.3-1.2 7.5-4.6 7.5-9V6z"/><path d="m9 12 2 2 4-4"/>',
  logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 17l-5-5 5-5M5 12h11"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
  truck: '<path d="M3 6h11v10H3z"/><path d="M14 10h4l3 3v3h-7"/><circle cx="7" cy="18" r="1.8"/><circle cx="17" cy="18" r="1.8"/>',
  wallet: '<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10h18"/><path d="M16 15h2"/><path d="M6 6l9-3 1 3"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.5 3.6-5.5 6.5-5.5s5.5 2 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.7.8 2.9 2.6 3.5 5.2"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  file: '<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4M9 13h6M9 17h6"/>', check: '<path d="m5 12 5 5 9-10"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.3"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  card: '<rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M2.5 10h19M6 15h4"/>', cash: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9v.01M18 15v.01"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', moon: '<path d="M20.5 14.6A8.5 8.5 0 0 1 9.4 3.5a8.5 8.5 0 1 0 11.1 11.1z"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>', star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.6-4.5L4 8"/><path d="M4 3v5h5M4 13a8 8 0 0 0 14.6 4.5L20 16"/><path d="M20 21v-5h-5"/>'
};
const icon = (k, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[k] || ICONS.plug}</svg>`;
const ic = (k) => icon(k, 'ic');
const tint = (i) => TINT[i] || '#f2f1f7';
const AZ = { 'ə': 'e', 'ı': 'i', 'ö': 'o', 'ü': 'u', 'ş': 's', 'ç': 'c', 'ğ': 'g', '×': 'x', '²': '2' };
const slugify = (t) => String(t || '').toLowerCase().replace(/[əıöüşçğ×²]/g, (c) => AZ[c]).normalize('NFKD').replace(/[^\x00-\x7f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// product address: /p/12-avtomat-acar-1p-c16-6-ka (the number is what counts; the words help people and search engines)
const ppath = (p) => `/p/${p.id}-${slugify(p.title)}`;
const photo = (title) => { const k = slugify(title); return PHOTOS.has(k) ? `img/p/${k}.webp` : ''; };
const pic = (title, alt = '', eager = false) => { const src = photo(title); return src ? `<img src="${src}" alt="${h(alt)}" width="480" height="480" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">` : ''; };
const thumb = (p, eager) => `<div class="thumb${p.image || photo(p.title) ? ' photo' : ''}" style="--tint:${tint(p.category_icon)}">${p.image ? `<img src="${h(p.image)}" alt="" loading="lazy">` : pic(p.title, p.title, eager) || productArt(p)}</div>`;
const scene = (k, sizes, eager = false) => { const s = SCENES[k]; return s ? `<img class="scene" src="scenes/${k}.webp" srcset="scenes/${k}-s.webp 720w, scenes/${k}.webp 1600w" sizes="${sizes}" alt="${h(s.alt)}" style="object-position:${s.pos || '50% 50%'}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">` : ''; };
const CAT_SCENE = { cable: 'cat-cable', breaker: 'cat-breaker', socket: 'cat-socket', bulb: 'cat-bulb', drill: 'cat-drill', meter: 'cat-meter', solar: 'cat-solar', box: 'cat-box' };
const CAT_PHOTO = { cable: 'Kabel VVG-ng 3×2.5 mm² mis, 100 m', breaker: 'Avtomat açar 3P C32 4.5 kA', socket: 'Rozetka Legrand Valena Life, 2 yerli, antrasit, torpaqlamalı', bulb: 'LED lampa Philips 9 W 3000K E27', drill: 'Şurupovert Makita DDF485', meter: 'Multimetr Fluke 117', solar: 'Günəş paneli Deye M10-550 550 W', box: 'Montaj qutusu Schneider Electric 68 mm, 50 əd' };
const empty = (ico, title, text, action = '') => `<div class="empty"><div class="ico">${icon(ico)}</div><b>${h(title)}</b><div>${text}</div>${action}</div>`;
const AVA = ['#1E5BBA', '#0F2147', '#117A37', '#B45309', '#3B6FD8', '#1E2F56'];
const ava = (name, id = 0) => `<span class="ava" style="background:${AVA[id % AVA.length]}" aria-hidden="true">${h((name || '?').trim()[0])}</span>`;

/* ---------------------------------------------------------------- state */
const clampQty = (n) => Math.max(1, Math.min(999, Math.floor(n) || 1)); // the server takes at most 999 of one product
const S = { me: null, cart: [], pickup: [], lastOrder: {}, cats: [], px: {} };
const MOON = '<span class="mark"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 14.6A8.5 8.5 0 0 1 9.4 3.5a8.5 8.5 0 1 0 11.1 11.1z"/></svg></span>';
try { S.px = JSON.parse(localStorage.getItem('em_px') || '{}') || {}; S.cart = (JSON.parse(localStorage.getItem('em_cart') || '[]') || []).filter((i) => i && Number.isInteger(i.productId) && i.qty > 0).map((i) => ({ productId: i.productId, qty: clampQty(i.qty) })); S.lastOrder = JSON.parse(sessionStorage.getItem('em_orders') || '{}') || {}; S.pickup = JSON.parse(localStorage.getItem('em_pickup') || '[]'); } catch {}
const ids = (k) => { try { return (JSON.parse(localStorage.getItem(k) || '[]') || []).filter(Number.isInteger); } catch { return []; } };
S.fav = ids('em_fav'); S.seen = ids('em_seen');
const keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const favBtn = (id, cls = '') => { const on = S.fav.includes(id); return `<button type="button" class="favb ${cls}" data-fav="${id}" aria-pressed="${on}" aria-label="Seçilmişlərə at">${icon('heart')}</button>`; };
function toggleFav(id) { const on = !S.fav.includes(id); S.fav = on ? [id, ...S.fav].slice(0, 200) : S.fav.filter((x) => x !== id); keep('em_fav', S.fav);
  document.querySelectorAll(`[data-fav="${id}"]`).forEach((b) => b.setAttribute('aria-pressed', String(on))); renderNav(); toast(on ? 'Seçilmişlərə əlavə edildi' : 'Seçilmişlərdən çıxarıldı'); if (current === '/fav' && !on) route(); }
const inCart = (id) => (S.cart.find((i) => i.productId === id) || { qty: 0 }).qty;
const ctlIn = (id, stock) => { const q = inCart(id); return !(stock > 0) ? '<button class="add" disabled><span>Bitib</span></button>' : q ? `<span class="stp"><button type="button" data-step="${id}" data-d="-1" aria-label="Azalt">${icon('minus')}</button><b>${q}</b><button type="button" data-step="${id}" data-d="1" aria-label="Artır" ${q >= Math.min(999, stock) ? 'disabled' : ''}>${icon('plus')}</button></span>` : `<button class="add" data-add="${id}">${icon('cart')}<span>Səbətə at</span></button>`; };
const ctl = (p) => `<div class="cc" data-cc="${p.id}" data-stock="${p.stock}">${ctlIn(p.id, p.stock)}</div>`;
const syncCtl = () => document.querySelectorAll('[data-cc]').forEach((e) => { const v = inCart(+e.dataset.cc); if (e.dataset.q !== String(v)) { e.dataset.q = v; e.innerHTML = ctlIn(+e.dataset.cc, +e.dataset.stock); } });
const saveCart = () => { syncCtl(); try { localStorage.setItem('em_cart', JSON.stringify(S.cart)); localStorage.setItem('em_pickup', JSON.stringify(S.pickup)); } catch {} renderNav(); };
// the order page needs the buyer's phone as proof; it stays in this tab, never in the address (addresses reach statistics and history)
const openOrder = (number, phone) => { S.lastOrder[number] = phone; try { sessionStorage.setItem('em_orders', JSON.stringify(S.lastOrder)); } catch {} go('/order/' + number); };
const savePx = () => { try { localStorage.setItem('em_px', JSON.stringify(S.px)); } catch {} };
const cartCount = () => S.cart.reduce((s, i) => s + i.qty, 0);
function addToCart(productId, qty = 1, from) { const it = S.cart.find((i) => i.productId === productId); if (it) it.qty = clampQty(it.qty + qty); else S.cart.push({ productId, qty: clampQty(qty) }); savePx(); saveCart(); flyToCart(from); toast('Səbətə əlavə edildi'); track('add_to_cart', { currency: 'AZN', items: [{ item_id: String(productId), quantity: qty }] }); }

/* ---------------------------------------------------------------- motion (answers the user's action; off with reduced motion) */
const mm = (q) => (window.matchMedia ? window.matchMedia(q) : { matches: false });
const RM = mm('(prefers-reduced-motion: reduce)');
const visible = (el) => el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
function flyToCart(from) {
  const target = [...document.querySelectorAll('#tabbar a[data-go="/cart"], #nav a[data-go="/cart"]')].find(visible);
  const bump = () => { const b = target && target.querySelector('.badge'); if (b) { b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); } };
  const src = from && (from.querySelector ? from.querySelector('.thumb img, .thumb svg') : null);
  if (RM.matches || !src || !target || !src.animate) return bump();
  const a = src.getBoundingClientRect(), b = target.getBoundingClientRect(); if (!a.width) return bump();
  const c = src.cloneNode(true); c.classList.add('fly'); Object.assign(c.style, { left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px', margin: 0 });
  document.body.appendChild(c);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2), s = Math.max(0.12, 28 / a.width);
  c.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${dx * 0.55}px,${dy * 0.55 - 90}px) scale(${(1 + s) / 2}) rotate(-8deg)`, opacity: 1, offset: 0.55 }, { transform: `translate(${dx}px,${dy}px) scale(${s})`, opacity: 0.35 }],
    { duration: 720, easing: 'cubic-bezier(.45,0,.2,1)' }).onfinish = () => { c.remove(); bump(); };
}
function countUp(root) { if (RM.matches) return; root.querySelectorAll('[data-count]').forEach((el) => { const n = +el.dataset.count, t0 = performance.now(), dur = 1100; const step = (t) => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = Math.round(n * e); if (k < 1) requestAnimationFrame(step); }; el.textContent = '0'; requestAnimationFrame(step); }); }
function heroMotion() { const t = $('.trust'); if (t && !S.introDone) { S.introDone = true; countUp(t); } }
// Home hero: a scroll-snap track (native swipe on phones), dots and arrows, auto-advance that stops for hover, focus, touch and reduced motion.
function carousel() {
  const root = $('#hero'), track = $('#track'); if (!track) return;
  const slides = [...track.children], dots = [...root.querySelectorAll('.dots button')];
  let i = 0, timer = 0, held = false;
  const show = (n, smooth = true) => { i = (n + slides.length) % slides.length; track.scrollTo({ left: slides[i].offsetLeft, behavior: smooth && !RM.matches ? 'smooth' : 'auto' }); };
  const mark = () => { const n = Math.round(track.scrollLeft / Math.max(1, track.clientWidth)); i = Math.min(slides.length - 1, Math.max(0, n)); dots.forEach((d, k) => d.toggleAttribute('aria-current', k === i)); slides.forEach((sl, k) => sl.toggleAttribute('inert', k !== i)); };
  let raf = 0; track.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(mark); }, { passive: true });
  dots.forEach((d) => d.onclick = () => { held = true; show(+d.dataset.i); });
  root.querySelectorAll('.cbtn').forEach((b) => b.onclick = () => { held = true; show(i + +b.dataset.dir); });
  const stop = () => { clearInterval(timer); timer = 0; }, start = () => { if (!RM.matches && !held && !timer) timer = setInterval(() => { if (!document.hidden && root.isConnected) show(i + 1); else if (!root.isConnected) stop(); }, 6500); };
  root.addEventListener('pointerenter', stop); root.addEventListener('pointerleave', start); root.addEventListener('focusin', stop); root.addEventListener('touchstart', () => { held = true; stop(); }, { passive: true });
  mark(); start();
}
function galleryZoom() {
  const t = $('.gallery .thumb.photo'); if (!t || !mm('(hover: hover) and (pointer: fine)').matches) return; const img = t.querySelector('img');
  t.addEventListener('pointermove', (e) => { const r = t.getBoundingClientRect(); img.style.transformOrigin = `${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`; t.classList.add('zoom'); });
  t.addEventListener('pointerleave', () => t.classList.remove('zoom'));
}
/* 360° viewer: the product's own three.js model, loaded only when the buyer asks for it */
// 360°: the original sample products use their hand-tuned model; any other product gets one made from its specs
const job3d = (p) => (!p.image && PHOTOS.has(slugify(p.title)) ? slugify(p.title) : autoJob(p));
const can3d = (p) => !!job3d(p) && webgl();
function webgl() { if (S.gl !== undefined) return S.gl; try { const c = document.createElement('canvas'); const gl = c.getContext('webgl2') || c.getContext('webgl'); S.gl = !!gl; gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { S.gl = false; } return S.gl; }
function setup3d(p) {
  const g = $('.gallery'), bar = $('.gview', g); if (!g || !bar) return;
  let stage = null, v = null;
  const set = (mode) => { bar.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === mode))); g.classList.toggle('is3d', mode === '3d'); };
  const close = () => { if (v) v.dispose(); v = S.v3d = null; if (stage) stage.remove(); stage = null; g.classList.remove('full'); document.body.classList.remove('v3d-lock'); set('photo'); };
  const open = async () => {
    if (stage) return; set('3d');
    stage = document.createElement('div'); stage.className = 'v3d loading';
    stage.innerHTML = `<div class="v3d-load"><span class="spin"></span>3D model hazırlanır</div>
      <div class="v3d-hint">${ic('orbit')}<span>${mm('(pointer: coarse)').matches ? 'Barmaqla fırladın, iki barmaqla yaxınlaşdırın' : 'Siçanla fırladın, təkərlə yaxınlaşdırın'}</span></div>
      <div class="v3d-tools"><button type="button" data-a="in" aria-label="Yaxınlaşdır">${ic('plus')}</button><button type="button" data-a="out" aria-label="Uzaqlaşdır">${ic('minus')}</button><button type="button" data-a="spin" aria-label="Fırlanmanı dayandır">${ic('pause')}</button><button type="button" data-a="reset" aria-label="Başlanğıc görünüş">${ic('home')}</button><button type="button" data-a="full" aria-label="Tam ekran">${ic('expand')}</button></div>`;
    const t = $('.thumb', g); t.after(stage);
    try {
      const mod = await import('./3d/viewer.js');
      if (!stage) return; v = S.v3d = mod.mount(stage, job3d(p), { reduceMotion: RM.matches });
      stage.classList.remove('loading');
      if (RM.matches) { const sb = $('[data-a="spin"]', stage); sb.innerHTML = ic('play'); sb.setAttribute('aria-label', 'Fırlat'); }
      stage.addEventListener('pointerdown', () => stage.classList.add('touched'), { once: true });
    } catch (e) { console.warn('3d', e); if (stage) { stage.classList.remove('loading'); stage.classList.add('failed'); $('.v3d-load', stage).textContent = '3D baxış bu cihazda açılmadı'; } }
    stage.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (!b || !v) return; const a = b.dataset.a;
      if (a === 'in') v.zoom(0.8); else if (a === 'out') v.zoom(1.25); else if (a === 'reset') v.reset();
      else if (a === 'spin') { const on = v.toggleSpin(); b.innerHTML = ic(on ? 'pause' : 'play'); b.setAttribute('aria-label', on ? 'Fırlanmanı dayandır' : 'Fırlat'); }
      else if (a === 'full') { const f = g.classList.toggle('full'); document.body.classList.toggle('v3d-lock', f); b.innerHTML = ic(f ? 'shrink' : 'expand'); b.setAttribute('aria-label', f ? 'Tam ekrandan çıx' : 'Tam ekran'); } });
  };
  bar.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; b.dataset.v === '3d' ? open() : close(); });
  const esc = (e) => { if (e.key === 'Escape' && g.classList.contains('full')) $('[data-a="full"]', g)?.click(); if (!g.isConnected) document.removeEventListener('keydown', esc); };
  document.addEventListener('keydown', esc);
}
async function loadMe() { S.me = await api('GET', '/me').catch(() => ({ user: null })); renderNav(); }

/* ---------------------------------------------------------------- router */
let current = '/';
function go(path, src) { current = path; closeMenus(); if (!EMBED && location.pathname + location.search !== path) history.pushState(null, '', path); transition(() => route().then(() => window.scrollTo(0, 0)), src); }
window.lmGo = go;
function transition(update, src) {
  if (!document.startViewTransition || RM.matches || S.v3d) return update(); // a live WebGL canvas can stall the page snapshot
  const img = src && src.closest && src.closest('.prod') && src.closest('.prod').querySelector('.thumb img');
  if (img) img.style.viewTransitionName = 'pimg'; S.vtShared = !!img;
  const vt = document.startViewTransition(update); vt.finished.finally(() => { if (img) img.style.viewTransitionName = ''; const g = $('.gallery .thumb img'); if (g) g.style.viewTransitionName = ''; S.vtShared = false; });
}
window.addEventListener('popstate', () => { current = location.pathname + location.search; transition(() => route()); });
document.addEventListener('click', (e) => {
  const fv = e.target.closest('[data-fav]'); if (fv) { e.preventDefault(); e.stopPropagation(); toggleFav(+fv.dataset.fav); return; }
  const add = e.target.closest('[data-add]'); if (add) { e.preventDefault(); e.stopPropagation(); addToCart(+add.dataset.add, 1, add.closest('.prod')); return; }
  const step = e.target.closest('[data-step]'); if (step) { e.preventDefault(); const id = +step.dataset.step, it = S.cart.find((i) => i.productId === id); if (it) { const n = it.qty + +step.dataset.d; if (n < 1) S.cart = S.cart.filter((i) => i !== it); else it.qty = clampQty(n); saveCart(); } return; }
  const a = e.target.closest('[data-go]'); if (a) { e.preventDefault(); if (a.closest('#facets.open')) S.keepSheet = true; go(a.dataset.go, a); }
  else { const l = e.target.closest('a[href^="/"]'); if (l && !l.target && !l.hasAttribute('download') && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && !/\.\w+$/.test(l.pathname)) { e.preventDefault(); go(l.pathname + l.search, l); } }
});
$('#searchForm').addEventListener('submit', (e) => { e.preventDefault(); $('#q').blur(); closeMenus(); go((S.scope && $('#q').value.trim() ? '/c/' + S.scope : '/s') + '?q=' + encodeURIComponent($('#q').value.trim())); });
/* category menu and search suggestions */
function closeMenus() { const m = $('#mega'), g = $('#sugg'); if (m && !m.hidden) { m.hidden = true; $('.catbtn').setAttribute('aria-expanded', 'false'); document.body.classList.remove('menu-on'); } if (g) g.hidden = true; }
function openMega() {
  const m = $('#mega'); if (!m || !S.cats.length) return go('/s');
  if (!m.hidden) return closeMenus();
  closeMenus(); m.innerHTML = `<div class="wrap">${S.cats.map((c) => `<a href="/c/${c.slug}" data-go="/c/${c.slug}">${C ? pic(CAT_PHOTO[c.icon] || '') || icon(c.icon) : icon(c.icon)}<span><b>${h(c.name)}</b><small>${(MENU[c.icon] || []).join(', ')}</small></span></a>`).join('')}</div>`;
  m.hidden = false; $('.catbtn').setAttribute('aria-expanded', 'true'); document.body.classList.add('menu-on');
}
const MENU = { cable: ['VVG-ng', 'NYM', 'PVS'], breaker: ['Avtomat açar', 'UZO', 'Paylayıcı qutu'], socket: ['Rozetka', 'Açar', 'IP44'], bulb: ['E27', 'E14', 'GU10', 'LED panel'], drill: ['Drel', 'Perforator', 'Bolqarka'], meter: ['Multimetr', 'Ampermetr'], solar: ['Panel', 'İnvertor', 'Akkumulyator'], box: ['Montaj qutusu', 'Boru', 'Klemma'] };
$('.catbtn').addEventListener('click', (e) => { if (!mm('(min-width:960px)').matches) return; e.preventDefault(); e.stopPropagation(); openMega(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenus(); });
document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#mega,.catbtn,.search')) closeMenus(); });
{ let t = 0, seq = 0; const q = $('#q'), g = $('#sugg'); q.addEventListener('focus', () => { if (!$('#mega').hidden) closeMenus(); });
  const run = async () => { const v = q.value.trim(), my = ++seq; if (v.length < 2) { g.hidden = true; return; }
    let d = await api('GET', '/catalog/products' + qs({ q: v, category: S.scope })).catch(() => null), sc = S.scope; if (d && !d.total && sc) { sc = ''; d = await api('GET', '/catalog/products' + qs({ q: v })).catch(() => null); } if (!d || my !== seq || document.activeElement !== q) return;
    const by = {}; d.items.forEach((p) => { (by[p.category_slug] = by[p.category_slug] || [p.category_name, 0])[1]++; });
    g.innerHTML = d.total ? `${d.items.slice(0, 5).map((p) => `<a href="${ppath(p)}" data-go="${ppath(p)}">${thumb(p)}<span><b>${h(p.title)}</b><small>${specChips(p).map((x) => `<i>${h(x)}</i>`).join('')}</small></span><span class="price">${azn(p.price_qepik)}</span></a>`).join('')}
      <div class="sgf">${Object.entries(by).slice(0, 3).map(([s, [n, c]]) => `<a class="chip" href="/c/${s}?q=${encodeURIComponent(v)}" data-go="/c/${s}?q=${encodeURIComponent(v)}"><span>${h(n)}</span> <span class="cnt">${c}</span></a>`).join('')}<a class="allr" href="${sc ? '/c/' + sc : '/s'}?q=${encodeURIComponent(v)}" data-go="${sc ? '/c/' + sc : '/s'}?q=${encodeURIComponent(v)}">Bütün nəticələr (${d.total})</a></div>`
      : '<p class="muted">Heç nə tapılmadı. Ölçünü və ya brendi yazın, məsələn: avtomat 16A.</p>';
    g.hidden = false; };
  q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(run, 160); }); q.addEventListener('focus', () => { if (q.value.trim().length > 1) run(); }); }
const ROUTES = [];
const on = (pattern, fn) => ROUTES.push([new RegExp('^' + pattern.replace(/:(\w+)/g, '([^/?]+)') + '(?:\\?.*)?$'), fn]);
const SKELETON = '<div class="sk" style="width:40%;height:34px"></div><div class="sk" style="width:65%"></div><div class="sk-grid" style="margin-top:18px"><i></i><i></i><i></i><i></i></div>';
/* per-page title, description and canonical address (search engines and link previews) */
const DEF_DESC = 'Lucemoon: elektrik malları marketpleysi. Kabel, avtomat, rozetka, işıqlandırma, alətlər və günəş enerjisi bir neçə mağazadan bir səbətlə.';
function meta(name, attr = 'name') { let m = document.head.querySelector(`meta[${attr}="${name}"]`); if (!m) { m = document.createElement('meta'); m.setAttribute(attr, name); document.head.append(m); } return m; }
function setMeta(title, desc = DEF_DESC, path = current) {
  S.metaSet = true; setTitle(title);
  meta('description').content = desc; meta('og:title', 'property').content = title; meta('og:description', 'property').content = desc;
  let c = document.head.querySelector('link[rel=canonical]'); if (!c) { c = document.createElement('link'); c.rel = 'canonical'; document.head.append(c); }
  c.href = location.origin + path.split('?')[0].replace(/^\/s$/, '/s');
}
// only the public shop pages belong in search results
const PUBLIC_PATH = /^\/(?:$|(?:s|sell|about|delivery|returns|contact|offer|privacy)$|(?:c|p|store)\/)/;
const robots = (ok) => { meta('robots').content = ok ? 'index,follow' : 'noindex'; };
async function route() {
  document.body.dataset.page = current.split(/[/?]/)[1] || 'home';
  S.metaSet = false; robots(PUBLIC_PATH.test(current.split('?')[0]));
  const q = Object.fromEntries(new URLSearchParams(current.split('?')[1] || ''));
  if (S.v3d) { S.v3d.dispose(); S.v3d = null; } document.body.classList.remove('v3d-lock');
  renderTabbar(); renderCatbar();
  if (!current.startsWith('/s')) $('#q').value = C && current.startsWith('/c/') ? q.q || '' : '';
  scopeSearch();
  const sk = setTimeout(() => { view.innerHTML = SKELETON; }, 150); // only show the skeleton when loading is noticeable
  for (const [re, fn] of ROUTES) {
    const m = current.match(re);
    if (m) {
      try { await fn(q, ...m.slice(1).map(decodeURIComponent)); }
      catch (e) { robots(false); view.innerHTML = `<div class="banner bad">${h(e.message)}</div>`; if (e.status === 401) { await loadMe(); go(loginFor(e.body && e.body.portal) + '?next=' + encodeURIComponent(current)); } }
      clearTimeout(sk); if (S.vtShared) { const g = $('.gallery .thumb img'); if (g) g.style.viewTransitionName = 'pimg'; }
      if (!S.metaSet) { const t = (view.querySelector('h1') || {}).textContent; setMeta(current === '/' || !t ? 'Lucemoon: elektrik malları marketpleysi' : t.trim() + ' | Lucemoon'); }
      heroMotion(); galleryZoom(); pageview();
      if (!document.startViewTransition || RM.matches) { view.classList.remove('reveal'); void view.offsetWidth; view.classList.add('reveal'); } return;
    }
  }
  clearTimeout(sk); robots(false); setMeta('Səhifə tapılmadı | Lucemoon'); view.innerHTML = empty('search', 'Səhifə tapılmadı', 'Ünvanı yoxlayın və ya ana səhifəyə qayıdın.', '<a class="btn" href="/" data-go="/">Ana səhifə</a>');
}
const portal = () => (S.me && S.me.user ? S.me.user.portal : null);
const loginFor = (p) => (p === 'admin' ? '/admin/login' : p === 'seller' ? '/seller/login' : '/login');
const HOME = { buyer: '/account', seller: '/seller', admin: '/admin' };
const cabinetPath = () => HOME[portal()] || '/login';
function renderNav() {
  const u = S.me && S.me.user; const n = cartCount();
  const side = portal() === 'admin' ? ['/admin', 'shield', 'Admin paneli'] : portal() === 'seller' ? ['/seller', 'store', 'Satıcı kabineti'] : ['/sell', 'store', 'Satıcı ol'];
  const nf = S.fav.length, put = portal() === 'seller' ? '/seller/products/new' : '/sell';
  $('#nav').innerHTML = [
    C ? `<a class="favl" href="/fav" data-go="/fav" aria-label="Seçilmişlər, ${nf} məhsul">${icon('heart')}<span class="lbl">Seçilmişlər</span>${nf ? `<span class="badge">${nf}</span>` : ''}</a>` : '',
    C && portal() !== 'admin' ? `<a class="putl" href="${put}" data-go="${put}">${icon('plus')}<span class="lbl">Mal yerləşdir</span></a>` : `<a class="slink" href="${side[0]}" data-go="${side[0]}">${icon(side[1])}<span class="lbl">${side[2]}</span></a>`,
    `<a class="cartpill" href="/cart" data-go="/cart" aria-label="Səbət, ${n} məhsul">${icon('cart')}<span class="lbl">Səbət</span>${n ? `<span class="badge">${n}</span>` : ''}</a>`,
    u ? `<a class="me" href="${cabinetPath()}" data-go="${cabinetPath()}" aria-label="Hesabım: ${h(u.name)}">${h((u.name || '?').trim()[0])}${S.me.unread ? `<span class="badge">${S.me.unread}</span>` : ''}</a><button id="logout" class="iconb" aria-label="Çıxış" title="Çıxış">${icon('logout')}</button>`
      : `<a class="login" href="/login" data-go="/login">${icon('user')}<span class="lbl">Daxil ol</span></a>`
  ].join('');
  const lo = $('#logout'); if (lo) lo.onclick = logout;
  const fa = $('#facc'); // footer: signed in, show the account and sign-out instead of sign-in and sign-up
  if (fa) { fa.innerHTML = '<h4>Hesab</h4>' + (u ? `<a href="${cabinetPath()}" data-go="${cabinetPath()}">Hesabım</a><a href="/" data-logout-foot>Çıxış</a>` : '<a href="/login" data-go="/login">Daxil ol</a><a href="/register" data-go="/register">Qeydiyyat</a>');
    const fl = fa.querySelector('[data-logout-foot]'); if (fl) fl.onclick = (e) => { e.preventDefault(); e.stopPropagation(); logout(); }; }
  renderTabbar();
}
function renderTabbar() {
  const n = cartCount(); const cab = cabinetPath(); const path = current.split('?')[0];
  const u = S.me && S.me.user; const orders = portal() === 'buyer' ? '/account' : '/track';
  const prof = [cab, portal() === 'admin' ? 'shield' : portal() === 'seller' ? 'store' : 'user', portal() === 'admin' ? 'Admin' : portal() === 'seller' ? 'Mağazam' : 'Profil', /^\/(seller|admin|login|register|sell|account|track|order)/.test(path)];
  const items = C ? [['/', 'home', 'Ana səhifə', path === '/'], ['/s', 'grid', 'Kataloq', /^\/(s|c|p|store)\b/.test(path)], ['/cart', 'cart', 'Səbət', /^\/(cart|checkout|pay)/.test(path)], ['/fav', 'heart', 'Seçilmişlər', path === '/fav'], prof] : [['/', 'home', 'Ana səhifə', path === '/'], ['/s', 'grid', 'Kataloq', /^\/(s|c|p|store)\b/.test(path)], ['/cart', 'cart', 'Səbət', /^\/(cart|checkout|pay)/.test(path)],
    [orders, 'box', 'Sifarişlər', /^\/(track|order)/.test(path) || (path === '/account')],
    [cab, portal() === 'admin' ? 'shield' : portal() === 'seller' ? 'store' : 'user', portal() === 'admin' ? 'Admin' : portal() === 'seller' ? 'Mağazam' : 'Profil', /^\/(seller|admin|login|register|sell|account\/)/.test(path)]];
  $('#tabbar').innerHTML = items.map(([p, i, l, on], k) => `<a href="${p}" data-go="${p}" class="${on ? 'on' : ''}" ${on ? 'aria-current="page"' : ''}>${C && k === 2 ? `<span class="tc">${icon(i)}</span>` : icon(i)}${k === 2 && n ? `<span class="badge">${n}</span>` : C && k === 3 && S.fav.length ? `<span class="badge">${S.fav.length}</span>` : ''}${l}</a>`).join('');
  const fab = $('#cartfab'); if (!fab) return;
  const show = !C && n > 0 && !/^\/(cart|checkout|pay|order|seller|admin|login|register|account|track|sell)/.test(path);
  fab.hidden = !show;
  if (show) { const t = cartTotal(); fab.innerHTML = `<span class="fi">${icon('cart')}</span><span class="ft"><b>${n} məhsul</b>${cartKnown() && t ? ` • ${azn(t)}` : ''}</span><span class="fg">Səbətə keç ${ic('arrow')}</span>`; }
  document.body.classList.toggle('has-fab', show);
}
// Bazar: inside a category the search box looks in that category first
function scopeSearch() { const m = C && current.match(/^\/c\/([^?]+)/), c = m && S.cats.find((x) => x.slug === m[1]); S.scope = c ? c.slug : ''; $('#q').placeholder = c ? `${short(c)}: axtar` : 'Məsələn: avtomat 16A, kabel 3x2.5'; }
const short = (c) => c.name.split(' və ')[0];
function renderCatbar() {
  const box = $('#catbar .wrap'); if (!box || !S.cats.length) return;
  const cur = (current.match(/^\/c\/([^?]+)/) || [])[1];
  box.innerHTML = S.cats.map((c) => `<a href="/c/${c.slug}" data-go="/c/${c.slug}" class="${c.slug === cur ? 'on' : ''}"><span>${icon(c.icon)}</span>${h(c.name.split(' və ')[0])}</a>`).join('');
}
const STATUS = { pending_payment: ['Ödəniş gözlənilir', 'warn'], placed: ['Yeni (qapıda ödəniş)', 'mid'], paid: ['Ödənilib, yeni', 'mid'], accepted: ['Qəbul edilib', 'mid'], packed: ['Qablaşdırılıb', 'mid'],
  shipped: ['Göndərilib', 'mid'], delivered: ['Çatdırılıb', 'ok'], completed: ['Tamamlanıb', 'ok'], rejected: ['İmtina edilib', 'bad'], cancelled: ['Ləğv edilib', 'bad'],
  confirmed: ['Təsdiqlənib', 'mid'], processing: ['İcradadır', 'mid'], pending: ['Yoxlamada', 'warn'], approved: ['Təsdiqlənib', 'ok'], suspended: ['Dayandırılıb', 'bad'], draft: ['Qaralama', 'warn'], archived: ['Arxivdə', 'warn'],
  succeeded: ['Ödənilib', 'ok'], failed: ['Uğursuz', 'bad'], refunded: ['Geri qaytarılıb', 'warn'], partially_refunded: ['Qismən qaytarılıb', 'warn'] };
const st = (s) => { const [t, c] = STATUS[s] || [s, 'mid']; return `<span class="st ${c}">${h(t)}</span>`; };
const ACT = { accepted: 'Qəbul et', rejected: 'İmtina et', packed: 'Qablaşdırıldı', shipped: 'Göndərildi', delivered: 'Çatdırıldı', completed: 'Tamamla', cancelled: 'Ləğv et' };

/* ---------------------------------------------------------------- shared pieces */
const off = (p) => p.compare_at_qepik > p.price_qepik ? Math.round((1 - p.price_qepik / p.compare_at_qepik) * 100) : 0;
const stockMeta = (p) => p.stock > 0 ? (p.stock <= 5 ? `<i class="dot low"></i>son ${p.stock} ədəd` : '<i class="dot"></i>stokda') : '<i class="dot out"></i>stokda yoxdur';
const SPEC = { section: (v) => v + ' mm²', cores: (v) => v + ' damar', length: (v) => v + ' m', current: (v) => v + ' A', poles: (v) => v + 'P', kA: (v) => v + ' kA', curve: (v) => 'Tip ' + v,
  modules: (v) => v + ' modul', power: (v) => v + ' W', kelvin: (v) => v + 'K', base: (v) => (v === 'Yoxdur' ? '' : v), ip: (v) => v, gangs: (v) => v + ' yerli', battery_v: (v) => v + ' V',
  max_v: (v) => v + ' V', cat: (v) => v, voltage: (v) => v + ' V', capacity: (v) => v + ' Ah', size: (v) => v + ' mm', pack: (v) => v + ' əd', material: (v) => v };
const specChips = (p, n = 3) => { const a = p.attrs || {}; return Object.keys(SPEC).filter((k) => a[k] !== undefined && a[k] !== null && a[k] !== '' && a[k] !== false).map((k) => SPEC[k](a[k])).filter(Boolean).slice(0, n); };
const remember = (p) => { if (p && p.id && p.price_qepik) S.px[p.id] = p.price_qepik; };
const cartTotal = () => S.cart.reduce((s, i) => s + (S.px[i.productId] || 0) * i.qty, 0);
const cartKnown = () => S.cart.every((i) => S.px[i.productId]);
// one span per sentence, so each sentence can be translated on its own
const sentences = (t) => String(t || '').split(/(?<=[.!?])\s+/).map((x) => `<span>${h(x)}</span>`).join(' ');
const card = (p) => { remember(p); const d = off(p); const v3 = can3d(p); const sp = specChips(p); return `<article class="prod"><div class="pimg">${d ? `<span class="disc">−${d}%</span>` : ''}${v3 ? `<span class="chip3d" title="360° baxış var">${ic('cube')}360°</span>` : ''}${thumb(p)}</div>
  <div class="pbody"><div class="prow"><span class="price">${azn(p.price_qepik)}</span>${d ? `<span class="old">${azn(p.compare_at_qepik)}</span>` : ''}</div>
  <a class="ptitle" href="${ppath(p)}" data-go="${ppath(p)}">${h(p.title)}</a>
  ${sp.length ? `<div class="sline">${sp.map((s) => `<span>${h(s)}</span>`).join('')}</div>` : ''}
  <span class="meta"><a class="seller" href="/store/${p.seller_slug}" data-go="/store/${p.seller_slug}">${h(p.seller_name)}</a>${p.seller_rating ? `<span class="rt">${icon('star')}${(+p.seller_rating).toFixed(1)}</span>` : ''}</span>
  ${p.stock > 0 && p.stock <= 5 ? `<span class="low">${stockMeta(p)}</span>` : ''}${ctl(p)}</div></article>`; };
// Bazar card: picture, price, name, sizes, store. Heart and cart sit on the picture, so two rows fit a phone screen
const cardC = (p) => { remember(p); const d = off(p), sp = specChips(p); return `<article class="prod pc${p.stock > 0 ? '' : ' gone'}"><div class="pimg">${thumb(p)}${d ? `<span class="disc">−${d}%</span>` : ''}${S.seen.includes(p.id) ? '<span class="seen">Baxmısan</span>' : ''}${favBtn(p.id)}${p.stock > 0 ? ctl(p) : '<span class="outl">Bitib</span>'}</div>
  <div class="pbody"><div class="prow"><span class="price">${azn(p.price_qepik)}</span>${d ? `<span class="old">${azn(p.compare_at_qepik)}</span>` : ''}</div>
  <a class="ptitle" href="${ppath(p)}" data-go="${ppath(p)}">${h(p.title)}</a>${sp.length ? `<div class="sline">${sp.map((x) => `<span>${h(x)}</span>`).join('')}</div>` : ''}
  <span class="meta"><a class="seller" href="/store/${p.seller_slug}" data-go="/store/${p.seller_slug}">${h(p.seller_name)}</a>${p.seller_rating ? `<span class="rt">${icon('star')}${(+p.seller_rating).toFixed(1)}</span>` : ''}</span></div></article>`; };
const grid = (items) => C ? `<div class="grid gc">${items.map(cardC).join('')}</div>` : `<div class="grid">${items.map(card).join('')}</div>`;
// list view: the technical values stand in columns, so sizes compare line by line
function rows(items, defs) {
  const cols = (defs || []).filter((a) => SPEC[a.key] && items.some((p) => p.attrs && p.attrs[a.key] != null && p.attrs[a.key] !== '')).slice(0, 4);
  return `<div class="rows" style="--n:${cols.length || 1}"><div class="rh" aria-hidden="true"><span></span><span>Məhsul</span>${cols.length ? cols.map((c) => `<span>${h(c.label)}</span>`).join('') : '<span>Göstəricilər</span>'}<span class="r">Qiymət</span><span></span></div>
  ${items.map((p) => { remember(p); const d = off(p), a = p.attrs || {}; return `<article class="prod rw">${thumb(p)}<div class="rn"><a class="ptitle" href="${ppath(p)}" data-go="${ppath(p)}">${h(p.title)}</a><span class="meta"><span>${h(p.brand_name || '')}</span><a class="seller" href="/store/${p.seller_slug}" data-go="/store/${p.seller_slug}">${h(p.seller_name)}</a></span></div>
    ${cols.length ? cols.map((c) => `<span class="rv" data-l="${h(c.label)}">${a[c.key] != null && a[c.key] !== '' ? h(SPEC[c.key](a[c.key]) || '–') : '–'}</span>`).join('') : `<span class="rv sline">${specChips(p).map((s) => `<span>${h(s)}</span>`).join('')}</span>`}
    <div class="rp"><span class="price">${azn(p.price_qepik)}</span>${d ? `<span class="old">${azn(p.compare_at_qepik)}</span>` : ''}</div>${ctl(p)}</article>`; }).join('')}</div>`;
}
const viewMode = () => { try { return localStorage.getItem('em_view' + (EMBED ? DIR : '')) || (DIR === 'b' ? 'list' : 'grid'); } catch { return DIR === 'b' ? 'list' : 'grid'; } };
const crumbs = (...parts) => `<nav class="crumbs" aria-label="Yol"><a href="/" data-go="/">Ana səhifə</a>${parts.map(([l, p]) => '<span class="sep" aria-hidden="true">/</span>' + (p ? `<a href="${p}" data-go="${p}">${h(l)}</a>` : `<span>${h(l)}</span>`)).join('')}</nav>`;
const stars = (r) => `<span class="stars" aria-label="Reytinq ${r.toFixed(1)}">${icon('star')} ${r.toFixed(1)}</span>`;
/* ---------------------------------------------------------------- storefront */
on('/', async () => {
  const d = await api('GET', '/catalog/home');
  if (!S.cats.length) { S.cats = d.categories; renderCatbar(); }
  const total = d.categories.reduce((s, c) => s + c.count, 0);
  const cat = (ico) => d.categories.find((c) => c.icon === ico) || {};
  const to = (ico) => { const c = cat(ico); return c.slug ? '/c/' + c.slug : '/s'; };
  const lnk = (path, cls, inner, label = '') => `<a class="${cls}" href="${path}" data-go="${path}"${label ? ` aria-label="${h(label)}"` : ''}>${inner}</a>`;
  const withPic = (list) => [...list].sort((a, b) => (photo(b.title) ? 1 : 0) - (photo(a.title) ? 1 : 0));
  const load = (ico) => cat(ico).slug ? api('GET', '/catalog/products' + qs({ category: cat(ico).slug })).then((r) => withPic(r.items)).catch(() => []) : Promise.resolve([]);
  const [sol, met, drl] = await Promise.all([load('solar'), load('meter'), load('drill')]);
  const mini = (p) => { remember(p); return lnk(ppath(p), 'mini', `${thumb(p)}<span class="mi"><b>${h(p.title)}</b><span class="price">${azn(p.price_qepik)}</span></span>`); };
  const [brk, cab, blb, sck] = await Promise.all(['breaker', 'cable', 'bulb', 'socket'].map((k) => cat(k).slug ? api('GET', '/catalog/products' + qs({ category: cat(k).slug })).catch(() => null) : null));
  const FIND = [['breaker', brk, 'current', 'Avtomat', 'Neçə amper?'], ['cable', cab, 'section', 'Kabel', 'Hansı en kəsiyi?'], ['bulb', blb, 'base', 'Lampa', 'Hansı patron?'], ['socket', sck, 'color', 'Rozetka və açar', 'Hansı rəng?']]
    .map(([k, r, key, label, ask]) => { const f = r && r.facets.find((x) => x.key === key); return f && { k, label, ask, slug: cat(k).slug, vals: f.values.filter((v) => v.value !== 'Yoxdur').map((v) => [SPEC[key] ? SPEC[key](v.value) : v.value, `/c/${cat(k).slug}?${f.param}=${encodeURIComponent(v.value)}`, v.count]) }; }).filter(Boolean);
  const finder = `<section class="find" aria-label="Ölçüyə görə tap"><div class="ftabs" role="tablist">${FIND.map((f, i) => `<button type="button" role="tab" data-f="${i}" aria-selected="${i === 0}">${icon(f.k)}<span>${f.label}</span></button>`).join('')}</div>
    ${FIND.map((f, i) => `<div class="fpane" role="tabpanel" data-p="${i}" ${i ? 'hidden' : ''}><b>${f.ask}</b><div class="fv">${f.vals.map(([l, p, n]) => lnk(p, 'fz', `${h(l)}<small>${n}</small>`)).join('')}</div></div>`).join('')}</section>`;
  const POS = { cable: '78% 30%', breaker: '45% 22%', socket: '97% 50%', bulb: '50% 78%', drill: '55% 30%', meter: '30% 40%', solar: '50% 50%', box: '50% 58%' }, ZOOM = { socket: 2.1, box: 1.7, breaker: 1.15 };
  const tile = (c) => { const im = scene(CAT_SCENE[c.icon], '(min-width:960px) 160px, 46vw'); return lnk('/c/' + c.slug, 'ctile', `<span class="cph" style="--pos:${POS[c.icon] || '50% 50%'};--z:${ZOOM[c.icon] || 1}">${im || pic(CAT_PHOTO[c.icon] || '')}</span><b>${h(c.name)}</b><small>${c.count} məhsul</small>`); };
  const band = (sc, title, text, path, btn, items, cls = '') => `<section class="band ${cls}">${scene(sc, '(min-width:960px) 620px, 100vw')}<div class="bt"><h2>${h(title)}</h2><p>${h(text)}</p>${lnk(path, 'btn light', btn)}</div>${items.length ? `<div class="bi">${items.map(mini).join('')}</div>` : ''}</section>`;
  const perks = `<ul class="pline"><li>${ic('shield')}VÖEN-i yoxlanmış mağazalar</li><li>${ic('cart')}Bir neçə mağaza, bir səbət</li><li>${ic('card')}Kart və ya qapıda nağd</li><li>${ic('truck')}Çatdırılma və ya özün götür</li></ul>`;
  const secH = (t, path, l) => `<div class="sec"><h2>${t}</h2>${lnk(path, '', l + ' ' + ic('arrow'))}</div>`;
  const tail = `<section class="sellin">${scene('sell-hero', '(min-width:960px) 50vw, 100vw')}<div><h2>Elektrik malları satırsan?</h2><p>Mağazanı aç, məhsullarını yerləşdir, sifarişləri bir paneldən idarə et. Komissiya yalnız satışdan tutulur.</p>${lnk('/sell', 'btn buy', 'Mağaza aç')}</div></section>
    ${secH('Mağazalar', '/s', 'Bütün məhsullar')}<div class="stores">${d.sellers.map((s) => lnk('/store/' + s.slug, 'sto', `${ava(s.store_name, s.id)}<span><b>${h(s.store_name)}</b><span class="verified">${icon('check')} Yoxlanılıb</span></span>${stars(s.rating)}`)).join('')}</div>`;
  if (C) {
    const all = (await api('GET', '/catalog/products').catch(() => ({ items: [] }))).items, by = {}; all.forEach((p) => (by[p.category_slug] = by[p.category_slug] || []).push(p));
    const feed = [], hot = new Set(d.featured.slice(0, 5).map((p) => p.id)); for (let i = 0, more = true; more; i++) { more = false; for (const k in by) if (by[k][i]) { more = true; if (!hot.has(by[k][i].id)) feed.push(by[k][i]); } } // one from each category in turn
    let n = 20; const btn = () => (n < feed.length ? '<div class="actions" style="justify-content:center"><button type="button" class="btn soft" id="fmore">Daha çox göstər</button></div>' : '');
    view.innerHTML = `<h1 class="vh">Lucemoon: elektrik malları</h1><nav class="cats13" aria-label="Kateqoriyalar">${lnk('/s', 'c13 all', `<span class="cp">${icon('grid')}</span><b>Kataloq</b>`)}${d.categories.map((c) => lnk('/c/' + c.slug, 'c13', `<span class="cp">${pic(CAT_PHOTO[c.icon] || '', '', true) || icon(c.icon)}</span><b>${h(short(c))}</b>`)).join('')}</nav>
      <div class="slim">${finder}</div>
      ${secH('Endirimdə olanlar', '/s', 'Hamısı')}<div class="hot13">${grid(d.featured.slice(0, 5))}</div>
      ${secH('Bütün mallar', '/s', 'Kataloqa keç')}<div id="feed">${grid(feed.slice(0, n))}</div><div id="fm">${btn()}</div>
      <div class="two">${band('hero-solar', 'Evinə günəş enerjisi', 'Panel, invertor və akkumulyator rəsmi zəmanətlə.', to('solar'), 'Günəş enerjisinə bax', [])}${band('hero-light', 'İşıqlandırma', 'Lampa, panel və projektorlar.', to('bulb'), 'İşıqlara bax', [])}</div>${tail}`;
    $('#fm').onclick = (e) => { if (!e.target.closest('#fmore')) return; n += 20; $('#feed').innerHTML = grid(feed.slice(0, n)); $('#fm').innerHTML = btn(); };
  } else view.innerHTML = DIR === 'b' ? `<section class="work"><nav class="rail" aria-label="Kateqoriyalar">${d.categories.map((c) => lnk('/c/' + c.slug, '', `${icon(c.icon)}<span>${h(c.name)}</span><small>${c.count}</small>`)).join('')}</nav>
      <div class="wmain"><h1>Ölçünü seç, malı tap</h1><p class="lead">${d.sellers.length} yoxlanmış mağazadan ${total} məhsul, qiymət və stok yan-yana.</p>${finder}</div>
      ${lnk(to('solar'), 'wpro', `${scene('hero-solar', '320px')}<span><b>Günəş enerjisi</b><small>Panel, invertor, akkumulyator</small></span>`)}</section>${perks}
    ${secH('Endirimdə olanlar', '/s', 'Hamısı')}${rows(d.featured, null)}
    <div class="two">${band('hero-pro', 'Ustanın alətləri', 'Drel, perforator və ölçü cihazları.', to('drill'), 'Alətlərə bax', [...drl.slice(0, 1), ...met.slice(0, 1)])}${band('promo-light', 'İşıqlandırma', 'Lampa, panel və projektorlar.', to('bulb'), 'İşıqlara bax', withPic(blb ? blb.items : []).slice(0, 2))}</div>${tail}`
  : `<section class="hero12">${scene('hero-light', '100vw', true) || pic('LED lampa Philips 9 W 3000K E27', '', true)}<div class="ht"><h1>Layihəni işıqlandır</h1><p>Kabeldən günəş panelinə qədər ${total} məhsul, ${d.sellers.length} yoxlanmış mağaza, bir səbət.</p></div>${finder}</section>${perks}
    ${secH('Kateqoriyalar', '/s', 'Bütün məhsullar')}<div class="ctiles">${d.categories.map(tile).join('')}</div>
    ${secH('Endirimdə olanlar', '/s', 'Hamısı')}${grid(d.featured)}
    <div class="two">${band('hero-solar', 'Evinə günəş enerjisi', 'Panel, invertor və akkumulyator rəsmi zəmanətlə.', to('solar'), 'Günəş enerjisinə bax', sol.slice(0, 2))}${band('cat-meter', 'Ustanın alətləri', 'Ölçü cihazları və elektrik alətləri.', to('meter'), 'Alətlərə bax', [...met.slice(0, 1), ...drl.slice(0, 1)])}</div>${tail}`;
  view.querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => { view.querySelectorAll('[data-f]').forEach((x) => x.setAttribute('aria-selected', String(x === b))); view.querySelectorAll('[data-p]').forEach((x) => (x.hidden = x.dataset.p !== b.dataset.f)); }));
});
const catHead = (c, n) => { const k = CAT_SCENE[c.icon]; return `<div class="chead${SCENES[k] ? '' : ' nophoto'}" style="--tint:${tint(c.icon)}">${scene(k, '100vw', true) || `<span class="fbimg">${pic(CAT_PHOTO[c.icon] || '', '', true)}</span>`}<div class="cap"><span class="eyebrow">Kateqoriya</span><h1>${h(c.name)}</h1><p>${n} məhsul, bir neçə yoxlanmış mağazadan</p></div></div>`; };
async function listing(q, { category, seller, title }) {
  const params = { ...q, category, seller };
  const d = await api('GET', '/catalog/products' + qs(params));
  const heading = d.category ? d.category.name : d.store ? d.store.store_name : title;
  const sel = (k, v) => { const cur = (q[k] || '').split(',').filter(Boolean); return cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]; };
  const self = (patch) => (category ? '/c/' + category : seller ? '/store/' + seller : '/s') + qs({ ...q, ...patch });
  const fmtVal = (f, v) => f.type === 'bool' ? (v === 'true' ? 'Bəli' : 'Xeyr') : v + (f.unit ? ' ' + f.unit : '');
  const active = [];
  d.facets.forEach((f) => f.values.filter((v) => v.selected).forEach((v) => active.push([fmtVal(f, v.value), self({ [f.param]: sel(f.param, v.value).join(',') })])));
  if (q.min || q.max) active.push([`${q.min || 0}–${q.max || '∞'} ₼`, self({ min: '', max: '' })]);
  if (q.instock) active.push(['Stokda olanlar', self({ instock: '' })]);
  if (q.q) active.push([`“${q.q}”`, self({ q: '' })]);
  const clearAll = self(Object.fromEntries(Object.keys(q).filter((k) => k !== 'q' && k !== 'sort').map((k) => [k, ''])));
  const so = d.store;
  const storeHead = so ? `<div class="shero">${ava(so.store_name, so.id)}<div class="sh-main"><span class="kicker">Mağaza</span><h1>${h(so.store_name)}</h1>
    <div class="sh-meta"><span class="verified">${icon('check')} Yoxlanılıb</span>${stars(so.rating)}<span>${so.product_count} məhsul</span></div>${so.description ? `<p>${sentences(so.description)}</p>` : ''}</div>
    <ul class="sh-terms"><li>${ic('truck')}<span><b>${so.delivery_fee_qepik ? azn(so.delivery_fee_qepik) : 'Pulsuz'}</b>${so.delivery_fee_qepik && so.free_delivery_from_qepik ? `${azn(so.free_delivery_from_qepik)}-dan pulsuz` : 'çatdırılma'}</span></li>${so.pickup_address ? `<li>${ic('store')}<span><b>Özün götür</b>${h(so.pickup_address)}</span></li>` : ''}${so.return_policy ? `<li>${ic('shield')}<span><b>Qaytarma</b>${h(so.return_policy)}</span></li>` : ''}</ul></div>` : '';
  const sortOpts = `<option value="">Uyğunluğa görə</option><option value="price_asc" ${q.sort === 'price_asc' ? 'selected' : ''}>Əvvəlcə ucuz</option><option value="price_desc" ${q.sort === 'price_desc' ? 'selected' : ''}>Əvvəlcə baha</option><option value="new" ${q.sort === 'new' ? 'selected' : ''}>Yeni</option>`;
  const chipF = (f) => f.key !== 'brand' && f.key !== 'seller_name' && f.values.length <= 14;
  const fvals = (f) => chipF(f) ? `<div class="fchips">${f.values.map((v) => `<a class="fchip${v.selected ? ' on' : ''}" href="${h(self({ [f.param]: sel(f.param, v.value).join(',') }))}" data-go="${h(self({ [f.param]: sel(f.param, v.value).join(',') }))}" aria-pressed="${v.selected}">${h(fmtVal(f, v.value))}<span class="cnt">${v.count}</span></a>`).join('')}</div>`
    : `<div class="vals">${f.values.map((v) => `<label class="check"><input type="checkbox" data-go="${h(self({ [f.param]: sel(f.param, v.value).join(',') }))}" ${v.selected ? 'checked' : ''}> ${h(fmtVal(f, v.value))} <span class="cnt">${v.count}</span></label>`).join('')}</div>`;
  const vm = viewMode(), draw = (items) => (vm === 'list' ? rows(items, d.category && d.category.attributes) : grid(items));
  d.facets.forEach((f) => { if (f.values.every((v) => v.value !== '' && !isNaN(v.value))) f.values.sort((x, y) => x.value - y.value); });
  const QUICK = ['current', 'section', 'base', 'color', 'voltage', 'power', 'device', 'type'], quick = QUICK.map((k) => d.facets.find((f) => f.key === k && f.values.length > 1 && f.values.length <= 14)).find(Boolean) || d.facets.find((f) => f.key !== 'seller_name' && f.values.length > 1);
  const qchips = quick ? `<div class="quick" role="group" aria-label="${h(quick.label)}"><span class="qk">${h(quick.label)}</span>${quick.values.slice(0, 14).map((v) => { const p = self({ [quick.param]: sel(quick.param, v.value).join(',') }); return `<a class="fchip${v.selected ? ' on' : ''}" href="${h(p)}" data-go="${h(p)}">${h(fmtVal(quick, v.value))}</a>`; }).join('')}</div>` : '';
  // Bazar: on a phone each filter is its own button above the goods, as buyers here know it from classified sites
  const fname = (f) => { const on = f.values.filter((v) => v.selected); return on.length ? `${h(on.map((v) => fmtVal(f, v.value)).join(', '))}` : h(f.label); };
  const fbar = C ? `<div class="fbar" role="group" aria-label="Filtrlər"><button type="button" class="fb ico" id="fopen" aria-label="Filtrlər">${icon('tune')}${active.length ? `<i>${active.length}</i>` : ''}</button><button type="button" class="fb${q.min || q.max || q.instock ? ' on' : ''}" data-only="price">Qiymət${icon('chev')}</button>${[...d.facets].sort((x, y) => (y === quick) - (x === quick)).map((f) => `<button type="button" class="fb${f.values.some((v) => v.selected) ? ' on' : ''}" data-only="${h(f.param)}"><span>${fname(f)}</span>${icon('chev')}</button>`).join('')}</div>` : '';
  const tree = !C || so ? '' : `<nav class="ctree" aria-label="Kateqoriyalar">${category ? `<a href="/s" data-go="/s">${icon('left')}Bütün kateqoriyalar</a><b>${h(heading)}</b>` : S.cats.map((c) => `<a href="/c/${c.slug}${q.q ? '?q=' + encodeURIComponent(q.q) : ''}" data-go="/c/${c.slug}${q.q ? '?q=' + encodeURIComponent(q.q) : ''}">${h(c.name)}</a>`).join('')}</nav>`;
  const vmb = `<span class="vm" role="group" aria-label="Görünüş"><button type="button" data-vm="grid" aria-pressed="${vm === 'grid'}" aria-label="Şəkilli">${icon('grid')}</button><button type="button" data-vm="list" aria-pressed="${vm === 'list'}" aria-label="Cədvəl">${icon('list')}</button></span>`;
  view.innerHTML = `${crumbs([heading])}${storeHead}
  ${C ? `${so ? '' : `<h1 class="lh13">${h(heading)}</h1>`}${fbar}` : `<div class="lhead7"><a class="back" href="/s" data-go="${category || seller ? '/s' : '/'}" aria-label="Geri">${icon('back')}</a><h1>${h(heading)} <span class="cnt">(${d.total} məhsul)</span></h1>
    <label class="sortl">Sırala:<select id="sort" aria-label="Sıralama">${sortOpts}</select></label>
    <span class="vm" role="group" aria-label="Görünüş"><button type="button" data-vm="grid" aria-pressed="${vm === 'grid'}" aria-label="Şəkilli">${icon('grid')}</button><button type="button" data-vm="list" aria-pressed="${vm === 'list'}" aria-label="Cədvəl">${icon('list')}</button></span></div>${qchips}
  <div class="mtools"><button class="btn night" id="fopen">${icon('filter')} Filtrlər${active.length ? ` (${active.length})` : ''}</button><select id="sort2" aria-label="Sıralama">${sortOpts}</select></div>`}
  <div class="layout"><div class="scrim" id="scrim"></div><aside class="facets" id="facets" aria-label="Filtrlər">${tree}<div class="sheet-head"><b id="fttl">${C ? 'Filtrlər' : 'Texniki filtrlər'}</b>${active.length ? `<a class="clr" href="${h(clearAll)}" data-go="${h(clearAll)}">Təmizlə</a>` : ''}<button class="btn ghost sm" id="fclose" aria-label="Bağla">${icon('x')}</button></div>
    <div class="fgrp" data-g="price"><h4>Qiymət, ₼</h4><form id="pf"><span class="row2"><input name="min" inputmode="decimal" placeholder="Min" aria-label="Minimum qiymət" value="${h(q.min || '')}"><input name="max" inputmode="decimal" placeholder="Maks" aria-label="Maksimum qiymət" value="${h(q.max || '')}"></span>
    <label class="check"><input type="checkbox" name="instock" ${q.instock ? 'checked' : ''}> Yalnız stokda olanlar</label><button class="btn sm soft block pgo">Tətbiq et</button></form></div>
    ${d.facets.map((f, i) => `<details class="fgrp" data-g="${h(f.param)}" ${i < 4 || f.values.some((v) => v.selected) ? 'open' : ''}><summary>${h(f.label)}${f.unit ? ', ' + h(f.unit) : ''}</summary>${fvals(f)}</details>`).join('')}
    <div class="fdone"><button class="btn buy block" id="fdone">${d.total} məhsulu göstər</button></div>
  </aside><section>${C ? `<div class="ltop"><span class="cntl">${d.total} məhsul</span><label class="sortl">Sırala:<select id="sort" aria-label="Sıralama">${sortOpts}</select></label>${vmb}</div>${qchips}` : ''}
    ${active.length ? `<div class="chips act7">${active.map(([l, p]) => `<a class="chip on" href="${h(p)}" data-go="${h(p)}" aria-label="Filtri götür: ${h(l)}">${h(l)} ${icon('x', 'x')}</a>`).join('')}<a class="clr" href="${h(clearAll)}" data-go="${h(clearAll)}">Hamısını təmizlə</a></div>` : ''}
    ${d.items.length ? `<div id="items">${draw(d.items)}</div>` + (d.items.length < d.total ? '<div class="actions" style="justify-content:center"><button type="button" class="btn soft" id="more">Daha çox göstər</button></div>' : '') : empty('search', 'Heç nə tapılmadı', 'Bir neçə filtri götürün və ya başqa sözlə axtarın. Rus dilində və səhvlə yazılan sözləri də tanıyırıq.', C && category && q.q ? `<a class="btn soft" href="/s?q=${encodeURIComponent(q.q)}" data-go="/s?q=${encodeURIComponent(q.q)}">Bütün kataloqda axtar</a>` : active.length ? `<a class="btn soft" href="${h(clearAll)}" data-go="${h(clearAll)}">Filtrləri təmizlə</a>` : '')}</section></div>`;
  const only = (k) => { S.only = k || ''; const f = $('#facets'); f.classList.toggle('one', !!k); f.querySelectorAll('[data-g]').forEach((g) => { g.classList.toggle('offg', !!k && g.dataset.g !== k); if (k && g.dataset.g === k) g.open = true; }); const g = k && f.querySelector(`[data-g="${CSS.escape(k)}"]`); $('#fttl').textContent = g ? g.querySelector('h4,summary').textContent : C ? 'Filtrlər' : 'Texniki filtrlər'; };
  const sheet = (open, k = '') => { if (open || !C) only(k); $('#facets').classList.toggle('open', open); $('#scrim').classList.toggle('open', open); document.body.classList.toggle('sheet-lock', open); };
  if (S.keepSheet && mm('(max-width:959px)').matches) { S.keepSheet = false; const f = $('#facets'); f.style.transition = 'none'; sheet(true, S.only); void f.offsetWidth; f.style.transition = ''; } else S.keepSheet = false;
  view.querySelectorAll('[data-only]').forEach((b) => (b.onclick = () => sheet(true, b.dataset.only)));
  $('#fopen').onclick = () => sheet(true); $('#fclose').onclick = () => sheet(false); $('#scrim').onclick = () => sheet(false); $('#fdone').onclick = () => sheet(false);
  const more = $('#more'); let shown = d.items.length;
  if (more) more.onclick = async () => { more.disabled = true; const r = await api('GET', '/catalog/products' + qs({ ...params, limit: shown + 120 })); shown = r.items.length; $('#items').innerHTML = draw(r.items); more.disabled = false; if (shown >= r.total) more.remove(); };
  view.querySelectorAll('[data-vm]').forEach((b) => (b.onclick = () => { try { localStorage.setItem('em_view' + (EMBED ? DIR : ''), b.dataset.vm); } catch {} route(); }));
  $('#pf').onchange = () => $('#pf').requestSubmit();
  view.querySelectorAll('#sort,#sort2').forEach((x) => (x.onchange = (e) => go(self({ sort: e.target.value }))));
  $('#pf').onsubmit = (e) => { e.preventDefault(); const f = new FormData(e.target); if ($('#facets').classList.contains('open')) S.keepSheet = true; go(self({ min: f.get('min'), max: f.get('max'), instock: f.get('instock') ? 1 : '' })); };
}
on('/c/:slug', (q, slug) => listing(q, { category: slug }));
on('/s', (q) => { $('#q').value = q.q || ''; return listing(q, { title: q.q ? 'Axtarış nəticələri' : 'Bütün məhsullar' }); });
on('/fav', async () => {
  const list = (await Promise.all(S.fav.map((id) => api('GET', '/catalog/products/' + id).then((r) => r.product).catch(() => null)))).filter(Boolean);
  setMeta('Seçilmişlər | Lucemoon'); robots(false);
  view.innerHTML = `<h1 class="lh13">Seçilmişlər</h1>${list.length ? grid(list) : empty('heart', 'Hələ heç nə seçməmisən', 'Bəyəndiyin malın üstündəki ürəyə bas, burada qalsın.', '<a class="btn soft" href="/s" data-go="/s">Kataloqa keç</a>')}`;
});
on('/store/:slug', (q, slug) => listing(q, { seller: slug, title: 'Mağaza' }));
on('/p/:id', async (q, id) => {
  const { product: p, specs, seller, similar } = await api('GET', '/catalog/products/' + parseInt(id, 10));
  remember(p); similar.forEach(remember);
  setMeta(`${p.title}: ${azn(p.price_qepik)} | Lucemoon`, `${p.title}, ${p.brand_name}. ${String(p.description || '').split(/(?<=\.)\s+/).slice(0, 2).join(' ')} Satıcı: ${p.seller_name}.`, ppath(p));
  const val = (s) => s.type === 'bool' ? (s.value ? 'Bəli' : 'Xeyr') : h(s.value) + (s.unit ? ' ' + h(s.unit) : '');
  const d = off(p); const v3 = can3d(p);
  const dlv = seller.delivery_fee_qepik ? `Çatdırılma ${azn(seller.delivery_fee_qepik)}${seller.free_delivery_from_qepik ? `, ${azn(seller.free_delivery_from_qepik)}-dan pulsuz` : ''}` : 'Pulsuz çatdırılma';
  const left = seller.free_delivery_from_qepik ? `${azn(seller.free_delivery_from_qepik)}-dan pulsuz` : '';
  if (C) { S.seen = [p.id, ...S.seen.filter((x) => x !== p.id)].slice(0, 200); keep('em_seen', S.seen); }
  const gal = `<div class="gallery">${d ? `<span class="disc">−${d}%</span>` : ''}${thumb(p, true)}${v3 ? `<div class="gview" role="group" aria-label="Baxış"><button type="button" data-v="photo" aria-pressed="true">Şəkil</button><button type="button" data-v="3d" aria-pressed="false">${ic('cube')} 360° görünüş</button></div>` : ''}</div>`;
  const sameStore = C ? (await api('GET', '/catalog/products' + qs({ seller: seller.slug })).catch(() => ({ items: [] }))).items.filter((x) => x.id !== p.id && !similar.some((y) => y.id === x.id)).slice(0, 5) : [];
  const wa = waLink(), waq = wa && `${wa}?text=${encodeURIComponent(`Salam! Bu məhsul haqqında sualım var: ${p.title} (${p.sku})`)}`;
  const kv = [...specs.map((x) => [x.label, val(x)]), ['Brend', h(p.brand_name)], ['Part nömrəsi', h(p.part_number || p.sku)], ['Zəmanət', p.warranty_months + ' ay'], ['İstehsal ölkəsi', h(p.country)], ...(p.ean ? [['EAN', h(p.ean)]] : [])];
  const prc = `<div class="bp"><span class="price">${azn(p.price_qepik)}</span>${d ? `<span class="old">${azn(p.compare_at_qepik)}</span>` : ''}</div>`;
  if (C) view.innerHTML = `${crumbs([p.category_name, '/c/' + p.category_slug], [p.brand_name])}
  <div class="pp13"><div class="pt"><div class="mp">${prc}</div><h1>${h(p.title)}</h1>${favBtn(p.id, 'big')}</div>
   <div class="pg">${gal}</div>
   <section class="pcard">${prc}${d ? `<p class="save">${azn(p.compare_at_qepik - p.price_qepik)} qənaət edirsən</p>` : ''}
    ${p.stock > 0 ? `<div class="sq"><p class="stk ${p.stock <= 5 ? 'warn' : ''}"><i class="dot${p.stock <= 5 ? ' low' : ''}"></i>Stokda: ${p.stock} ədəd</p><span class="qty"><button type="button" id="qm" aria-label="Azalt">${icon('minus')}</button><input id="qn" value="1" inputmode="numeric" aria-label="Say"><button type="button" id="qp" aria-label="Artır">${icon('plus')}</button></span></div><button class="btn buy" id="add">${icon('cart')}Səbətə at</button>` : '<div class="banner bad">Bu məhsul hazırda stokda yoxdur.</div>'}
    ${waq ? `<a class="btn askb" href="${h(waq)}" target="_blank" rel="noopener">${icon('chat')}Sual ver</a>` : ''}</section>
   <section class="scard"><div class="os">${ava(seller.store_name, seller.id)}<span><b>${h(seller.store_name)}</b><span class="verified">${icon('check')} Yoxlanılıb</span></span>${stars(seller.rating)}</div>
    <ul class="terms"><li>${ic('truck')}<span><b>${seller.delivery_fee_qepik ? `Çatdırılma ${azn(seller.delivery_fee_qepik)}` : 'Pulsuz çatdırılma'}</b>${seller.delivery_fee_qepik && left ? `<small>${left}</small>` : ''}</span></li>${seller.pickup_address ? `<li>${ic('store')}<span><b>Özün götür, pulsuz</b><small>${h(seller.pickup_address)}</small></span></li>` : ''}<li>${ic('shield')}<span><b>${p.warranty_months} ay zəmanət</b>${seller.return_policy ? `<small>${h(seller.return_policy)}</small>` : ''}</span></li></ul>
    <a class="btn soft block" href="/store/${seller.slug}" data-go="/store/${seller.slug}">Mağazaya keç</a></section>
   <div class="pinf"><dl class="kv">${kv.map(([a, b]) => `<div><dt>${h(a)}</dt><dd>${b}</dd></div>`).join('')}</dl><p class="desc">${sentences(p.description)}</p></div></div>
  ${similar.length ? `<div class="sec"><h2>Oxşar məhsullar</h2>${lnkCat(p)}</div>${grid(similar.slice(0, 5))}` : ''}
  ${sameStore.length ? `<div class="sec"><h2>Bu mağazanın malları</h2><a href="/store/${seller.slug}" data-go="/store/${seller.slug}">Hamısı ${ic('arrow')}</a></div>${grid(sameStore)}` : ''}
  <div class="buybar" id="buybar">${waq ? `<a class="btn askb" href="${h(waq)}" target="_blank" rel="noopener">${icon('chat')}Sual ver</a>` : ''}${p.stock > 0 ? `<button class="btn buy" id="add2">${icon('cart')}Səbətə at</button>` : ''}</div><div class="buybar-gap"></div>`;
  else view.innerHTML = `${crumbs([p.category_name, '/c/' + p.category_slug], [p.brand_name])}
  <div class="pp12"><div class="gcol"><div class="gallery">${d ? `<span class="disc">−${d}%</span>` : ''}${thumb(p, true)}${v3 ? `<div class="gview" role="group" aria-label="Baxış"><button type="button" data-v="photo" aria-pressed="true">Şəkil</button><button type="button" data-v="3d" aria-pressed="false">${ic('cube')} 360° görünüş</button></div>` : ''}</div></div>
   <div class="pinfo"><h1>${h(p.title)}</h1><div class="pmeta"><a href="/s?brand=${encodeURIComponent(p.brand_name)}" data-go="/s?brand=${encodeURIComponent(p.brand_name)}">${h(p.brand_name)}</a><span class="mono">${h(p.part_number || p.sku)}</span></div>
    ${specs.length ? `<dl class="keys">${specs.filter((s) => s.type !== 'bool').slice(0, 6).map((s) => `<div><dt>${h(s.label)}</dt><dd>${val(s)}</dd></div>`).join('')}</dl>` : ''}
    <p class="desc">${sentences(p.description)}</p>
    <details class="allsp" open><summary>Bütün göstəricilər</summary><table class="spect"><tbody>${specs.map((s) => `<tr><th scope="row">${h(s.label)}</th><td>${val(s)}</td></tr>`).join('')}
      <tr><th scope="row">Zəmanət</th><td>${p.warranty_months} ay</td></tr><tr><th scope="row">İstehsal ölkəsi</th><td>${h(p.country)}</td></tr><tr><th scope="row">SKU</th><td class="mono">${h(p.sku)}</td></tr>${p.ean ? `<tr><th scope="row">EAN</th><td class="mono">${h(p.ean)}</td></tr>` : ''}</tbody></table></details></div>
   <aside class="buy12"><div class="bp"><span class="price">${azn(p.price_qepik)}</span>${d ? `<span class="old">${azn(p.compare_at_qepik)}</span>` : ''}</div>${d ? `<p class="save">${azn(p.compare_at_qepik - p.price_qepik)} qənaət edirsən</p>` : ''}
    ${p.stock > 0 ? `<p class="stk ${p.stock <= 5 ? 'warn' : ''}"><i class="dot${p.stock <= 5 ? ' low' : ''}"></i>Stokda: ${p.stock} ədəd</p><div class="bq"><span class="qty"><button type="button" id="qm" aria-label="Azalt">${icon('minus')}</button><input id="qn" value="1" inputmode="numeric" aria-label="Say"><button type="button" id="qp" aria-label="Artır">${icon('plus')}</button></span><button class="btn buy" id="add">Səbətə at</button></div>` : '<div class="banner bad">Bu məhsul hazırda stokda yoxdur.</div>'}
    <ul class="terms"><li>${ic('truck')}<span><b>${seller.delivery_fee_qepik ? `Çatdırılma ${azn(seller.delivery_fee_qepik)}` : 'Pulsuz çatdırılma'}</b>${seller.delivery_fee_qepik && left ? `<small>${left}</small>` : ''}</span></li>${seller.pickup_address ? `<li>${ic('store')}<span><b>Özün götür, pulsuz</b><small>${h(seller.pickup_address)}</small></span></li>` : ''}<li>${ic('shield')}<span><b>${p.warranty_months} ay zəmanət</b>${seller.return_policy ? `<small>${h(seller.return_policy)}</small>` : ''}</span></li></ul>
    <a class="os" href="/store/${seller.slug}" data-go="/store/${seller.slug}">${ava(seller.store_name, seller.id)}<span><b>${h(seller.store_name)}</b><span class="verified">${icon('check')} Yoxlanılıb</span></span>${stars(seller.rating)}</a></aside></div>
  ${similar.length ? `<div class="sec"><h2>Oxşar məhsullar</h2>${lnkCat(p)}</div>${DIR === 'b' ? rows(similar.slice(0, 5), null) : grid(similar.slice(0, 5))}` : ''}
  ${p.stock > 0 ? `<div class="buybar" id="buybar"><span class="bbp"><span class="price">${azn(p.price_qepik)}</span>${d ? `<span class="old">${azn(p.compare_at_qepik)}</span>` : ''}</span><button class="btn buy" id="add2">Səbətə at</button></div><div class="buybar-gap"></div>` : ''}`;
  const n = $('#qn');
  if (n) { const qty = () => Math.max(1, Math.min(p.stock, parseInt(n.value) || 1)); $('#qm').onclick = () => (n.value = Math.max(1, +n.value - 1)); $('#qp').onclick = () => (n.value = Math.min(p.stock, +n.value + 1)); $('#add').onclick = () => addToCart(p.id, qty(), $('.gallery')); $('#add2').onclick = () => addToCart(p.id, qty(), $('.gallery'));  }
  const sync = () => { const m = $('.gallery').classList.contains('is3d') ? '3d' : 'photo'; view.querySelectorAll('.gt[data-gt]').forEach((b) => b.classList.toggle('on', b.dataset.gt === m)); };
  view.querySelectorAll('.gt[data-gt]').forEach((b) => (b.onclick = () => { const t = $(`.gview [data-v="${b.dataset.gt}"]`); if (t) t.click(); setTimeout(sync, 0); }));
  const gv = $('.gview'); if (gv) gv.addEventListener('click', () => setTimeout(sync, 0));
  if (v3) setup3d(p);
});
const lnkCat = (p) => `<a href="/c/${p.category_slug}" data-go="/c/${p.category_slug}">Hamısı ${ic('arrow')}</a>`;

on('/cart', async () => {
  if (!S.cart.length) { view.innerHTML = `<div class="head"><h1>Səbət</h1></div>${empty('cart', 'Səbətiniz boşdur', 'Kataloqa baxın, bəyəndiyiniz məhsulu “Səbətə at” düyməsi ilə əlavə edin.', '<a class="btn buy" href="/s" data-go="/s">Kataloqa keç</a>')}`; return; }
  const d = await api('POST', '/cart/quote', { items: S.cart, pickupSellers: S.pickup });
  d.groups.forEach((g) => g.lines.forEach((l) => (S.px[l.productId] = l.unit_price_qepik))); savePx();
  const prob = Object.fromEntries(d.problems.map((x) => [x.productId, x]));
  const items = d.groups.reduce((a, g) => a + g.lines.reduce((x, l) => x + l.line_qepik, 0), 0);
  const fee = d.groups.reduce((a, g) => a + (g.delivery_method === 'delivery' ? g.delivery_fee_qepik || 0 : 0), 0);
  view.innerHTML = `${crumbs(['Səbət'])}<div class="head7"><h1>Səbət</h1><span class="muted">${cartCount()} məhsul, ${d.groups.length} mağaza</span></div>
  ${d.problems.length ? '<div class="banner bad">Bəzi mallar artıq yoxdur və ya say stokdan çoxdur. Sayı düzəldin və ya silin.</div>' : ''}
  <div class="cols7"><div class="stackv">${d.groups.map((g) => `<section class="sgroup"><div class="gh">${ava(g.seller.store_name, g.seller.id)}<span class="gt7"><span class="muted small">Satıcı</span><b>${h(g.seller.store_name)}</b></span><span class="verified">${icon('check')} Yoxlanılıb</span>
      <span class="pill7 ${g.delivery_method === 'pickup' ? 'blue' : 'green'}">${icon(g.delivery_method === 'pickup' ? 'store' : 'truck')}${g.delivery_method === 'pickup' ? 'Özün götür' : g.delivery_fee_qepik ? 'Çatdırılma ' + azn(g.delivery_fee_qepik) : 'Pulsuz çatdırılma'}</span></div>
    ${g.lines.map((l) => `<div class="cline">${thumb({ image: l.image, category_icon: l.category_icon, title: l.title, brand_name: l.brand_name })}<div class="cinfo"><div class="ctop"><a class="t" href="${ppath({ id: l.productId, title: l.title })}" data-go="${ppath({ id: l.productId, title: l.title })}">${h(l.title)}</a><button class="rm" data-rm="${l.productId}" aria-label="Sil: ${h(l.title)}" title="Səbətdən sil">${icon('x')}</button></div>
      <div class="small muted">${h(l.brand_name || '')}${l.brand_name ? ', ' : ''}${azn(l.unit_price_qepik)} / əd${prob[l.productId] ? `, <b style="color:var(--bad)">stokda ${l.stock}</b>` : ''}</div>
      <div class="ctl"><span class="qty"><button data-q="${l.productId}" data-d="-1" aria-label="Azalt" ${l.qty <= 1 ? 'disabled' : ''}>${icon('minus')}</button><input value="${l.qty}" readonly aria-label="Say"><button data-q="${l.productId}" data-d="1" aria-label="Artır">${icon('plus')}</button></span>
      <b class="lp">${azn(l.line_qepik)}</b></div></div></div>`).join('')}
    ${g.delivery_method === 'delivery' && g.delivery_fee_qepik && g.seller.free_delivery_from_qepik > g.subtotal_qepik ? `<div class="freeb"><span>Pulsuz çatdırılmaya ${azn(g.seller.free_delivery_from_qepik - g.subtotal_qepik)} qalıb</span><i style="--w:${Math.round((g.subtotal_qepik / g.seller.free_delivery_from_qepik) * 100)}%"></i></div>` : ''}
    ${g.seller.pickup_address ? `<label class="opt"><input type="checkbox" data-pk="${g.seller.id}" ${g.delivery_method === 'pickup' ? 'checked' : ''}>${icon('store')}<span><b>Mağazadan özüm götürəcəyəm</b><small>${h(g.seller.pickup_address)}, pulsuz</small></span></label>` : ''}
    <div class="gsum"><span>Mağaza üzrə${g.delivery_method === 'delivery' && g.delivery_fee_qepik && g.seller.free_delivery_from_qepik ? ` <span class="muted">(${azn(g.seller.free_delivery_from_qepik)}-dan çatdırılma pulsuz)</span>` : ''}</span><b>${azn(g.subtotal_qepik)}</b></div></section>`).join('')}
  ${d.problems.filter((x) => x.problem === 'unavailable').map((x) => `<div class="banner bad">Bir məhsul artıq satışda deyil. <button class="btn ghost sm" data-rm="${x.productId}">Səbətdən sil</button></div>`).join('')}</div>
  <aside class="summary"><b>Sifariş xülasəsi</b><div class="lines"><div><span class="muted">Məhsullar (${cartCount()})</span><span>${azn(items)}</span></div><div><span class="muted">Çatdırılma</span><span>${fee ? azn(fee) : 'pulsuz'}</span></div></div>
    <div class="tot"><span>Yekun məbləğ</span><b>${azn(d.total_qepik)}</b></div><button class="btn buy block lg" data-go="/checkout" ${d.problems.length ? 'disabled' : ''}>Sifarişi rəsmiləşdir • ${azn(d.total_qepik)}</button>
    <p class="small muted note">${icon('shield')}Hər mağaza öz hissəsini ayrıca göndərir. Kartla ödəniş bankın təhlükəsiz səhifəsində.</p></aside></div>`;
  view.querySelectorAll('[data-q]').forEach((b) => (b.onclick = () => { const it = S.cart.find((i) => i.productId === +b.dataset.q); it.qty = clampQty(it.qty + +b.dataset.d); saveCart(); route(); }));
  view.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => { S.cart = S.cart.filter((i) => i.productId !== +b.dataset.rm); saveCart(); route(); }));
  view.querySelectorAll('[data-pk]').forEach((b) => (b.onchange = () => { const id = +b.dataset.pk; S.pickup = b.checked ? [...S.pickup, id] : S.pickup.filter((x) => x !== id); saveCart(); route(); }));
});
on('/checkout', async () => {
  track('begin_checkout', { currency: 'AZN' });
  if (!S.cart.length) return go('/cart');
  const d = await api('POST', '/cart/quote', { items: S.cart, pickupSellers: S.pickup });
  const u = (S.me && S.me.user) || {};
  if (d.problems.length) return go('/cart');
  const pickups = d.groups.filter((g) => g.delivery_method === 'pickup').length, allPickup = pickups === d.groups.length;
  view.innerHTML = `${crumbs(['Səbət', '/cart'], ['Rəsmiləşdirmə'])}<div class="head7"><h1>Sifarişin rəsmiləşdirilməsi</h1><span class="secure">${icon('shield')} Təhlükəsiz ödəniş</span></div><form id="co" class="cols7"><div class="stackv">
    ${DEMO ? '<div class="banner"><span>Demo rejimi: sayt hələ sınaqdadır.</span> <span>Bu sifariş heç bir mağazaya getmir və pul alınmır.</span></div>' : ''}
    ${u.id ? '' : '<div class="banner">Qeydiyyatsız da sifariş verə bilərsiniz. <a href="/login?next=/checkout" data-go="/login?next=/checkout">Daxil olsanız</a> sifarişlər hesabınızda saxlanılır.</div>'}
    <section class="card"><h3 class="mt0"><span class="stepn">1</span>Əlaqə məlumatı</h3><div class="row2"><label>Ad, soyad<input name="name" required value="${h(u.name || '')}" autocomplete="name"></label>
    <label>Telefon<input name="phone" required value="${h(u.phone || '+994')}" type="tel" inputmode="tel" autocomplete="tel"></label></div></section>
    <section class="card"><h3 class="mt0"><span class="stepn">2</span>Çatdırılma ünvanı</h3>${allPickup ? '<p class="section-note">Hamısını mağazadan özünüz götürürsünüz, ünvan lazım deyil.</p></section>' : `${pickups ? `<p class="section-note">${pickups} mağazadan özünüz götürəcəksiniz. Ünvan qalan mağazaların çatdırılması üçündür.</p>` : ''}
    <label>Şəhər<select name="city">${['Bakı', 'Sumqayıt', 'Xırdalan', 'Gəncə', 'Mingəçevir', 'Lənkəran', 'Şəki', 'Şirvan', 'Digər'].map((c) => `<option value="${c}">${c}</option>`).join('')}</select></label>
    <label>Ünvan (rayon, küçə, ev, mənzil)<textarea name="address" required rows="2" autocomplete="street-address"></textarea></label></section>`}
    <section class="card"><h3 class="mt0"><span class="stepn">3</span>Ödəniş üsulu</h3><div class="seg"><label><input type="radio" name="pm" value="card" checked>${ic('card')}<span>Kartla onlayn<small>Bankın təhlükəsiz səhifəsində</small></span></label><label><input type="radio" name="pm" value="cod">${ic('cash')}<span>Qapıda nağd<small>Kuryerə ödəyirsiniz</small></span></label></div></section></div>
    <aside class="summary"><b>Sifariş xülasəsi</b>${d.groups.map((g) => `<div class="lines"><div class="lh"><b>${h(g.seller.store_name)}</b></div>${g.lines.map((l) => `<div><span class="lt">${h(l.title)} <span class="muted">× ${l.qty}</span></span><span>${azn(l.line_qepik)}</span></div>`).join('')}
      <div><span class="muted">${g.delivery_method === 'pickup' ? 'Özün götür' : 'Çatdırılma'}</span><span>${g.delivery_method === 'pickup' || !g.delivery_fee_qepik ? 'pulsuz' : azn(g.delivery_fee_qepik)}</span></div></div>`).join('')}
    <div class="tot"><span>Yekun məbləğ</span><b>${azn(d.total_qepik)}</b></div><button class="btn buy block lg">Sifarişi tamamla • ${azn(d.total_qepik)}</button><p id="coErr" class="small" style="color:var(--bad)" role="alert"></p><p class="small muted">Hər mağaza öz sifarişini ayrıca göndərir.</p></aside></form>`;
  $('#co').onsubmit = async (e) => {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); const btn = e.target.querySelector('aside button'); btn.disabled = true;
    try {
      const r = await api('POST', '/checkout', { items: S.cart, pickupSellers: S.pickup, paymentMethod: f.pm, buyer: { name: f.name, phone: f.phone, city: f.city || '', address: f.address || '' } });
      track('purchase', { transaction_id: r.number, value: r.total_qepik / 100, currency: 'AZN', payment_type: r.payment_method });
      S.cart = []; S.pickup = []; saveCart();
      if (r.redirectUrl) go(r.redirectUrl); else openOrder(r.number, r.phone);
    } catch (err) { if (err.body && err.body.error === 'cart_changed') { toast(err.message); return go('/cart'); } $('#coErr').textContent = err.message; btn.disabled = false; }
  };
});
on('/pay/:id', async (q, id) => {
  const p = await api('GET', '/payments/' + id);
  view.innerHTML = `<div class="pay"><span class="ico" style="margin:0 auto 10px">${icon('card')}</span><span class="tag">Test ödəniş səhifəsi</span><div class="amt">${azn(p.amount_qepik)}</div><p class="muted">Sifariş ${h(p.number)}</p>
    <p class="small muted">Real platformada alıcı burada bankın səhifəsinə keçir və kartı orada daxil edir. Bu test səhifəsində kart məlumatı soruşulmur.</p>
    ${p.status === 'pending' ? `<div class="actions" style="justify-content:center"><button class="btn buy" id="ok">${icon('check')} Uğurlu ödəniş (test)</button><button class="btn ghost" id="fail">Uğursuz ödəniş (test)</button></div>` : st(p.status)}</div>`;
  const pay = async (outcome) => { const r = await api('POST', `/payments/${id}/mock-pay`, { outcome }); openOrder(r.number, r.phone); };
  if ($('#ok')) { $('#ok').onclick = () => pay('success'); $('#fail').onclick = () => pay('fail'); }
});
function orderHtml(o) {
  const live = o.sub_orders.filter((s) => !['cancelled', 'rejected'].includes(s.status)); // part cancelled: the total is what the buyer still pays
  const total = live.length && live.length < o.sub_orders.length ? live.reduce((a, s) => a + s.items_qepik + s.delivery_fee_qepik, 0) : o.total_qepik;
  const flow = ['accepted', 'packed', 'shipped', 'delivered'];
  return `<div class="actions mt0">${st(o.status)}<span class="small muted">${date(o.created_at)}, ${o.payment_method === 'card' ? 'Kartla' : 'Qapıda nağd'}</span>${o.payment ? st(o.payment.status) : ''}</div>
  ${o.sub_orders.map((so) => { const reached = so.events.map((e) => e.to_status); return `<div class="ocard" style="margin-top:12px"><div class="top2"><div class="store">${ava(so.store_name, so.seller_id || 0)}<b>${h(so.store_name)}</b></div>${st(so.status)}</div>
    <div class="steps" aria-label="Çatdırılma mərhələləri">${flow.map((s) => `<span class="${reached.includes(s) ? 'on' : ''}"><i>${STATUS[s][0]}</i></span>`).join('')}</div>
    <div class="lines">${so.items.map((i) => `<div><span>${h(i.title)} × ${i.qty}</span><span>${azn(i.unit_price_qepik * i.qty)}</span></div>`).join('')}</div>
    <p class="small muted">${so.delivery_method === 'pickup' ? 'Özün götür: ' + h(so.pickup_address) : 'Çatdırılma: ' + (so.delivery_fee_qepik ? azn(so.delivery_fee_qepik) : 'pulsuz')}${so.tracking ? ', izləmə: ' + h(so.tracking) : ''}${so.reject_reason ? ', səbəb: ' + h(so.reject_reason) : ''}, satıcı: ${h(so.seller_phone)}</p></div>`; }).join('')}
  <div class="summary" style="margin-top:4px"><div class="tot" style="margin:0"><span>Cəmi</span><b>${azn(total)}</b></div></div>`;
}
on('/order/:number', async (q, number) => {
  if (q.phone) { if (!EMBED) history.replaceState(null, '', '/order/' + number); current = '/order/' + number; S.lastOrder[number] = q.phone; } // older links carried the phone
  const phone = S.lastOrder[number] || '';
  let o; try { o = await api('GET', `/orders/${encodeURIComponent(number)}${qs({ phone })}`); } catch (e) { if (e.status === 404 && !phone) return go('/track?n=' + encodeURIComponent(number)); throw e; }
  const canCancel = o.sub_orders.some((s) => ['pending_payment', 'placed', 'paid'].includes(s.status));
  const note = (n) => o.sub_orders.some((s) => s.events.some((e) => e.note === n));
  const state = o.status === 'cancelled' ? `<div class="banner bad">${note('payment_failed') ? 'Ödəniş alınmadı, sifariş ləğv edildi. Səbəti yenidən yığıb təkrar cəhd edə bilərsiniz.' : note('payment_expired') ? 'Ödəniş vaxtında edilmədi, sifariş ləğv edildi. Səbəti yenidən yığıb təkrar cəhd edə bilərsiniz.' : `<span>Bu sifariş ləğv edilib.</span>${o.payment && o.payment.refunded_qepik ? ' <span>Ödənilmiş pul karta qaytarılır.</span>' : ''}`}</div>`
    : o.status === 'pending_payment' ? `<div class="banner"><span>Ödəniş gözlənilir. Ödəniş edilməsə, sifariş avtomatik ləğv olunacaq.</span>${o.payment && o.payment.ref ? ` <a href="/pay/${h(o.payment.ref)}" data-go="/pay/${h(o.payment.ref)}">Ödənişə keç</a>` : ''}</div>`
    : DEMO ? '<div class="banner ok">Demo sifarişi yaradıldı. Mağazaya göndərilmir, yalnız bu brauzerdə görünür.</div>' : '<div class="banner ok">Sifarişiniz qəbul edildi. Statusu bu səhifədə izləyə bilərsiniz.</div>';
  view.innerHTML = `<div class="head"><div><span class="kicker">Sifariş</span><h1>${h(o.number)}</h1></div>${canCancel ? '<button class="btn danger sm" id="cancel">Sifarişi ləğv et</button>' : ''}</div>
    ${state}
    ${orderHtml(o)}`;
  if (canCancel) $('#cancel').onclick = async () => { if (!(await ask('Sifariş ləğv edilsin?', [], 'Bəli, ləğv et'))) return; await api('POST', `/orders/${number}/cancel`, { phone }); toast('Sifariş ləğv edildi'); route(); };
});
/* info pages: about, delivery, returns, contact, offer, privacy (text in pages.js) */
for (const [k, pg] of Object.entries(PAGES)) on('/' + k, () => {
  view.innerHTML = `${crumbs([pg.title])}<article class="doc"><h1>${h(pg.title)}</h1>${pg.body()}</article>`;
  setMeta(pg.title + ' | Lucemoon', pg.desc);
});
on('/track', async (tq) => {
  view.innerHTML = `<div class="auth"><div class="head"><h1>Sifarişi izlə</h1></div><form id="tf" class="card"><label>Sifariş nömrəsi<input name="n" required placeholder="EM-…" autocapitalize="characters" value="${h(tq.n || '')}"></label><label>Telefon<input name="p" required value="+994" type="tel" inputmode="tel"></label><button class="btn block">${icon('search')} Göstər</button></form></div>`;
  $('#tf').onsubmit = (e) => { e.preventDefault(); const f = new FormData(e.target); openOrder(encodeURIComponent(f.get('n').trim().toUpperCase()), f.get('p')); };
});

/* ---------------------------------------------------------------- account */
// Demo only: switch roles without a password (the server offers this only in the in-browser demo).
const DEMO_ROLES = [['alici@demo.az', 'Alıcı'], ['satici1@demo.az', 'Satıcı: Volt Elektrik'], ['satici3@demo.az', 'Satıcı: Usta Alətlər'], ['satici5@demo.az', 'Təsdiq gözləyən satıcı'], ['admin@demo.az', 'Admin']];
// Three separate cabinets, each with its own address, its own sign-in and its own accounts.
const PORTAL = {
  buyer: { kicker: 'Alıcı kabineti', title: 'Alıcı girişi', icon: 'user', note: 'Sifarişləriniz, bildirişlər və hesab ayarları.', reg: ['/register', 'Hesabınız yoxdur?', 'Qeydiyyatdan keç'] },
  seller: { kicker: 'Satıcı kabineti', title: 'Satıcı kabinetinə giriş', icon: 'store', note: 'Məhsullar, sifarişlər, maliyyə və komanda. Hər işçi öz hesabı ilə daxil olur.', reg: ['/sell', 'Mağazanız yoxdur?', 'Mağaza aç'] },
  admin: { kicker: 'Platforma idarəetməsi', title: 'Admin paneli', icon: 'shield', note: 'Yalnız platforma administratorları üçün.', reg: null }
};
function authPage(p, q) {
  const P = PORTAL[p];
  if (portal() === p && !S.me.user.must_change_pw) return go(q.next || HOME[p]);
  view.innerHTML = `<div class="authx ${p}"><div class="authcard">
    <div class="ahead"><span class="aico">${icon(P.icon)}</span><span class="kicker">${P.kicker}</span><h1>${P.title}</h1><p class="muted small">${P.note}</p></div>
    ${S.me && S.me.user ? `<p class="banner small"><span>Siz hazırda başqa kabinetə daxil olmusunuz:</span> <b>${h(S.me.user.email)}</b><br><span>Buradan daxil olsanız, o kabinetdən çıxacaqsınız.</span></p>` : ''}
    <form id="lf"><label>E-poçt<input name="email" type="email" required autocomplete="username" inputmode="email"></label>
    <label>Parol<span class="pwrap"><input name="password" type="password" required autocomplete="current-password"><button type="button" class="eye" aria-label="Parolu göstər">${icon('eye')}</button></span></label>
    <button class="btn block">Daxil ol</button><p id="le" class="small" style="color:var(--bad)" role="alert"></p></form>
    ${SITE.googleClientId && p !== 'admin' ? '<div class="gsso"><span class="or">və ya</span><div id="gbtn"></div></div>' : ''}
    ${P.reg ? `<p class="small muted" style="text-align:center;margin:14px 0 0">${P.reg[1]} <a href="${P.reg[0]}" data-go="${P.reg[0]}">${P.reg[2]}</a></p>` : ''}${C && p === 'buyer' ? `<p class="small muted" style="text-align:center;margin:10px 0 0"><span>Hesabsız sifariş vermisən?</span> <a href="/track" data-go="/track">Sifarişi izlə</a></p>` : ''}</div>
    ${p !== 'admin' ? `<nav class="aswitch" aria-label="Kabinetlər"><a href="/login" data-go="/login" class="${p === 'buyer' ? 'on' : ''}">${icon('user')} Alıcı</a><a href="/seller/login" data-go="/seller/login" class="${p === 'seller' ? 'on' : ''}">${icon('store')} Satıcı</a></nav>` : ''}</div>`;
  pwEyes(view);
  $('#lf').onsubmit = async (e) => { e.preventDefault(); const b = e.target.querySelector('button.btn'); b.disabled = true;
    try { const r = await api('POST', '/auth/login', { ...Object.fromEntries(new FormData(e.target)), portal: p }); await loadMe();
      go(r.must_change_pw ? HOME[p] + '/security' : (q.next && !/login/.test(q.next) ? q.next : HOME[p])); }
    catch (err) { $('#le').textContent = err.message; b.disabled = false; } };
  if (SITE.googleClientId && p !== 'admin') googleButton($('#gbtn'), p, q);
}
/* Sign in with Google (Google Identity Services). Shown only when a client ID is set in site-config.js. */
let gsiLoad;
function googleButton(el, p, q) {
  if (!el) return;
  gsiLoad = gsiLoad || new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = res; s.onerror = rej; document.head.append(s); });
  gsiLoad.then(() => {
    if (!el.isConnected) return;
    google.accounts.id.initialize({ client_id: SITE.googleClientId, ux_mode: 'popup', callback: async (r) => {
      try { const out = await api('POST', '/auth/google', { credential: r.credential, portal: p }); await loadMe();
        go(out.must_change_pw ? HOME[p] + '/security' : (q.next && !/login/.test(q.next) ? q.next : HOME[p])); }
      catch (err) { $('#le').textContent = err.message; } } });
    const lang = (document.documentElement.lang || 'az');
    google.accounts.id.renderButton(el, { type: 'standard', theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', locale: lang, width: Math.min(el.clientWidth || 320, 400) });
  }).catch(() => { el.textContent = 'Google girişi yüklənmədi'; });
}
function pwEyes(root) { root.querySelectorAll('.pwrap .eye').forEach((b) => (b.onclick = () => { const i = b.previousElementSibling; const show = i.type === 'password'; i.type = show ? 'text' : 'password'; b.setAttribute('aria-label', show ? 'Parolu gizlət' : 'Parolu göstər'); })); }
on('/login', (q) => authPage('buyer', q));
on('/seller/login', (q) => authPage('seller', q));
on('/admin/login', (q) => authPage('admin', q));
async function logout() { await api('POST', '/auth/logout'); await loadMe(); go('/'); toast('Hesabdan çıxdınız'); }
on('/register', async () => {
  view.innerHTML = `<div class="authx buyer"><div class="authcard"><div class="ahead"><span class="aico">${icon('user')}</span><span class="kicker">Alıcı kabineti</span><h1>Qeydiyyat</h1><p class="muted small">Satıcı kimi qeydiyyat üçün <a href="/sell" data-go="/sell">Mağaza aç</a> səhifəsindən istifadə edin.</p></div>
    ${DEMO ? '<p class="banner small">Demo rejimi: hesab yalnız bu brauzerdə yaranır.</p>' : ''}<form id="rf"><label>Ad, soyad<input name="name" required autocomplete="name"></label><label>E-poçt<input name="email" type="email" required autocomplete="email" inputmode="email"></label>
    <label>Telefon<input name="phone" value="+994" required type="tel" inputmode="tel" autocomplete="tel"></label><label>Parol (ən az 8 simvol)<span class="pwrap"><input name="password" type="password" minlength="8" required autocomplete="new-password"><button type="button" class="eye" aria-label="Parolu göstər">${icon('eye')}</button></span></label>
    <button class="btn block">Qeydiyyatdan keç</button><p id="re" class="small" style="color:var(--bad)" role="alert"></p></form>
    <p class="small muted" style="text-align:center;margin:14px 0 0">Hesabınız var? <a href="/login" data-go="/login">Daxil ol</a></p></div></div>`;
  pwEyes(view);
  $('#rf').onsubmit = async (e) => { e.preventDefault(); try { await api('POST', '/auth/register', Object.fromEntries(new FormData(e.target))); await loadMe(); go('/account'); toast('Hesab yaradıldı'); } catch (err) { $('#re').textContent = err.message; } };
});

/* ---------------------------------------------------------------- password form (all three cabinets) */
function passwordPage(el, mustChange) {
  const first = !!S.me.user.no_password; // opened with Google: there is no current password to ask for
  el.innerHTML = `${mustChange ? '<div class="banner">Bu hesab müvəqqəti parolla açılıb. Davam etmək üçün öz parolunuzu təyin edin.</div>' : ''}
    <div class="cols"><form id="pwf" class="card"><h3 class="mt0">${first ? 'Parol təyin et' : 'Parolu dəyiş'}</h3>
    ${first ? '<p class="section-note">Hesabınız Google ilə açılıb. Parol təyin etsəniz, e-poçt və parolla da daxil ola bilərsiniz.</p>' : `<label>Cari parol<span class="pwrap"><input name="current_password" type="password" required autocomplete="current-password"><button type="button" class="eye" aria-label="Parolu göstər">${icon('eye')}</button></span></label>`}
    <label>Yeni parol (ən az 8 simvol)<span class="pwrap"><input name="new_password" type="password" minlength="8" required autocomplete="new-password"><button type="button" class="eye" aria-label="Parolu göstər">${icon('eye')}</button></span></label>
    <label>Yeni parol təkrar<input name="repeat" type="password" minlength="8" required autocomplete="new-password"></label>
    <button class="btn">Yadda saxla</button><p id="pwe" class="small" style="color:var(--bad)" role="alert"></p></form>
    <div class="card"><h3 class="mt0">${icon('lock', 'ic')} Təhlükəsizlik</h3><ul class="ticks small">
      <li>Hər kabinetin öz girişi var: alıcı, satıcı və admin hesabları bir-birinin kabinetinə daxil ola bilmir.</li>
      <li>Parol dəyişəndə digər cihazlardakı girişlər bağlanır.</li>
      <li>Bir neçə səhv cəhddən sonra giriş 10 dəqiqəlik bağlanır.</li>
      <li>Güclü parol: ən az 12 simvol, hərf, rəqəm və işarə.</li></ul></div></div>`;
  pwEyes(el);
  $('#pwf').onsubmit = async (e) => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target));
    if (d.new_password !== d.repeat) { $('#pwe').textContent = 'Yeni parollar eyni deyil'; return; }
    try { await api('POST', '/auth/password', { current_password: d.current_password || '', new_password: d.new_password }); await loadMe(); toast('Parol dəyişdirildi'); go(HOME[portal()] || '/'); }
    catch (err) { $('#pwe').textContent = err.message; } };
}

/* ---------------------------------------------------------------- buyer cabinet */
const BUYER_TABS = [['/account', 'Sifarişlərim', 'box'], ['/account/notifications', 'Bildirişlər', 'clock'], ['/account/security', 'Parol', 'lock']];
function buyerShell(cur, title) {
  if (portal() !== 'buyer') { go('/login?next=' + encodeURIComponent(cur)); return false; }
  const u = S.me.user;
  return cabinet(BUYER_TABS, cur, `<div class="who"><span class="sbrand"><img src="brand/lucemoon-logo.svg" alt="Lucemoon" width="123" height="28"><em>Alıcı</em></span><span class="store">${ava(u.name, u.id)}<span><b>${h(u.name)}</b><span>${h(u.email)}</span></span></span></div>`,
    h(u.email) + (u.phone ? ', ' + h(u.phone) : ''), title);
}
on('/account', async () => {
  const el = buyerShell('/account', 'Sifarişlərim'); if (!el) return;
  const orders = await api('GET', '/account/orders');
  el.innerHTML = orders.length ? orders.map((o) => `<div class="card" style="margin-bottom:12px"><div class="top2" style="display:flex;justify-content:space-between"><a class="onum" href="/order/${o.number}" data-go="/order/${o.number}">${h(o.number)}</a></div>${orderHtml(o)}</div>`).join('')
    : empty('box', 'Hələ sifariş yoxdur', 'İlk sifarişinizdən sonra statusu burada görəcəksiniz.', '<a class="btn" href="/s" data-go="/s">Kataloqa keç</a>');
});
on('/account/notifications', async () => {
  const el = buyerShell('/account/notifications', 'Bildirişlər'); if (!el) return;
  const notes = await api('GET', '/notifications'); await loadMe();
  el.innerHTML = notes.length ? `<div class="card list">${notes.slice(0, 30).map((n) => `<div><span>${h(n.text)}</span><span class="small muted">${date(n.created_at)}</span></div>`).join('')}</div>` : empty('clock', 'Bildiriş yoxdur', 'Sifarişin statusu dəyişəndə burada görünəcək.');
});
on('/account/security', async () => { const el = buyerShell('/account/security', 'Parol və təhlükəsizlik'); if (!el) return; passwordPage(el, !!S.me.user.must_change_pw); });

const storeInputs = (s = {}) => `<label>Mağaza adı<input name="store_name" required value="${h(s.store_name)}"></label><label>Hüquqi forma<select name="legal_type"><option value="company">Şirkət (MMC)</option><option value="entrepreneur" ${s.legal_type === 'entrepreneur' ? 'selected' : ''}>Fərdi sahibkar</option></select></label>
      <label>VÖEN<input name="voen" required inputmode="numeric" maxlength="10" value="${h(s.voen)}"></label><label>IBAN<input name="iban" required placeholder="AZ00XXXX…" autocapitalize="characters" value="${h(s.iban)}"></label><label>Hüquqi ünvan<input name="legal_address" required value="${h(s.legal_address)}"></label>
      <label>Əlaqə telefonu<input name="contact_phone" value="${h(s.contact_phone || '+994')}" required type="tel" inputmode="tel"></label>`;
on('/sell', async () => {
  if (portal() === 'seller') return go('/seller');
  view.innerHTML = `<section class="sellhero${SCENES['sell-hero'] ? ' withphoto' : ''}">${scene('sell-hero', '100vw', true)}<div><span class="kicker">${icon('store', 'ic')} Satıcılar üçün</span><h1>Mağazanı Lucemoon-da aç</h1><p>Müraciətdən sonra admin sənədləri yoxlayır. Təsdiqdən sonra məhsul yerləşdirib sifariş qəbul edə bilərsiniz.</p></div><div class="big">4–12%<small>yalnız satışdan komissiya</small></div></section>
   <div class="cols"><div class="stackv"><div class="perk">${ic('tag')}<span><b>Kateqoriyaya görə 4–12% komissiya</b>Yalnız satışdan tutulur</span></div>
    <div class="perk">${ic('wallet')}<span><b>Pul balansınıza keçir</b>Çatdırılmadan sonra gözləmə müddəti bitəndə</span></div>
    <div class="perk">${ic('truck')}<span><b>Öz çatdırılma qiymətiniz</b>Pulsuz çatdırılma həddini siz təyin edirsiniz</span></div>
    <div class="perk">${ic('lock')}<span><b>Ayrıca satıcı kabineti</b>Öz giriş ünvanı, öz parolu; hər işçiyə ayrıca hesab</span></div>
    <p class="small muted">Artıq mağazanız var? <a href="/seller/login" data-go="/seller/login">Satıcı kabinetinə daxil olun</a></p></div>
    <form id="sf" class="card">${DEMO ? '<div class="banner"><span>Demo rejimi: müraciət hələ heç yerə göndərilmir.</span> <span>Real VÖEN və IBAN yazmayın.</span></div>' : ''}<h3>Mağaza sahibinin hesabı</h3>
      <label>Ad, soyad<input name="name" required autocomplete="name"></label><label>E-poçt<input name="email" type="email" required autocomplete="email" inputmode="email"></label>
      <label>Telefon<input name="phone" value="+994" required type="tel" inputmode="tel" autocomplete="tel"></label>
      <label>Parol (ən az 8 simvol)<span class="pwrap"><input name="password" type="password" minlength="8" required autocomplete="new-password"><button type="button" class="eye" aria-label="Parolu göstər">${icon('eye')}</button></span></label>
      <h3>Mağaza</h3>${storeInputs()}<p class="small muted">Bu hesab yalnız satıcı kabinetinə daxil olur; alıcı hesabından ayrıdır. Sənəd yükləmə növbəti mərhələdədir.</p><button class="btn block">Müraciət göndər</button><p id="se" class="small" style="color:var(--bad)" role="alert"></p></form></div>`;
  pwEyes(view);
  $('#sf').onsubmit = async (e) => { e.preventDefault(); try { await api('POST', '/auth/register-seller', Object.fromEntries(new FormData(e.target))); await loadMe(); go('/seller'); toast('Müraciət göndərildi'); } catch (err) { $('#se').textContent = err.message; } };
});

/* ---------------------------------------------------------------- cabinet shell (seller and admin) */
const SELLER_TABS = [['/seller', 'Panel', 'chart'], ['/seller/products', 'Məhsullar', 'box'], ['/seller/products/new', 'Yeni məhsul', 'plus'], ['/seller/orders', 'Sifarişlər', 'truck'], ['/seller/finance', 'Maliyyə', 'wallet'], ['/seller/store', 'Mağaza', 'store'], ['/seller/staff', 'İşçilər', 'users'], ['/seller/security', 'Parol', 'lock']];
const ADMIN_TABS = [['/admin', 'Hesabat', 'chart'], ['/admin/sellers', 'Satıcılar', 'store'], ['/admin/moderation', 'Moderasiya', 'check'], ['/admin/orders', 'Sifarişlər', 'truck'], ['/admin/categories', 'Kateqoriyalar', 'grid'], ['/admin/settings', 'Komissiya', 'settings'], ['/admin/payouts', 'Ödənişlər', 'wallet'], ['/admin/audit', 'Audit', 'file'], ['/admin/security', 'Parol', 'lock']];
function cabinet(list, cur, who, kicker, title, extra = '', action = '', foot = '') {
  view.innerHTML = `<div class="cab"><nav class="side" aria-label="Kabinet menyusu">${who}<div class="snav">${list.map(([p, l, i]) => `<a href="${p}" data-go="${p}" class="${cur === p ? 'on' : ''}" ${cur === p ? 'aria-current="page"' : ''}>${icon(i)}<span>${l}</span></a>`).join('')}<button type="button" class="sout" data-logout>${icon('logout')}<span>Çıxış</span></button></div>${foot}</nav>
    <section class="cmain"><div class="head7"><div><h1>${h(title)}</h1><span class="muted">${kicker}</span></div>${action}</div>${extra}<div id="cv"></div></section></div>`;
  view.querySelectorAll('[data-logout]').forEach((b) => (b.onclick = logout));
  const on = view.querySelector('.snav a.on'), nav = view.querySelector('.snav'); // phone: the menu is a row that scrolls sideways, so bring the open item into view
  if (on && nav && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = Math.max(0, on.getBoundingClientRect().left - nav.getBoundingClientRect().left + nav.scrollLeft - (nav.clientWidth - on.offsetWidth) / 2);
  return $('#cv');
}
const R_SELLER = { owner: 'Sahib', manager: 'Menecer', warehouse: 'Anbar', accountant: 'Mühasib' };
// each role sees only the sections it may use (the server checks the same rules)
const roleIs = (...r) => !!(S.me && S.me.seller && r.includes(S.me.seller.member_role));
const sellerTabs = () => SELLER_TABS.filter(([p]) => (p === '/seller/finance' ? !roleIs('warehouse') : p === '/seller/products/new' ? !roleIs('accountant') : p === '/seller/store' ? roleIs('owner', 'manager') : true));
function sellerShell(cur, title, action = '') {
  if (portal() !== 'seller' || !S.me.seller) { go('/seller/login?next=' + encodeURIComponent(cur)); return false; }
  if (S.me.user.must_change_pw && cur !== '/seller/security') { go('/seller/security'); return false; }
  const s = S.me.seller;
  const banner = s.status === 'pending' ? '<div class="banner">Müraciətiniz yoxlanılır. Təsdiqdən sonra məhsul əlavə edə bilərsiniz.</div>' : s.status === 'rejected' ? `<div class="banner bad"><span>Müraciət rədd edilib: ${h(s.reject_reason)}</span>${roleIs('owner') ? ' <a href="/seller/store" data-go="/seller/store">Düzəldib yenidən göndər</a>' : ''}</div>` : s.status === 'suspended' ? `<div class="banner bad">Mağaza dayandırılıb: ${h(s.reject_reason)}</div>` : '';
  if (roleIs('accountant')) action = '';
  return cabinet(sellerTabs(), cur, `<div class="who"><span class="sbrand"><img src="brand/lucemoon-logo.svg" alt="Lucemoon" width="123" height="28"><em>Seller</em></span><span class="store">${ava(s.store_name, s.id)}<span><b>${h(s.store_name)}</b><span>${R_SELLER[s.member_role] || h(s.member_role)}</span></span></span></div>`, h(s.store_name) + ', ' + (R_SELLER[s.member_role] || h(s.member_role)).toLowerCase(), title, banner, action,
    s.rating ? `<div class="rcard"><span>Mağaza reytinqi</span><b>${(+s.rating).toFixed(1)} ${icon('star')}</b>${s.slug ? `<a href="/store/${s.slug}" data-go="/store/${s.slug}">Vitrinə bax ${ic('arrow')}</a>` : ''}</div>` : '');
}
function adminShell(cur, title, action = '') {
  if (portal() !== 'admin') { go('/admin/login?next=' + encodeURIComponent(cur)); return false; }
  return cabinet(ADMIN_TABS, cur, `<div class="who"><span class="sbrand"><img src="brand/lucemoon-logo.svg" alt="Lucemoon" width="123" height="28"><em>Admin</em></span><span class="store"><span class="ava" style="background:var(--night2)">${icon('shield', 'ic')}</span><span><b>Platforma</b><span>İdarəetmə paneli</span></span></span></div>`, 'Platforma idarəetməsi', title, '', action);
}
// a commission typed by hand: anything that is not a number from 0 to 50 is an error, never a silent 0% or a deleted rule
const pctIn = (v) => { const s = String(v).trim().replace(',', '.'), n = Number(s); if (s === '' || !(n >= 0 && n <= 50)) throw new Error('Faiz 0 ilə 50 arasında olmalıdır'); return Math.round(n * 100); };
const kpi = (label, value, i, cls = '') => `<div class="kpi ${cls}">${ic(i)}<span>${label}</span><b>${value}</b></div>`;
const bars = (rows, label, value) => { const max = Math.max(1, ...rows.map(value)); return rows.length ? `<div class="bars">${rows.map((r) => `<div class="row"><span>${h(label(r))}</span><b class="small">${azn(value(r))}</b><div class="track"><div class="b" style="width:${(value(r) / max) * 100}%"></div></div></div>`).join('')}</div>` : '<p class="muted">Hələ satış yoxdur</p>'; };
const selectBar = (id, opts, cur, label) => `<select id="${id}" aria-label="${label}">${opts.map(([v, l]) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;

/* ---------------------------------------------------------------- seller cabinet */
on('/seller', async () => {
  const el = sellerShell('/seller', 'Satıcı kabineti', '<a class="btn buy" href="/seller/products/new" data-go="/seller/products/new">' + icon('plus') + ' Yeni məhsul əlavə et</a>'); if (!el) return;
  const d = await api('GET', '/seller/dashboard');
  const [orders, prods] = await Promise.all([api('GET', '/seller/orders').catch(() => null), api('GET', '/seller/products').catch(() => null)]);
  const ACTIVE = ['paid', 'placed', 'accepted', 'packed', 'shipped'];
  const activeN = Object.entries(d.byStatus).filter(([k]) => ACTIVE.includes(k)).reduce((a, [, n]) => a + n, 0);
  const tag = (s) => { const m = { paid: ['Yeni', 'amber'], placed: ['Yeni', 'amber'], accepted: ['Hazırlanır', 'amber'], packed: ['Hazırlanır', 'amber'], shipped: ['Kuryerdə', 'blue'], delivered: ['Çatdırıldı', 'green'], completed: ['Çatdırıldı', 'green'], rejected: ['İmtina', 'red'], cancelled: ['Ləğv edilib', 'red'] }[s] || [STATUS[s] ? STATUS[s][0] : s, 'blue']; return `<span class="pill7 ${m[1]}">${h(m[0])}</span>`; };
  const k7 = (label, value, i, sub = '', cls = '') => `<div class="kpi7 ${cls}"><span class="kl">${label}<span class="ki">${ic(i)}</span></span><b>${value}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
  const fresh = (orders || []).filter((o) => ['paid', 'placed'].includes(o.status)), pack = (orders || []).filter((o) => o.status === 'accepted'), ship = (orders || []).filter((o) => o.status === 'packed'), rej = (prods || []).filter((p) => p.status === 'rejected');
  const sum = (o) => o.items.reduce((a, i) => a + i.qty * i.unit_price_qepik, 0) + (o.delivery_fee_qepik || 0);
  const job = (n, t, sub, path, btn, cls = '') => n ? `<li class="${cls}"><b class="jn">${n}</b><span><b>${t}</b><small>${h(sub)}</small></span><a class="btn ghost sm" href="${path}" data-go="${path}">${btn}</a></li>` : '';
  const jobs = [fresh.slice(0, 3).map((o) => `<li class="new"><span class="jd"></span><span><b>Yeni sifariş: ${azn(sum(o))}</b><small>${h(o.items[0] ? o.items[0].title : '')}${o.items.length > 1 ? ` +${o.items.length - 1}` : ''} • ${h(o.buyer_name)}</small></span><button class="btn buy sm" data-acc="${o.id}">Qəbul et</button></li>`).join(''),
    fresh.length > 3 ? job(fresh.length - 3, 'yeni sifariş də gözləyir', 'Hamısını sifarişlər səhifəsində gör', '/seller/orders', 'Bax') : '',
    job(pack.length, 'sifarişi qablaşdır', pack.slice(0, 2).map((o) => o.items[0] && o.items[0].title).join(', '), '/seller/orders?status=accepted', 'Bax'), job(ship.length, 'sifarişi göndər', ship.slice(0, 2).map((o) => o.items[0] && o.items[0].title).join(', '), '/seller/orders?status=packed', 'Bax'),
    job(d.lowStock.length, 'malın stoku azalıb', d.lowStock.slice(0, 2).map((p) => p.title).join(', '), '/seller/products', 'Stoku artır'), job(rej.length, 'məhsulu düzəlt', rej.slice(0, 2).map((p) => p.title).join(', '), '/seller/products?status=rejected', 'Düzəlt')].join('');
  el.innerHTML = `<section class="todo"><h2>Bu gün nə etməli</h2>${jobs ? `<ul>${jobs}</ul>` : '<p class="muted">Gözləyən iş yoxdur. Yeni sifariş gələndə burada görünəcək.</p>'}</section>
  <div class="kpis7">${k7('Satış, son 30 gün', azn(d.revenue_30d), 'chart', `${d.orders_30d} sifariş, orta çek ${azn(d.aov)}`)}${k7('Aktiv sifarişlər', activeN, 'truck', 'qəbul, hazırlıq və yolda')}
    ${d.balance ? k7('Çıxarıla bilən balans', azn(d.balance.available), 'wallet', `gözləmədə ${azn(d.balance.pending)}`, 'night') : k7('Orta çek', azn(d.aov), 'tag', 'son 30 gün')}${k7('Baxışdan sifarişə', (d.conversion * 100).toFixed(1) + '%', 'users', 'son 30 gün')}</div>
  <div class="dash7"><section class="card"><div class="ch"><h3>Son sifarişlər</h3><a href="/seller/orders" data-go="/seller/orders">Hamısı ${ic('arrow')}</a></div>
    ${orders && orders.length ? `<div class="tscroll"><table class="t7"><thead><tr><th>Sifariş</th><th>Alıcı</th><th>Məhsul</th><th class="num">Məbləğ</th><th>Status</th></tr></thead><tbody>${orders.slice(0, 6).map((o) => `<tr><td><span class="mono">${h(o.number)}</span><br><span class="small muted">${date(o.created_at)}</span></td><td>${h(o.buyer_name)}</td><td class="small">${h(o.items[0] ? o.items[0].title : '')}${o.items.length > 1 ? ` <span class="muted">+${o.items.length - 1}</span>` : ''}</td><td class="num"><b>${azn(o.items.reduce((a, i) => a + i.qty * i.unit_price_qepik, 0) + (o.delivery_fee_qepik || 0))}</b></td><td>${tag(o.status)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Hələ sifariş yoxdur</p>'}</section>
    <section class="card"><div class="ch"><h3>Stoku azalanlar</h3><a href="/seller/products" data-go="/seller/products">Məhsullar ${ic('arrow')}</a></div><div class="list">${d.lowStock.map((p) => `<div><a href="/seller/products/${p.id}" data-go="/seller/products/${p.id}">${h(p.title)}</a><span class="pill7 ${p.stock ? 'amber' : 'red'}">${p.stock} əd</span></div>`).join('') || '<p class="muted">Hamısı qaydasındadır</p>'}</div>
      <h3 class="sub7">Ən çox satılanlar</h3><div class="list">${d.top.map((t) => `<div><span>${h(t.title)}<br><span class="small muted">${t.qty} ədəd</span></span><b>${azn(t.revenue)}</b></div>`).join('') || '<p class="muted">Hələ satış yoxdur</p>'}</div></section></div>
  ${prods && prods.length && !roleIs('accountant') ? `<section class="card qedit"><div class="ch"><h3>Məhsul qiyməti və stok redaktəsi</h3><a href="/seller/products" data-go="/seller/products">Bütün məhsullar ${ic('arrow')}</a></div><p class="section-note">Qiymət və stok dəyişikliyi yenidən yoxlamaya getmir.</p>
    ${prods.filter((p) => p.status === 'approved').slice(0, 5).map((p) => `<form class="qrow" data-qe="${p.id}">${thumb(p)}<span class="qn"><b>${h(p.title)}</b><span class="mono small muted">${h(p.sku)}</span></span>
      <label>Qiymət, ₼<input name="price" value="${(p.price_qepik / 100).toFixed(2)}" inputmode="decimal"></label><label>Stok<input name="stock" value="${p.stock}" inputmode="numeric"></label><button class="btn night sm">Yadda saxla</button></form>`).join('')}</section>` : ''}
  ${roleIs('accountant') ? '' : `<section class="card newp"><span class="ni">${ic('plus')}</span><span><b>Yeni məhsul əlavə et</b><span class="muted">Kateqoriya, texniki göstəricilər, qiymət və şəkil. Təsdiqdən sonra kataloqda görünür.</span></span><a class="btn buy" href="/seller/products/new" data-go="/seller/products/new">Başla</a></section>`}`;
  el.querySelectorAll('[data-acc]').forEach((b) => (b.onclick = async () => { b.disabled = true; try { await api('POST', `/seller/orders/${b.dataset.acc}/status`, { to: 'accepted' }); toast('Sifariş qəbul edildi'); route(); } catch (e) { toast(e.message); b.disabled = false; } }));
  el.querySelectorAll('[data-qe]').forEach((f) => (f.onsubmit = async (e) => { e.preventDefault(); const v = Object.fromEntries(new FormData(f)); const b = f.querySelector('button'); b.disabled = true;
    try { await api('PATCH', '/seller/products/' + f.dataset.qe, v); toast('Yadda saxlanıldı'); } catch (err) { toast(err.message); } b.disabled = false; }));
});
on('/seller/products', async (q) => {
  const el = sellerShell('/seller/products', 'Məhsullar', '<a class="btn sm" href="/seller/products/new" data-go="/seller/products/new">' + icon('plus') + ' Yeni məhsul</a>'); if (!el) return;
  const list = await api('GET', '/seller/products' + qs({ status: q.status })); const ro = roleIs('accountant') ? 'disabled' : '';
  el.innerHTML = `<div class="toolbar">${selectBar('fs', [['', 'Bütün statuslar'], ['approved', 'Təsdiqlənib'], ['pending', 'Yoxlamada'], ['rejected', 'Rədd edilib'], ['draft', 'Qaralama'], ['archived', 'Arxiv']], q.status || '', 'Status')}<span class="muted grow">${list.length} məhsul</span></div>
    <p class="section-note">Qiyməti və stoku cədvəldə dəyişib xanadan çıxanda yadda saxlanır; bu dəyişikliklər yenidən yoxlamaya getmir.</p>
    ${list.length ? `<div class="tcard"><table class="stack"><thead><tr><th>Məhsul</th><th>Status</th><th>Qiymət, ₼</th><th>Stok</th><th></th></tr></thead><tbody>${list.map((p) => `<tr>
      <td data-l="Məhsul"><span class="pitem">${thumb(p)}<span><a href="/seller/products/${p.id}" data-go="/seller/products/${p.id}" style="font-weight:700">${h(p.title)}</a><br><span class="small muted">${h(p.sku)}, ${h(p.category_name)}</span></span></span>${p.reject_reason ? `<br><span class="small" style="color:var(--bad)">${h(p.reject_reason)}</span>` : ''}</td>
      <td data-l="Status">${st(p.status)}</td><td data-l="Qiymət, ₼"><input class="inline" data-price="${p.id}" value="${(p.price_qepik / 100).toFixed(2)}" inputmode="decimal" aria-label="Qiymət" ${ro}></td>
      <td data-l="Stok"><input class="inline" data-stock="${p.id}" value="${p.stock}" inputmode="numeric" aria-label="Stok" style="width:80px" ${ro}></td>
      <td data-l=""><span class="actions mt0"><button class="btn ghost sm" data-dup="${p.id}" ${ro}>Surət</button>${p.status === 'archived' ? `<button class="btn ghost sm" data-arc="${p.id}" data-v="restore" ${ro}>Bərpa</button>` : `<button class="btn ghost sm" data-arc="${p.id}" data-v="archived" ${ro}>Arxivə</button>`}</span></td></tr>`).join('')}</tbody></table></div>`
      : empty('box', 'Bu statusda məhsul yoxdur', 'Yeni məhsul əlavə edin və ya başqa statusu seçin.', '<a class="btn" href="/seller/products/new" data-go="/seller/products/new">Yeni məhsul</a>')}`;
  $('#fs').onchange = (e) => go('/seller/products' + qs({ status: e.target.value }));
  const patch = async (id, body) => { try { await api('PATCH', '/seller/products/' + id, body); toast('Yadda saxlanıldı'); } catch (e) { toast(e.message); } };
  el.querySelectorAll('[data-price]').forEach((i) => (i.onchange = () => patch(i.dataset.price, { price: i.value })));
  el.querySelectorAll('[data-stock]').forEach((i) => (i.onchange = () => patch(i.dataset.stock, { stock: i.value })));
  el.querySelectorAll('[data-arc]').forEach((b) => (b.onclick = async () => { await patch(b.dataset.arc, { status: b.dataset.v }); route(); }));
  el.querySelectorAll('[data-dup]').forEach((b) => (b.onclick = async () => { const r = await api('POST', `/seller/products/${b.dataset.dup}/duplicate`); toast('Surət yaradıldı, stoku və EAN-ı doldurun'); go('/seller/products/' + r.id); }));
});
async function imageToDataUrl(file) {
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
  const k = Math.min(1, 640 / Math.max(img.width, img.height)); const c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  let url = c.toDataURL('image/webp', 0.8); if (!url.startsWith('data:image/webp')) url = c.toDataURL('image/jpeg', 0.82); // strips EXIF too
  return url;
}
on('/seller/products/:id', async (q, id) => {
  const isNew = id === 'new';
  const el = sellerShell(isNew ? '/seller/products/new' : '/seller/products', isNew ? 'Yeni məhsul' : 'Məhsulu redaktə et'); if (!el) return;
  const [cats, p] = await Promise.all([api('GET', '/catalog/categories'), isNew ? null : api('GET', '/seller/products/' + id)]);
  const v = p || { category_id: cats[0].id, attrs: {}, warranty_months: 12, stock: 0 };
  let image = null;
  const prevImg = (src) => `<div class="thumb"><img src="${h(src)}" alt="Məhsul şəkli"></div>`;
  el.innerHTML = `${p && p.status === 'approved' ? '<div class="banner">Ad, təsvir və texniki göstəricilərdəki dəyişikliklər yenidən yoxlamaya gedir. Yalnız qiymət və stok üçün məhsullar cədvəlindən istifadə edin.</div>' : ''}
  <form id="pf" class="stackv"><div class="card"><h3 class="mt0">Əsas məlumat</h3><div class="row2"><label>Kateqoriya<select name="category_id" id="cat">${cats.map((c) => `<option value="${c.id}" ${c.id === v.category_id ? 'selected' : ''}>${h(c.name)}</option>`).join('')}</select></label>
    <label>Brend<input name="brand" list="brands" required value="${h(v.brand_name || '')}"></label></div>
    <label>Məhsulun adı<input name="title" required minlength="3" value="${h(v.title || '')}"></label>
    <div class="row2"><label>SKU (sizin kod)<input name="sku" required value="${h(v.sku || '')}"></label><label>Part nömrəsi<input name="part_number" value="${h(v.part_number || '')}"></label><label>EAN / barkod<input name="ean" inputmode="numeric" value="${h(v.ean || '')}"></label></div></div>
    <div class="card"><h3 class="mt0">Qiymət və stok</h3><div class="row2"><label>Qiymət, ₼ (ƏDV daxil)<input name="price" required inputmode="decimal" value="${v.price_qepik ? (v.price_qepik / 100).toFixed(2) : ''}"></label><label>Köhnə qiymət, ₼ (endirim üçün)<input name="compare_at" inputmode="decimal" value="${v.compare_at_qepik ? (v.compare_at_qepik / 100).toFixed(2) : ''}"></label>
      <label>Stok, əd<input name="stock" required inputmode="numeric" value="${v.stock}"></label><label>Zəmanət, ay<input name="warranty_months" required inputmode="numeric" value="${v.warranty_months}"></label><label>İstehsal ölkəsi<input name="country" required value="${h(v.country || '')}"></label></div></div>
    <div class="card"><h3 class="mt0">Texniki göstəricilər</h3><p class="section-note">Alıcılar bu göstəricilərə görə filtrləyir. Ulduzlu xanalar mütləqdir.</p><div id="attrs" class="row2"></div></div>
    <div class="card"><h3 class="mt0">Təsvir və şəkil</h3><label>Təsvir<textarea name="description" rows="4">${h(v.description || '')}</textarea></label>
    <label>Şəkil (JPG, PNG və ya WebP; 640 px-ə kiçildilir)<input type="file" id="img" accept="image/jpeg,image/png,image/webp"></label><div id="prev" style="max-width:200px">${v.image ? prevImg(v.image) : ''}</div></div>
    <div class="actions"><button class="btn">${isNew ? 'Yoxlamaya göndər' : 'Yadda saxla'}</button><a class="btn ghost" href="/seller/products" data-go="/seller/products">Ləğv et</a></div><p id="pe" class="small" style="color:var(--bad)" role="alert"></p></form>
  <datalist id="brands">${['ABB', 'Schneider Electric', 'Legrand', 'Hager', 'IEK', 'EKF', 'Philips', 'Osram', 'Feron', 'Bosch', 'Makita', 'DeWalt', 'Fluke', 'UNI-T', 'Huawei', 'Deye', 'Prysmian', 'Nexans', 'Viko', 'Ingco'].map((b) => `<option>${b}</option>`).join('')}</datalist>`;
  const drawAttrs = () => {
    const c = cats.find((x) => x.id === +$('#cat').value);
    $('#attrs').innerHTML = c.attributes.map((a) => { const cur = v.category_id === c.id ? v.attrs[a.key] : undefined; const lab = `${h(a.label)}${a.unit ? ', ' + h(a.unit) : ''}${a.required ? ' *' : ''}`;
      if (a.type === 'enum') return `<label>${lab}<select name="attr_${a.key}" ${a.required ? 'required' : ''}><option value="">—</option>${a.enum_values.map((x) => `<option value="${h(x)}" ${String(cur) === x ? 'selected' : ''}>${h(x)}</option>`).join('')}</select></label>`;
      if (a.type === 'bool') return `<label class="check"><input type="checkbox" name="attr_${a.key}" ${cur ? 'checked' : ''}> ${lab}</label>`;
      return `<label>${lab}<input name="attr_${a.key}" ${a.type === 'number' ? 'inputmode="decimal"' : ''} ${a.required ? 'required' : ''} value="${h(cur ?? '')}"></label>`; }).join('');
  };
  drawAttrs(); $('#cat').onchange = drawAttrs;
  $('#img').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; if (f.size > 8e6) return toast('Fayl çox böyükdür'); image = await imageToDataUrl(f); $('#prev').innerHTML = prevImg(image); };
  $('#pf').onsubmit = async (e) => {
    e.preventDefault(); const fd = new FormData(e.target); const body = { attributes: {} };
    const c = cats.find((x) => x.id === +fd.get('category_id'));
    for (const [k, val] of fd.entries()) if (!k.startsWith('attr_')) body[k] = val;
    for (const a of c.attributes) body.attributes[a.key] = a.type === 'bool' ? fd.get('attr_' + a.key) === 'on' : fd.get('attr_' + a.key);
    if (image) body.image = image;
    try { if (isNew) await api('POST', '/seller/products', body); else await api('PUT', '/seller/products/' + id, body); const cs = (S.cats.find((c) => c.id === +body.category_id) || {}).slug;
      const has360 = !!autoJob({ category_slug: cs, attrs: body.attributes || {}, title: body.title, brand_name: body.brand });
      toast(isNew ? (has360 ? 'Məhsul yoxlamaya göndərildi, 360° baxışı avtomatik hazırlandı' : 'Məhsul yoxlamaya göndərildi') : 'Yadda saxlanıldı'); go('/seller/products'); }
    catch (err) { $('#pe').textContent = err.message; }
  };
});
on('/seller/orders', async (q) => {
  const el = sellerShell('/seller/orders', 'Sifarişlər'); if (!el) return;
  const list = await api('GET', '/seller/orders' + qs({ status: q.status }));
  el.innerHTML = `<div class="toolbar">${selectBar('os', [['', 'Bütün statuslar'], ...['paid', 'placed', 'accepted', 'packed', 'shipped', 'delivered', 'completed', 'rejected', 'cancelled'].map((s) => [s, STATUS[s][0]])], q.status || '', 'Status')}<span class="muted grow">${list.length} sifariş</span></div>
  ${list.map((o) => `<div class="ocard"><div class="top2"><span><span class="onum">${h(o.number)}</span><br><span class="small muted">${date(o.created_at)}</span></span>${st(o.status)}</div>
    <div class="actions mt0" style="margin-top:8px"><span class="tag">${o.payment_method === 'card' ? 'Kartla ödənilib' : 'Qapıda nağd'}</span><span class="tag">${o.delivery_method === 'pickup' ? 'Özü götürəcək' : 'Çatdırılma'}</span></div>
    <p class="small" style="margin:10px 0 0">${ic('user')} <b>${h(o.buyer_name)}</b>, <a href="tel:${h(o.buyer_phone)}">${h(o.buyer_phone)}</a><br><span class="muted">${h([o.city, o.address].filter(Boolean).join(', '))}</span></p>
    <div class="lines">${o.items.map((i) => `<div><span>${h(i.title)}<br><span class="small muted">${h(i.sku)}, ${i.qty} × ${azn(i.unit_price_qepik)}</span></span><span>${azn(i.qty * i.unit_price_qepik)}</span></div>`).join('')}
      <div><span class="muted">Çatdırılma</span><span>${azn(o.delivery_fee_qepik)}</span></div><div><span class="muted">Platforma komissiyası</span><span>−${azn(o.commission_qepik)}</span></div></div>
    ${o.tracking ? `<p class="small">İzləmə: ${h(o.tracking)}</p>` : ''}${o.reject_reason ? `<p class="small" style="color:var(--bad)">Səbəb: ${h(o.reject_reason)}</p>` : ''}
    ${o.next.length ? `<div class="actions">${o.next.map((to) => `<button class="btn sm ${to === 'rejected' || to === 'cancelled' ? 'ghost' : ''}" data-so="${o.id}" data-to="${to}" data-dm="${o.delivery_method}">${ACT[to]}</button>`).join('')}</div>` : ''}</div>`).join('')
    || empty('truck', 'Sifariş yoxdur', 'Yeni sifariş gələndə burada görünəcək və bildiriş alacaqsınız.')}`;
  $('#os').onchange = (e) => go('/seller/orders' + qs({ status: e.target.value }));
  el.querySelectorAll('[data-so]').forEach((b) => (b.onclick = async () => {
    const to = b.dataset.to; let extra = {};
    if (to === 'rejected') { const r = await ask('İmtina səbəbi', [{ name: 'reason', label: 'Alıcıya göstəriləcək səbəb', required: true }], 'İmtina et'); if (!r) return; extra = r; }
    if (to === 'shipped' && b.dataset.dm !== 'pickup') { const r = await ask('Göndəriş', [{ name: 'tracking', label: 'İzləmə nömrəsi və ya kuryerin adı', required: true }], 'Göndərildi'); if (!r) return; extra = r; }
    try { await api('POST', `/seller/orders/${b.dataset.so}/status`, { to, ...extra }); toast('Status yeniləndi'); route(); } catch (e) { toast(e.message); }
  }));
});
const KIND = { sale: 'Satış (komissiya çıxılmaqla)', cod_commission: 'Qapıda ödəniş: platforma komissiyası', payout: 'Bank hesabına ödəniş', refund: 'Geri qaytarma' };
on('/seller/finance', async () => {
  const el = sellerShell('/seller/finance', 'Maliyyə'); if (!el) return;
  const d = await api('GET', '/seller/finance');
  el.innerHTML = `<div class="kpis">${kpi('Çıxarıla bilən', azn(d.balance.available), 'wallet', 'hl')}${kpi(`Gözləmədə (${d.hold_days} gün)`, azn(d.balance.pending), 'clock')}${kpi('Köçürülür', azn(d.balance.in_transit), 'truck')}${kpi('Ödənilib', azn(d.balance.paid), 'check')}${kpi('Ödənilmiş komissiya', azn(d.commission_total), 'tag', 'acc')}</div>
    <p class="section-note" style="margin-top:0">Əsas komissiya dərəcəniz: ${pct(d.commission_bps)} (bəzi kateqoriyalarda fərqli ola bilər). Kartla satışın pulu çatdırılmadan ${d.hold_days} gün sonra çıxarıla bilən olur. Qapıda nağd satışlarda komissiya balansdan çıxılır.</p>
    <div class="sec"><h2>Əməliyyatlar</h2></div>${d.entries.length ? `<div class="tcard scroll"><table class="stack"><thead><tr><th>Tarix</th><th>Növ</th><th>Sifariş</th><th class="num">Məbləğ</th><th>Əlçatan</th></tr></thead><tbody>${d.entries.map((e) => `<tr><td data-l="Tarix">${date(e.created_at)}</td><td data-l="Növ">${KIND[e.kind] || e.kind}</td><td data-l="Sifariş">${h(e.number || '')}</td><td data-l="Məbləğ" class="num" style="color:${e.amount_qepik < 0 ? 'var(--bad)' : 'var(--ok)'};font-weight:700">${azn(e.amount_qepik)}</td><td data-l="Əlçatan">${date(e.available_at)}</td></tr>`).join('')}</tbody></table></div>` : empty('wallet', 'Əməliyyat yoxdur', 'İlk satışdan sonra burada görünəcək.')}
    <div class="sec"><h2>Ödənişlər</h2></div>${d.payouts.length ? `<div class="tcard"><table>${d.payouts.map((p) => `<tr><td>#${p.id}</td><td>${date(p.created_at)}</td><td>${st(p.status === 'paid' ? 'succeeded' : 'pending')}</td><td class="num">${azn(p.amount_qepik)}</td></tr>`).join('')}</table></div>` : empty('wallet', 'Hələ ödəniş yoxdur', 'Admin ödəniş yaradanda bank hesabınıza köçürüləcək.')}`;
});
on('/seller/store', async () => {
  const el = sellerShell('/seller/store', 'Mağaza'); if (!el) return;
  const s = await api('GET', '/seller/store');
  if (s.status === 'rejected' && roleIs('owner')) {
    el.innerHTML = `<form id="raf" class="card" style="max-width:680px"><h3 class="mt0">Müraciəti düzəlt</h3>${storeInputs(s)}<button class="btn">Yenidən göndər</button><p id="rae" class="small" style="color:var(--bad)" role="alert"></p></form>`;
    $('#raf').onsubmit = async (e) => { e.preventDefault(); try { await api('PUT', '/seller/apply', Object.fromEntries(new FormData(e.target))); await loadMe(); go('/seller'); toast('Müraciət göndərildi'); } catch (err) { $('#rae').textContent = err.message; } };
    return;
  }
  el.innerHTML = `<form id="stf" class="card" style="max-width:680px"><div class="store" style="margin-bottom:12px">${ava(s.store_name, s.id)}<span><b>${h(s.store_name)}</b><br><span class="small muted">VÖEN ${h(s.voen)}, IBAN ${h(s.iban)}</span></span></div>
    <h3>Çatdırılma</h3><div class="row2"><label>Çatdırılma qiyməti, ₼<input name="delivery_fee" inputmode="decimal" value="${(s.delivery_fee_qepik / 100).toFixed(2)}"></label><label>Bu məbləğdən pulsuz, ₼<input name="free_delivery_from" inputmode="decimal" value="${(s.free_delivery_from_qepik / 100).toFixed(2)}"></label></div>
    <label>Özün götür ünvanı (boş qalsa, seçim göstərilmir)<input name="pickup_address" value="${h(s.pickup_address)}"></label>
    <h3>Alıcılar üçün</h3><label>Mağaza haqqında<textarea name="description" rows="3">${h(s.description)}</textarea></label><label>Qaytarma qaydası<textarea name="return_policy" rows="3">${h(s.return_policy)}</textarea></label>
    <button class="btn">Yadda saxla</button><p id="ste" class="small" style="color:var(--bad)" role="alert"></p></form>`;
  $('#stf').onsubmit = async (e) => { e.preventDefault(); try { await api('PUT', '/seller/store', Object.fromEntries(new FormData(e.target))); toast('Yadda saxlanıldı'); } catch (err) { $('#ste').textContent = err.message; } };
});
on('/seller/staff', async () => {
  const el = sellerShell('/seller/staff', 'İşçilər'); if (!el) return;
  const list = await api('GET', '/seller/staff'); const owner = S.me.seller.member_role === 'owner';
  el.innerHTML = `<div id="tmp"></div><div class="cols"><div class="card"><h3 class="mt0">Komanda</h3><div class="list">${list.map((u) => `<div><span class="store">${ava(u.name, u.id || 0)}<span>${h(u.name)}<br><span class="small muted">${h(u.email)}</span></span></span>
      <span class="row-actions"><span class="tag">${R_SELLER[u.role]}</span>${owner && u.role !== 'owner' ? `<button class="btn ghost sm" data-rst="${u.id}" title="Yeni müvəqqəti parol">${icon('key')}<span class="sr">Parolu sıfırla</span></button><button class="btn ghost sm" data-rmv="${u.id}">Sil</button>` : ''}</span></div>`).join('')}</div></div>
    ${owner ? `<form id="sff" class="card"><h3 class="mt0">İşçi əlavə et</h3><p class="section-note" style="margin-top:0">Hər işçiyə ayrıca hesab və müvəqqəti parol yaradılır. İşçi ilk girişdə öz parolunu təyin edir. Anbar işçisi maliyyəni görmür, mühasib məhsul dəyişə bilmir.</p>
    <label>Ad, soyad<input name="name" required></label><label>E-poçt<input name="email" type="email" required inputmode="email"></label><label>Rol<select name="role"><option value="manager">Menecer</option><option value="warehouse">Anbar</option><option value="accountant">Mühasib</option></select></label><button class="btn">Hesab yarat</button><p id="sfe" class="small" style="color:var(--bad)" role="alert"></p></form>`
    : '<div class="card"><p class="muted">Komandanı yalnız mağaza sahibi idarə edir.</p></div>'}</div>`;
  const showTemp = (email, pw) => { $('#tmp').innerHTML = `<div class="banner tempw"><b>${h(email)}</b> üçün müvəqqəti parol, yalnız indi göstərilir:<code data-notr>${h(pw)}</code><button class="btn ghost sm" id="cpy">Kopyala</button><span class="small">İşçiyə özünüz çatdırın; giriş ünvanı: Satıcı kabineti. İlk girişdə parolu dəyişməlidir.</span></div>`;
    $('#cpy').onclick = async () => { try { await navigator.clipboard.writeText(pw); toast('Kopyalandı'); } catch { toast('Əl ilə kopyalayın'); } }; window.scrollTo(0, 0); };
  const f = $('#sff'); if (f) f.onsubmit = async (e) => { e.preventDefault(); try { const r = await api('POST', '/seller/staff', Object.fromEntries(new FormData(e.target))); await route(); showTemp(r.email, r.temp_password); } catch (err) { $('#sfe').textContent = err.message; } };
  el.querySelectorAll('[data-rst]').forEach((b) => (b.onclick = async () => { const u = list.find((x) => x.id === +b.dataset.rst); const r = await api('POST', `/seller/staff/${b.dataset.rst}/reset`); showTemp(u.email, r.temp_password); }));
  el.querySelectorAll('[data-rmv]').forEach((b) => (b.onclick = async () => { await api('POST', `/seller/staff/${b.dataset.rmv}/remove`); toast('İşçi silindi, girişi bağlandı'); route(); }));
});
on('/seller/security', async () => { const el = sellerShell('/seller/security', 'Parol və təhlükəsizlik'); if (!el) return; passwordPage(el, !!S.me.user.must_change_pw); });

/* ---------------------------------------------------------------- admin */
on('/admin/security', async () => { const el = adminShell('/admin/security', 'Parol və təhlükəsizlik'); if (!el) return; passwordPage(el, false); });
on('/admin', async () => {
  const el = adminShell('/admin', 'Hesabat'); if (!el) return;
  const d = await api('GET', '/admin/reports');
  el.innerHTML = `<div class="kpis">${kpi('Dövriyyə (GMV)', azn(d.gmv), 'chart', 'hl')}${kpi('Sifarişlər', d.orders, 'truck')}${kpi('Qazanılmış komissiya', azn(d.commission_earned), 'wallet', 'acc')}${kpi('Gözlənilən komissiya', azn(d.commission_expected), 'clock')}${kpi('Aktiv satıcılar', d.sellers.approved || 0, 'store')}</div>
    ${d.pending.sellers || d.pending.products ? `<div class="banner">Yoxlama gözləyir: <a href="/admin/sellers?status=pending" data-go="/admin/sellers?status=pending">${d.pending.sellers} satıcı</a>, <a href="/admin/moderation" data-go="/admin/moderation">${d.pending.products} məhsul</a></div>` : ''}
    <div class="cols"><div class="card"><h3 class="mt0">Kateqoriyalar üzrə satış</h3>${bars(d.topCats, (r) => r.name, (r) => r.revenue)}</div><div class="card"><h3 class="mt0">Satıcılar üzrə dövriyyə</h3>${bars(d.bySeller, (r) => r.store_name + ', ' + r.orders + ' sifariş', (r) => r.gmv)}</div></div>
    <p class="section-note" style="margin-top:12px">Qazanılmış komissiya çatdırılmış sifarişlərdən hesablanır; gözlənilən isə aktiv sifarişlərin hamısını əhatə edir.</p>`;
});
on('/admin/sellers', async (q) => {
  const el = adminShell('/admin/sellers', 'Satıcılar'); if (!el) return;
  const list = await api('GET', '/admin/sellers' + qs({ status: q.status }));
  el.innerHTML = `<div class="toolbar">${selectBar('ss', [['', 'Bütün statuslar'], ...['pending', 'approved', 'rejected', 'suspended'].map((s) => [s, STATUS[s][0]])], q.status || '', 'Status')}<span class="muted grow">${list.length} satıcı</span></div>
  ${list.map((s) => `<div class="ocard"><div class="top2"><span class="store">${ava(s.store_name, s.id)}<span><b>${h(s.store_name)}</b><br><span class="small muted">${s.legal_type === 'company' ? 'Şirkət' : 'Fərdi sahibkar'}, ${s.products} aktiv məhsul</span></span></span>${st(s.status)}</div>
    <dl class="kvs"><div><dt>VÖEN</dt><dd>${h(s.voen)}</dd></div><div><dt>IBAN</dt><dd class="mono">${h(s.iban)}</dd></div><div><dt>Sahib</dt><dd>${h(s.owner_name)}<small>${h(s.owner_email)}</small></dd></div><div><dt>Əlaqə</dt><dd>${h(s.contact_phone)}<small>${h(s.legal_address)}</small></dd></div></dl>
    ${s.reject_reason ? `<p class="small" style="color:var(--bad)">Səbəb: ${h(s.reject_reason)}</p>` : ''}
    <div class="actions"><label class="check"><input type="checkbox" data-trust="${s.id}" ${s.trusted ? 'checked' : ''}> Etibarlı (məhsullar yoxlamasız dərc olunur)</label>
      <label class="check">Fərdi komissiya, %<input class="inline" style="width:80px" data-comm="${s.id}" value="${s.commission_bps != null ? s.commission_bps / 100 : ''}" placeholder="—" inputmode="decimal"></label></div>
    <div class="actions">${s.status !== 'approved' ? `<button class="btn sm buy" data-dec="approve" data-id="${s.id}">${icon('check')} Təsdiqlə</button>` : ''}${s.status === 'pending' ? `<button class="btn sm danger" data-dec="reject" data-id="${s.id}">Rədd et</button>` : ''}${s.status === 'approved' ? `<button class="btn sm danger" data-dec="suspend" data-id="${s.id}">Dayandır</button>` : ''}</div></div>`).join('')
    || empty('store', 'Satıcı yoxdur', 'Bu statusda satıcı tapılmadı.')}`;
  $('#ss').onchange = (e) => go('/admin/sellers' + qs({ status: e.target.value }));
  el.querySelectorAll('[data-dec]').forEach((b) => (b.onclick = async () => {
    let body = { decision: b.dataset.dec };
    if (b.dataset.dec !== 'approve') { const r = await ask(b.dataset.dec === 'reject' ? 'Rədd səbəbi' : 'Dayandırma səbəbi', [{ name: 'reason', label: 'Satıcıya göstəriləcək səbəb', required: true }]); if (!r) return; body = { ...body, ...r }; }
    await api('POST', `/admin/sellers/${b.dataset.id}/decision`, body); toast('Yeniləndi'); route();
  }));
  el.querySelectorAll('[data-trust]').forEach((c) => (c.onchange = async () => { await api('PUT', '/admin/sellers/' + c.dataset.trust, { trusted: c.checked }); toast('Yeniləndi'); }));
  el.querySelectorAll('[data-comm]').forEach((i) => (i.onchange = async () => { try { await api('PUT', '/admin/sellers/' + i.dataset.comm, { commission_bps: i.value.trim() === '' ? null : pctIn(i.value) }); toast('Komissiya yeniləndi'); } catch (e) { toast(e.message); } }));
});
on('/admin/moderation', async () => {
  const el = adminShell('/admin/moderation', 'Moderasiya'); if (!el) return;
  const list = await api('GET', '/admin/moderation');
  el.innerHTML = list.length ? `<p class="section-note">${list.length} məhsul yoxlama gözləyir. Texniki göstəriciləri və təsviri yoxlayın, sonra qərar verin.</p>` + list.map((p) => `<div class="ocard mod"><div class="modhead">${thumb(p)}<div>
    <span class="brand">${h(p.brand_name)}, ${h(p.category_name)}</span><b class="mt">${h(p.title)}</b><span class="small muted">${h(p.seller_name)}, <b style="color:var(--ink)">${azn(p.price_qepik)}</b>, stok ${p.stock}</span></div>${st("pending")}</div>
    <div class="specs">${p.specs.map((s) => `<div><span>${h(s.label)}</span><b>${s.value === undefined ? '—' : h(s.value) + (s.unit ? ' ' + h(s.unit) : '')}</b></div>`).join('')}</div><div class="moddesc"><span class="kicker">Satıcının təsviri</span><p>${sentences(p.description)}</p></div>
    <div class="actions"><button class="btn sm buy" data-pd="approve" data-id="${p.id}">${icon('check')} Təsdiqlə</button><button class="btn sm danger" data-pd="reject" data-id="${p.id}">Rədd et</button></div></div>`).join('') : empty('check', 'Yoxlanacaq məhsul yoxdur', 'Satıcılar yeni məhsul əlavə edəndə burada görünəcək.')
    || empty('check', 'Hər şey yoxlanılıb', 'Yoxlama gözləyən məhsul yoxdur.');
  el.querySelectorAll('[data-pd]').forEach((b) => (b.onclick = async () => {
    let body = { decision: b.dataset.pd };
    if (b.dataset.pd === 'reject') { const r = await ask('Rədd səbəbi', [{ name: 'reason', label: 'Satıcı nəyi düzəltməlidir?', required: true }]); if (!r) return; body = { ...body, ...r }; }
    await api('POST', `/admin/products/${b.dataset.id}/decision`, body); toast('Yeniləndi'); route();
  }));
});
on('/admin/orders', async () => {
  const el = adminShell('/admin/orders', 'Sifarişlər'); if (!el) return;
  const list = await api('GET', '/admin/orders');
  el.innerHTML = list.length ? `<div class="tcard scroll"><table class="stack"><thead><tr><th>Sifariş</th><th>Mağaza</th><th>Status</th><th class="num">Məbləğ</th><th class="num">Komissiya</th><th>Müdaxilə</th></tr></thead><tbody>${list.map((o) => `<tr><td data-l="Sifariş"><b>${h(o.number)}</b><br><span class="small muted">${date(o.created_at)}, ${o.payment_method === 'card' ? 'kart' : 'nağd'}</span></td><td data-l="Mağaza">${h(o.store_name)}</td><td data-l="Status">${st(o.status)}</td>
    <td data-l="Məbləğ" class="num">${azn(o.items_qepik + o.delivery_fee_qepik)}</td><td data-l="Komissiya" class="num">${azn(o.commission_qepik)}</td><td data-l="Müdaxilə">${o.next.filter((t) => ['cancelled', 'completed', 'delivered'].includes(t)).map((t) => `<button class="btn ghost sm" data-ao="${o.id}" data-to="${t}">${ACT[t]}</button>`).join(' ')}</td></tr>`).join('')}</tbody></table></div>`
    : empty('truck', 'Sifariş yoxdur', 'Platformada hələ sifariş verilməyib.');
  el.querySelectorAll('[data-ao]').forEach((b) => (b.onclick = async () => { try { await api('POST', `/admin/seller-orders/${b.dataset.ao}/status`, { to: b.dataset.to }); toast('Yeniləndi'); route(); } catch (e) { toast(e.message); } }));
});
on('/admin/categories', async () => {
  const el = adminShell('/admin/categories', 'Kateqoriyalar'); if (!el) return;
  const cats = await api('GET', '/admin/categories');
  const T = { number: 'Rəqəm', enum: 'Siyahı', bool: 'Bəli/Xeyr', text: 'Mətn' };
  el.innerHTML = `<p class="section-note" style="margin-top:0">Hər kateqoriyanın texniki göstərici şablonu satıcının məhsul formasını və alıcının filtrlərini müəyyən edir.</p><div class="facets" style="position:static;transform:none;max-height:none;box-shadow:none;border-radius:var(--r)">${cats.map((c) => `<details><summary><span class="store"><span class="ico" style="width:36px;height:36px">${icon(c.icon)}</span><span>${h(c.name)}<br><span class="small muted" style="font-weight:500">${c.attributes.length} göstərici, komissiya: ${c.commission_bps != null ? pct(c.commission_bps) : 'əsas'}</span></span></span></summary>
    <div class="tcard scroll"><table><thead><tr><th>Açar</th><th>Ad</th><th>Növ</th><th>Vahid / dəyərlər</th><th>Filtr</th><th>Mütləq</th></tr></thead>${c.attributes.map((a) => `<tr><td>${h(a.key)}</td><td>${h(a.label)}</td><td>${T[a.type]}</td><td>${h(a.unit || '')}${a.enum_values ? h(a.enum_values.join(', ')) : ''}</td><td>${a.filterable ? 'Bəli' : ''}</td><td>${a.required ? 'Bəli' : ''}</td></tr>`).join('')}</table></div>
    <div class="actions"><label class="check">Kateqoriya komissiyası, %<input class="inline" style="width:80px" data-cc="${c.id}" value="${c.commission_bps != null ? c.commission_bps / 100 : ''}" placeholder="əsas" inputmode="decimal"></label></div>
    <form class="row2 card" data-af="${c.id}" style="margin:10px 0"><label>Açar (latın)<input name="key" required pattern="[a-z][a-z0-9_]*"></label><label>Ad<input name="label" required></label><label>Növ<select name="type"><option value="number">Rəqəm</option><option value="enum">Siyahı</option><option value="bool">Bəli/Xeyr</option><option value="text">Mətn</option></select></label>
      <label>Vahid<input name="unit"></label><label>Siyahı dəyərləri (vergüllə)<input name="enum_values"></label><label class="check"><input type="checkbox" name="filterable" checked> Filtrdə göstər</label><label class="check"><input type="checkbox" name="required"> Mütləq</label><button class="btn sm">${icon('plus')} Göstərici əlavə et</button></form></details>`).join('')}</div>`;
  el.querySelectorAll('[data-cc]').forEach((i) => (i.onchange = async () => { try { await api('PUT', `/admin/categories/${i.dataset.cc}/commission`, { pct_bps: i.value.trim() === '' ? null : pctIn(i.value) }); toast('Komissiya yeniləndi'); } catch (e) { toast(e.message); } }));
  el.querySelectorAll('[data-af]').forEach((f) => (f.onsubmit = async (e) => { e.preventDefault(); const d = Object.fromEntries(new FormData(f)); d.filterable = !!d.filterable; d.required = !!d.required;
    try { await api('POST', `/admin/categories/${f.dataset.af}/attributes`, d); toast('Göstərici əlavə edildi'); route(); } catch (err) { toast(err.message); } }));
});
on('/admin/settings', async () => {
  const el = adminShell('/admin/settings', 'Komissiya və ayarlar'); if (!el) return;
  const s = await api('GET', '/admin/settings');
  el.innerHTML = `<form id="setf" class="card" style="max-width:560px"><div class="row2"><label>Əsas komissiya, %<input name="c" inputmode="decimal" value="${s.default_commission_bps / 100}"></label><label>Gözləmə müddəti, gün<input name="hold" inputmode="numeric" value="${s.hold_days}"></label></div>
    <div class="banner">Komissiya qaydası: satıcıya fərdi faiz, sonra kateqoriya faizi, sonra əsas faiz. ƏDV dərəcəsi (${pct(s.vat_bps)}) qiymətlərə daxildir, ayrıca hesablanmır. Gözləmə müddəti çatdırılmadan sonra satıcı pulunun saxlandığı gündür.</div><button class="btn">Yadda saxla</button></form>`;
  $('#setf').onsubmit = async (e) => { e.preventDefault(); const f = new FormData(e.target); try { await api('PUT', '/admin/settings', { default_commission_bps: pctIn(f.get('c')), hold_days: String(f.get('hold')).trim() }); toast('Yadda saxlanıldı'); } catch (err) { toast(err.message); } };
});
on('/admin/payouts', async () => {
  const el = adminShell('/admin/payouts', 'Satıcılara ödənişlər', `<span class="actions mt0"><button class="btn ghost sm" id="rel">${icon('clock')} Gözləməni bitir (test)</button><button class="btn soft sm" id="csv">${icon('file')} Bank faylı (CSV)</button></span>`); if (!el) return;
  const d = await api('GET', '/admin/payouts');
  el.innerHTML = `<textarea id="csvOut" rows="5" hidden readonly style="margin-bottom:12px" aria-label="CSV"></textarea>
    <div class="tcard scroll"><table class="stack"><thead><tr><th>Mağaza</th><th class="num">Çıxarıla bilən</th><th class="num">Gözləmədə</th><th class="num">Köçürülür</th><th></th></tr></thead><tbody>${d.sellers.map((s) => `<tr><td data-l="Mağaza"><b>${h(s.store_name)}</b><br><span class="small muted">${h(s.iban)}</span></td><td data-l="Çıxarıla bilən" class="num"><b>${azn(s.available)}</b></td><td data-l="Gözləmədə" class="num">${azn(s.pending)}</td><td data-l="Köçürülür" class="num">${azn(s.in_transit)}</td>
    <td data-l="">${s.available > 0 ? `<button class="btn sm" data-po="${s.id}">Ödəniş yarat</button>` : ''}</td></tr>`).join('')}</tbody></table></div>
    <div class="sec"><h2>Ödənişlər</h2></div>${d.payouts.length ? `<div class="tcard"><table class="stack"><tbody>${d.payouts.map((p) => `<tr><td data-l="Ödəniş">#${p.id} ${h(p.store_name)}</td><td data-l="Tarix">${date(p.created_at)}</td><td data-l="Status">${p.status === 'paid' ? st('succeeded') : '<span class="st warn">Bank köçürməsi gözlənilir</span>'}</td><td data-l="Məbləğ" class="num"><b>${azn(p.amount_qepik)}</b></td><td data-l="">${p.status === 'approved' ? `<button class="btn sm buy" data-paid="${p.id}">Ödənildi</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : empty('wallet', 'Hələ ödəniş yoxdur', 'Çıxarıla bilən balansı olan satıcıya “Ödəniş yarat” ilə başlayın.')}`;
  el.querySelectorAll('[data-po]').forEach((b) => (b.onclick = async () => { try { await api('POST', '/admin/payouts', { seller_id: +b.dataset.po }); toast('Ödəniş yaradıldı'); route(); } catch (e) { toast(e.message); } }));
  el.querySelectorAll('[data-paid]').forEach((b) => (b.onclick = async () => { await api('POST', `/admin/payouts/${b.dataset.paid}/paid`); toast('Ödənildi kimi qeyd edildi'); route(); }));
  $('#rel').onclick = async () => { await api('POST', '/admin/release-holds'); toast('Gözləmədəki məbləğlər əlçatan oldu'); route(); };
  $('#csv').onclick = async () => { const r = await api('GET', '/admin/payouts/export'); const t = $('#csvOut'); t.hidden = false; t.value = r.csv; t.select(); try { await navigator.clipboard.writeText(r.csv); toast('CSV kopyalandı'); } catch { toast('CSV aşağıdadır'); } };
});
on('/admin/audit', async () => {
  const el = adminShell('/admin/audit', 'Audit jurnalı'); if (!el) return;
  const list = await api('GET', '/admin/audit');
  el.innerHTML = list.length ? `<div class="tcard scroll"><table class="stack"><thead><tr><th>Vaxt</th><th>İstifadəçi</th><th>Əməliyyat</th><th>Obyekt</th><th>Təfərrüat</th></tr></thead><tbody>${list.map((a) => `<tr><td data-l="Vaxt">${date(a.created_at)}</td><td data-l="İstifadəçi">${h(a.email || 'sistem')}</td><td data-l="Əməliyyat"><span class="tag">${h(a.action)}</span></td><td data-l="Obyekt">${h(a.entity)} ${a.entity_id ?? ''}</td><td data-l="Təfərrüat" class="small">${h(a.detail || '')}</td></tr>`).join('')}</tbody></table></div>`
    : empty('file', 'Jurnal boşdur', 'Admin və satıcı əməliyyatları burada qeyd olunur.');
});

/* ---------------------------------------------------------------- boot */
// an API error in a button handler that has no message place of its own still reaches the user
window.addEventListener('unhandledrejection', (e) => { if (e.reason && e.reason.status && e.reason.body) { e.preventDefault(); toast(e.reason.message); } });
(async () => {
  if (DEMO) {
    const bar = $('#demoBar');
    bar.innerHTML = `<div class="wrap"><span class="chip">${icon('moon')} Demo</span><span class="grow muted">Hər şey bu brauzerdə işləyir</span>
      <select id="roleSel" aria-label="Demo rolu"><option value="">Rolu seç…</option>${DEMO_ROLES.map(([e, l]) => `<option value="${e}">${h(l)}</option>`).join('')}</select>
      <button id="trackBtn" aria-label="Sifarişi izlə">${icon('search')}</button><button id="reset" aria-label="Demonu sıfırla" title="Sıfırla">${icon('refresh')}</button></div>`;
    $('#roleSel').onchange = async (e) => { const v = e.target.value; e.target.value = ''; if (!v) return;
      const r = await api('POST', '/demo/switch', { email: v }); await loadMe(); go(HOME[r.portal]); toast('Rol dəyişdi: ' + DEMO_ROLES.find((x) => x[0] === v)[1]); };
    $('#trackBtn').onclick = () => go('/track');
    $('#reset').onclick = async () => { await window.__DEMO_RESET__(); S.cart = []; saveCart(); await loadMe(); go('/'); toast('Demo ilkin vəziyyətə qaytarıldı'); };
  }
  installI18n();
  if (EMBED && EMBED.prep) await EMBED.prep(); if (EMBED && EMBED.role) await api('POST', '/demo/switch', { email: EMBED.role });
  await loadMe();
  api('GET', '/catalog/categories').then((c) => { S.cats = c; renderCatbar(); scopeSearch(); }).catch(() => {});
  if (!EMBED && location.hash.startsWith('#/')) history.replaceState(null, '', location.hash.slice(1)); // old #/ links keep working
  current = EMBED ? EMBED.start || '/' : location.pathname + location.search;
  document.body.classList.add('v12', 'd-' + DIR);
  const wa = waLink(), wf = $('#wafab'); if (wa && wf) { wf.href = wa; wf.hidden = false; }
  route();
})();
