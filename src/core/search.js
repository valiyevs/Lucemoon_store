// Lightweight search for the MVP: normalises Azerbaijani letters, Russian and English synonyms and
// the ways people write sizes (3x2.5, 3х2,5, 16A, 16 А, 9 Вт), matches title, brand, part number, SKU, EAN
// and the main technical values, and tolerates one typo per long word (never in numbers).
// Production plan: Meilisearch (see docs/DECISIONS.md).
const MAP = { 'ə': 'e', 'ı': 'i', 'ş': 's', 'ç': 'c', 'ğ': 'g', 'ö': 'o', 'ü': 'u', '²': '2' };
const RU_UNIT = { 'а': 'a', 'в': 'v', 'вт': 'w', 'квт': 'kw', 'ка': 'ka', 'мм': 'mm', 'мм2': 'mm2', 'м': 'm', 'ач': 'ah', 'к': 'k' };
export const norm = (s) => String(s || '').replace(/İ/g, 'i').toLowerCase().replace(/[əışçğöü²]/g, (c) => MAP[c])
  .replace(/(\d),(?=\d)/g, '$1.')                                   // 2,5 → 2.5
  .replace(/(\d)\s*[xх×*]\s*(?=\d)/g, '$1x')                        // 3 × 2.5, 3х2.5 (Cyrillic х) → 3x2.5
  .replace(/(\d)\s*(мм2|мм|квт|вт|ка|ач|а|в|м|к)(?![а-яёa-z0-9])/g, (_, d, u) => d + RU_UNIT[u])
  .replace(/(\d)\s+(mm2|mm|kw|w|ka|ah|a|v|m|k)(?![a-z0-9])/g, '$1$2') // 16 A → 16a
  .replace(/[^a-z0-9а-яё.]+/g, ' ').replace(/\.(?!\d)|(?<!\d)\./g, ' ').replace(/\s+/g, ' ').trim();
const SYN = {
  'кабель': 'kabel', 'провод': 'naqil', 'автомат': 'avtomat', 'розетка': 'rozetka', 'выключатель': 'acar',
  'лампа': 'lampa', 'светильник': 'cilciraq', 'дрель': 'drel', 'перфоратор': 'perforator', 'мультиметр': 'multimetr',
  'инвертор': 'invertor', 'панель': 'panel', 'щит': 'qutu', 'удлинитель': 'uzadici', 'светодиод': 'led',
  'солнечная': 'gunes', 'аккумулятор': 'akkumulyator', 'стабилизатор': 'stabilizator', 'шуруповерт': 'surupovert', 'шуруповёрт': 'surupovert',
  'болгарка': 'bolqarka', 'узо': 'uzo', 'прожектор': 'projektor', 'лента': 'lent', 'клемма': 'klemma', 'гофра': 'qofre', 'медь': 'mis',
  'breaker': 'avtomat', 'cable': 'kabel', 'socket': 'rozetka', 'outlet': 'rozetka', 'switch': 'acar', 'lamp': 'lampa', 'bulb': 'lampa', 'drill': 'drel',
  'solar': 'gunes', 'battery': 'akkumulyator', 'inverter': 'invertor', 'multimeter': 'multimetr', 'extension': 'uzadici', 'copper': 'mis'
};
const RU = Object.keys(SYN).filter((k) => /[а-яё]/.test(k) && k.length >= 5);
// Russian words change their ending (розетки, кабеля, солнечные): compare without it
const syn = (t) => SYN[t] || (/^[а-яё]{4,}$/.test(t) && SYN[RU.find((k) => { const stem = k.slice(0, k === 'солнечная' ? -2 : -1); return t.startsWith(stem) && t.length <= k.length + 2; })]) || t;
function lev1(a, b) { // true if edit distance <= 1 (one insert, delete, change or adjacent swap)
  if (Math.abs(a.length - b.length) > 1) return false;
  if (a.length === b.length) { const d = [...a].map((c, i) => (c !== b[i] ? i : -1)).filter((i) => i >= 0);
    if (d.length === 2 && d[1] === d[0] + 1 && a[d[0]] === b[d[1]] && a[d[1]] === b[d[0]]) return true; }
  let i = 0, j = 0, e = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++e > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return e + (a.length - i) + (b.length - j) <= 1;
}
export function tokens(q) { return norm(q).split(' ').filter(Boolean).map(syn); }
// the values buyers type together with the product: 16A, 9W, 5kW, 2.5mm2, 100m, 6kA
const UNITS = { current: 'a', section: 'mm2', length: 'm', kA: 'ka', voltage: 'v', battery_v: 'v', max_v: 'v', capacity: 'ah', kelvin: 'k' };
function specWords(a = {}) {
  const out = Object.entries(UNITS).filter(([k]) => a[k] !== undefined && a[k] !== null && a[k] !== '').map(([k, u]) => a[k] + u);
  if (a.power) { out.push(a.power + 'w'); if (a.power >= 1000) out.push(a.power / 1000 + 'kw'); }
  return out.join(' ');
}
// a number must match as a whole number: 25 finds C25 and 25mm, not 1250 or a barcode
function hasNumber(hay, t) {
  const open = /^[\d.x]+$/.test(t);
  for (let i = hay.indexOf(t); i >= 0; i = hay.indexOf(t, i + 1)) {
    if (/[\d.]/.test(hay[i - 1] || '')) continue;
    if (open && /[\d.]/.test(hay[i + t.length] || '')) continue;
    return true;
  }
  return false;
}
export function matches(product, qTokens) {
  if (!qTokens.length) return true;
  const hay = norm([product.title, product.brand_name, product.part_number, product.sku, product.category_name, product.seller_name].join(' ')) + ' ' + specWords(product.attrs);
  const words = hay.split(' ');
  return qTokens.every((t) => {
    if (/^\d{8,14}$/.test(t)) return String(product.ean || '').startsWith(t) || hay.includes(t);
    if (/^\d+(\.\d+)?(x\d+(\.\d+)?)?[a-z]{0,3}2?$/.test(t)) return hasNumber(hay, t);
    if (hay.includes(t)) return true;
    return !/\d/.test(t) && t.length >= 4 && words.some((w) => w.length >= 4 && !/\d/.test(w) && (lev1(w, t) || lev1(w.slice(0, t.length), t) || lev1(w.slice(0, t.length + 1), t)));
  });
}
