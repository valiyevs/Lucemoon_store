/* Lucemoon i18n: Azerbaijani is the source language; Russian and English are applied to the rendered page.
   Every text node and the placeholder / aria-label / title / alt / data-l attributes pass through tr(), which tries, in order:
   1. an exact entry in DICT, 2. the same string with its numbers replaced by {n} (values use {0}, {1}…, with
   plural forms {0|товар|товара|товаров} or {0|product|products}), 3. pattern RULES (dates, "X sahibi", "Səbətə at: X"…),
   4. PHRASES for catalogue data (product names, descriptions, addresses), 5. comma-separated parts one by one.
   The original Azerbaijani text is remembered per node, so switching back and forth never loses it. */
import { DICT, PHRASES, CITIES } from './i18n-dict.js';

const LANGS = ['az', 'ru', 'en'];
let lang = 'az';
try { const v = localStorage.getItem('em_lang'); if (LANGS.includes(v)) lang = v; } catch {}
export const getLang = () => lang;

const AZ = /[əğıöşüçƏĞİÖŞÜÇ]|\b(?:Kabel|Avtomat|Rozetka|Drel|Perforator|Multimetr|Panel|Lampa|Satıcı|Mağaza|Sifariş|Qiymət|Stok|Status|Ad|Rol|Komanda|Audit|Admin paneli|Moderasiya|Filtr|Geri|Yeni|Bitib|Yoxdur|Tapılmadı)\b/;
const NUM = /\d(?:[\d\u00a0.,:×]*\d)?/g;
const IDX = { ru: 0, en: 1 };
const cache = { ru: new Map(), en: new Map() };

// plural: {0|one|few|many} (ru) or {0|one|other} (en)
function plural(n, forms) {
  const v = Math.abs(parseFloat(String(n).replace(/\u00a0/g, '').replace(',', '.'))) || 0;
  if (forms.length === 2) return v === 1 ? forms[0] : forms[1];
  const i = Math.floor(v); if (i !== v) return forms[1];
  const m10 = i % 10, m100 = i % 100;
  if (m10 === 1 && m100 !== 11) return forms[0];
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return forms[1];
  return forms[2];
}
function fill(tpl, nums) {
  return tpl.replace(/\{(\d+)(?:\|([^}]*))?\}/g, (_, i, forms) => {
    const n = nums[+i] ?? '';
    if (!forms) return n;
    const f = forms.split('|');
    // {0|форма|…} prints number + word; {0|!форма|…} prints only the word
    if (f[0].startsWith('!')) { f[0] = f[0].slice(1); return plural(n, f); }
    return n + ' ' + plural(n, f);
  });
}
const pick = (e) => (e ? e[IDX[lang]] : undefined);

const MONTHS = { az: ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avq', 'sen', 'okt', 'noy', 'dek'],
  ru: ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] };
const W = '(?<![\\p{L}\\p{N}])', WE = '(?![\\p{L}\\p{N}])';

// [regex, (m) => translated string or undefined]
const RULES = [
  [/^(\d{1,2}) (yan|fev|mar|apr|may|iyn|iyl|avq|sen|okt|noy|dek)(?:, (\d{1,2}:\d{2}))?((?:, .+)?)$/, (m) => {
    const mon = MONTHS[lang][MONTHS.az.indexOf(m[2])];
    const d = lang === 'en' ? `${mon} ${m[1]}` : `${m[1]} ${mon}`;
    return d + (m[3] ? ', ' + m[3] : '') + (m[4] ? ', ' + m[4].slice(2).split(', ').map(core).join(', ') : ''); }],
  [/^(\d{1,2}) (yan|fev|mar|apr|may|iyn|iyl|avq|sen|okt|noy|dek) (\d{4})$/, (m) => { const mon = MONTHS[lang][MONTHS.az.indexOf(m[2])]; return lang === 'en' ? `${mon} ${m[1]}, ${m[3]}` : `${m[1]} ${mon} ${m[3]}`; }],
  [/^(.+?)( \*|:)$/, (m) => { const t = core(m[1]); return t !== m[1] ? t + m[2] : undefined; }],
  [/^(.+) × (\d+)$/, (m) => core(m[1]) + ' × ' + m[2]],
  // a form error: "Telefon: bu xana düzgün doldurulmayıb"
  [/^(.+?): (\p{Ll}.+)$/u, (m) => { const az = m[2][0].toLocaleUpperCase('az') + m[2].slice(1), t = core(az); return t === az ? undefined : core(m[1]) + ': ' + t[0].toLowerCase() + t.slice(1); }],
  [/^(Yeni rəy, \d ulduz|Mağaza rəyinizə cavab verdi|Mağaza rəydən şikayət edib|Rəyiniz gizlədildi|Rəyiniz yenidən görünür|Şikayət etdiyiniz rəy gizlədildi|Şikayət etdiyiniz rəy saxlanıldı|Yeni mağaza müraciəti|Mağaza sənəd yüklədi|Yoxlama gözləyən yeni məhsullar|Səbətə at|Məhsula bax|Sil|Hesabım|Satıcı|Filtri götür|Mağaza dayandırılıb|Müraciət rədd edilib|Səbəb|İzləmə|Çatdırılma|Özün götür|Yoxlama gözləyir|Mağaza statusu|Rol dəyişdi|izləmə|səbəb|satıcı|Satıcılar|Ünvan|Telefon|Status|Rol): (.+)$/, (m) => core(m[1]) + ': ' + core(m[2])],
  [/^Sifariş (EM-[\w-]+)(?:: (.+))?$/, (m) => (lang === 'ru' ? 'Заказ ' : 'Order ') + m[1] + (m[2] ? ': ' + core(m[2]) : '')],
  [/^(Yeni sifariş|Yeni ödənilmiş sifariş) (EM-[\w-]+)( \(qapıda ödəniş\))?$/, (m) => core(m[1]) + ' ' + m[2] + (m[3] ? (lang === 'ru' ? ' (оплата при получении)' : ' (cash on delivery)') : '')],
  [/^VÖEN (\d+)$/, (m) => (lang === 'ru' ? 'ИНН ' : 'Tax ID ') + m[1]],
  [/^(.+) sahibi$/, (m) => (lang === 'ru' ? 'Владелец: ' : 'Owner: ') + m[1]],
  [/^“(.+)” (rədd edildi|təsdiqləndi və vitrində görünür)(.*)$/, (m) => '“' + core(m[1]) + '” ' + core(m[2]) + (m[3] ? core(m[3].trim()).replace(/^/, ' ') : '')],
  [/^(.+)\. (Rəsmi zəmanət, sertifikatlı məhsul\. Nümunə təsvir\.)$/, (m) => core(m[1]) + '. ' + core(m[2])],
];

function phrases(s) {
  let out = s;
  for (const [re, ru, en] of PHRASES) out = out.replace(re, lang === 'ru' ? ru : en);
  return out;
}

function core(s) {
  if (!s) return s;
  const c = cache[lang]; if (c.has(s)) return c.get(s);
  let r = pick(DICT[s]);
  if (r === undefined) {
    const nums = s.match(NUM);
    if (nums) { const e = DICT[s.replace(NUM, '{n}')]; if (e) r = fill(pick(e), nums); }
  }
  if (r === undefined && CITIES[s]) r = pick(CITIES[s]);
  if (r === undefined) for (const [re, fn] of RULES) { const m = s.match(re); if (m) { const v = fn(m); if (v !== undefined) { r = v; break; } } }
  if (r === undefined && s.includes(', ')) { const parts = s.split(', '); const t = parts.map(core); if (t.some((x, i) => x !== parts[i])) r = t.join(', '); }
  if (r === undefined) { const p = phrases(s); if (p !== s) r = p; }
  if (r === undefined) r = s;
  c.set(s, r); return r;
}

export function tr(s) {
  if (lang === 'az' || s == null) return s;
  const str = String(s); const m = str.match(/^(\s*)([\s\S]*?)(\s*)$/);
  if (!m[2]) return str;
  // a thousands space (1 650.00) is part of the number, not a word break
  const inner = m[2].replace(/(\d)\u00a0(?=\d{3}(?!\d))/g, '$1\u0001').replace(/\s+/g, ' ').replace(/\u0001/g, '\u00a0');
  const t = core(inner);
  return t === inner ? str : m[1] + t + m[3];
}

// one text in all three languages: a table made in one language is read back in any
export function inAll(s) { const keep = lang; try { return LANGS.map((l) => { lang = l; return tr(s); }); } finally { lang = keep; } }

/* ---------- DOM layer ---------- */
const ATTRS = ['placeholder', 'aria-label', 'title', 'alt', 'data-l']; // data-l: a table cell's label on a phone
const origText = new WeakMap(), wroteText = new WeakMap();
const origAttr = new WeakMap(), wroteAttr = new WeakMap();
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE']);
const skip = (el) => !el || SKIP.has(el.tagName) || el.closest('[data-notr],[contenteditable]');

function doText(n) {
  if (skip(n.parentElement)) return;
  if (wroteText.get(n) !== n.nodeValue) origText.set(n, n.nodeValue); // the app wrote a new value
  const src = origText.get(n); const v = lang === 'az' ? src : tr(src);
  if (n.nodeValue !== v) { wroteText.set(n, v); n.nodeValue = v; } else wroteText.set(n, v);
}
function doAttrs(el) {
  if (skip(el)) return;
  let o = origAttr.get(el), w = wroteAttr.get(el);
  for (const a of ATTRS) {
    if (!el.hasAttribute(a)) continue;
    const cur = el.getAttribute(a);
    if (!o) { o = {}; origAttr.set(el, o); } if (!w) { w = {}; wroteAttr.set(el, w); }
    if (w[a] !== cur) o[a] = cur;
    const v = lang === 'az' ? o[a] : tr(o[a]);
    w[a] = v; if (cur !== v) el.setAttribute(a, v);
  }
}
function walk(root) {
  if (root.nodeType === 3) return doText(root);
  if (root.nodeType !== 1 || skip(root)) return;
  doAttrs(root);
  const tw = document.createTreeWalker(root, 5 /* SHOW_ELEMENT | SHOW_TEXT */);
  let n; while ((n = tw.nextNode())) { if (n.nodeType === 3) doText(n); else doAttrs(n); }
}
let obs;
function observe() {
  if (typeof MutationObserver === 'undefined') return; // very old browsers and test DOMs
  obs = new MutationObserver((recs) => {
    for (const r of recs) {
      if (r.type === 'characterData') doText(r.target);
      else if (r.type === 'attributes') doAttrs(r.target);
      else r.addedNodes.forEach(walk);
    }
  });
  obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
let titleAz = '';
function syncDoc() {
  document.documentElement.lang = lang;
  document.title = lang === 'az' ? titleAz : tr(titleAz);
  document.querySelectorAll('.lang button').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.lang || 'az') === lang)));
}
// the app sets each page's title in Azerbaijani; the visitor sees it in their language
export function setTitle(az) { titleAz = az; if (document.body) syncDoc(); }
export function setLang(l) {
  if (!LANGS.includes(l) || l === lang) return;
  lang = l; try { localStorage.setItem('em_lang', l); } catch {}
  walk(document.body); syncDoc();
}
export function installI18n() {
  document.querySelectorAll('.lang button').forEach((b) => { if (!b.dataset.lang) b.dataset.lang = 'az'; b.onclick = () => setLang(b.dataset.lang); });
  titleAz = document.title;
  walk(document.body); syncDoc(); observe();
}
