// Lightweight search for the MVP: normalises Azerbaijani letters, Russian synonyms,
// matches title, brand, part number and EAN, and tolerates one typo per long word.
// Production plan: Meilisearch (see docs/DECISIONS.md).
const MAP = { 'ə': 'e', 'ı': 'i', 'İ': 'i', 'ş': 's', 'ç': 'c', 'ğ': 'g', 'ö': 'o', 'ü': 'u' };
export const norm = (s) => String(s || '').toLowerCase().replace(/[əıİşçğöü]/g, (c) => MAP[c] || c).replace(/[^a-z0-9а-яё.²]+/g, ' ').trim();
const SYN = {
  'кабель': 'kabel', 'провод': 'naqil', 'автомат': 'avtomat', 'розетка': 'rozetka', 'выключатель': 'acar',
  'лампа': 'lampa', 'светильник': 'cilciraq', 'дрель': 'drel', 'перфоратор': 'perforator', 'мультиметр': 'multimetr',
  'инвертор': 'invertor', 'панель': 'panel', 'щит': 'qutu', 'удлинитель': 'uzadici', 'светодиод': 'led',
  'breaker': 'avtomat', 'cable': 'kabel', 'socket': 'rozetka', 'switch': 'acar', 'lamp': 'lampa', 'drill': 'drel'
};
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
export function tokens(q) { return norm(q).split(' ').filter(Boolean).map((t) => SYN[t] || t); }
export function matches(product, qTokens) {
  if (!qTokens.length) return true;
  const hay = norm([product.title, product.brand_name, product.part_number, product.ean, product.category_name, product.seller_name].join(' '));
  const words = hay.split(' ');
  return qTokens.every((t) => hay.includes(t) || (t.length >= 4 && words.some((w) => w.length >= 4 && (lev1(w, t) || lev1(w.slice(0, t.length), t) || lev1(w.slice(0, t.length + 1), t)))));
}
