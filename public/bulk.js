// Many products from one Excel table: a template for each category, a check of every row before anything is saved, then the good
// rows go in. A SKU the store already has gets only its price and stock changed. The rules themselves are the server's
// (POST /seller/products/import); this file turns the table into rows and shows what the server says.
import { readTable, writeXlsx, colName } from './xlsx.js';
import { tr, inAll } from './i18n.js';

const MAX_ROWS = 1000, PART = 100;
// the same names as in the one-product form
const BASE = [['sku', 'SKU (sizin kod)', 1, 16], ['title', 'Məhsulun adı', 1, 42], ['brand', 'Brend', 1, 16], ['price', 'Qiymət, ₼ (ƏDV daxil)', 1, 13], ['compare_at', 'Köhnə qiymət, ₼ (endirim üçün)', 0, 16], ['stock', 'Stok, əd', 1, 10], ['warranty_months', 'Zəmanət, ay', 1, 11], ['country', 'İstehsal ölkəsi', 1, 16]];
const TAIL = [['part_number', 'Part nömrəsi', 0, 16], ['ean', 'EAN / barkod', 0, 18], ['description', 'Təsvir', 0, 50]];
const HINT = { sku: ['Hər məhsulun öz kodu, təkrarlanmır', 'KB-3x2.5'], title: ['Alıcının görəcəyi ad', 'Kabel VVG-ng 3×2.5 mm², 100 m'], brand: ['İstehsalçının adı', 'IEK'], price: ['Manatla, ƏDV daxil', '210.50'], compare_at: ['Yalnız endirim varsa, indiki qiymətdən böyük', '241.50'], stock: ['Tam ədəd', '40'], warranty_months: ['Tam ədəd, zəmanət yoxdursa 0', '12'], country: ['Məhsulun hazırlandığı ölkə', 'Türkiyə'], part_number: ['İstehsalçının nömrəsi', ''], ean: ['8–14 rəqəm', '4860000015838'], description: ['Bir neçə cümlə', ''] };
const ALSO = { sku: ['sku', 'kod', 'код', 'code'], title: ['ad', 'название', 'наименование', 'name'], price: ['qiymət', 'цена', 'price'], stock: ['stok', 'say', 'miqdar', 'остаток', 'количество', 'stock', 'quantity', 'qty'], ean: ['ean', 'barkod', 'штрихкод', 'barcode'], country: ['ölkə', 'страна', 'country'] };
const YES = ['bəli', 'var', 'hə', 'да', 'есть', 'yes', 'true', '1', '+'], NO = ['xeyr', 'yox', 'yoxdur', 'нет', 'no', 'false', '0', '-', ''];

const low = (s) => String(s).normalize('NFKC').replace(/[İIı]/g, 'i').toLowerCase();
const word = (s) => low(s).replace(/[^\p{L}\p{N}]+/gu, ''); const short = (s) => word(String(s).replace(/[,(].*$/, ''));
const val = (s) => low(s).replace(/\s+/g, '').replace(',', '.').replace(/×/g, 'x');
const attrLabel = (a) => a.label + (a.unit ? ', ' + a.unit : '');
export const columns = (cat) => [...BASE.map(([key, label, required, width]) => ({ key, label, required, width })), ...cat.attributes.map((a) => ({ key: 'attr_' + a.key, label: attrLabel(a), required: a.required && a.type !== 'bool', width: 16, a })), ...TAIL.map(([key, label, required, width]) => ({ key, label, required, width }))];

export function template(cat) {
  const cols = columns(cat), withList = cols.filter((c) => c.a && c.a.type !== 'number' && c.a.type !== 'text');
  const options = (c) => (c.a.type === 'bool' ? ['Bəli', 'Xeyr'] : c.a.enum_values).map((x) => (/^\d+(\.\d+)?$/.test(x) ? Number(x) : tr(x)));
  const LISTS = 'Lists'; const depth = Math.max(0, ...withList.map((c) => options(c).length));
  return writeXlsx([
    { name: tr('Məhsullar'), rows: [cols.map((c) => tr(c.label) + (c.required ? ' *' : ''))], widths: cols.map((c) => c.width), text: cols.flatMap((c, i) => (['sku', 'part_number', 'ean'].includes(c.key) ? [i] : [])),
      lists: withList.map((c, i) => ({ col: cols.indexOf(c), ref: `${LISTS}!$${colName(i)}$2:$${colName(i)}$${options(c).length + 1}` })) },
    { name: tr('İzah'), wrap: true, widths: [30, 12, 48, 32], rows: [['Sütun', 'Mütləqdir', 'Nə yazmalı', 'Nümunə'].map(tr), ...cols.map((c) => [tr(c.label), tr(c.required ? 'Bəli' : 'Xeyr'),
      c.a ? (withList.includes(c) ? options(c).join('; ') : tr(c.a.type === 'number' ? 'Rəqəm, vahidsiz' : 'Mətn')) : tr(HINT[c.key][0]), c.a ? '' : HINT[c.key][1]])] },
    ...(withList.length ? [{ name: LISTS, hidden: true, widths: withList.map(() => 16), rows: [withList.map((c) => tr(c.label)), ...Array.from({ length: depth }, (_, r) => withList.map((c) => options(c)[r] ?? ''))] }] : [])
  ]);
}

// table -> { rows: [{ n, sku, data }], unknown: [header], missing: [column label] }. Column names may be in any of the site's languages and in any order.
export function toRows(table, cat) {
  const cols = columns(cat), names = new Map(); const add = (k, c) => { if (k && !names.has(k)) names.set(k, c); };
  for (const c of cols) for (const l of inAll(c.label)) add(word(l), c);
  for (const c of cols) for (const l of inAll(c.label)) add(short(l), c);
  for (const [key, list] of Object.entries(ALSO)) for (const l of list) add(word(l), cols.find((c) => c.key === key));
  const at = (cells) => cells.map((x) => names.get(word(x)) || names.get(short(x)) || null);
  const top = table.slice(0, 10).map((r) => at(r.cells)); const best = top.reduce((b, x, i) => (new Set(x.filter(Boolean)).size > new Set((top[b] || []).filter(Boolean)).size ? i : b), 0);
  const map = top[best] || []; map.forEach((c, i) => { if (c && map.indexOf(c) !== i) map[i] = null; }); // the first of two columns with one name counts
  const missing = map.some((c) => c && c.key === 'sku') ? [] : ['SKU (sizin kod)'];
  const unknown = (table[best]?.cells || []).filter((x, i) => x && !map[i]);
  const rows = table.slice(best + 1).map((r) => {
    const data = { attributes: {} };
    map.forEach((c, i) => { if (!c) return; let v = String(r.cells[i] ?? '').trim(); if (c.key !== 'description') v = v.replace(/\s+/g, ' ');
      if (c.key === 'price' || c.key === 'compare_at') v = v.replace(/[\s\u00a0₼]|azn/gi, ''); else if (c.key === 'stock' || c.key === 'warranty_months' || c.key === 'ean') v = v.replace(/[\s\u00a0]/g, '');
      if (!c.a) { data[c.key] = v; return; }
      if (c.a.type === 'enum') v = c.a.enum_values.find((x) => [x, ...inAll(x)].some((l) => val(l) === val(v))) ?? v;
      else if (c.a.type === 'bool') v = YES.includes(low(v)) ? true : NO.includes(low(v)) ? false : v;
      else if (c.a.type === 'number') v = v.replace(/[\s\u00a0]/g, '');
      data.attributes[c.a.key] = v; });
    return { n: r.n, sku: data.sku || '', data };
  }).filter((r) => Object.entries(r.data).some(([k, v]) => k !== 'attributes' && v !== '') || Object.values(r.data.attributes).some((v) => v !== '' && v !== false));
  const seen = new Map(); for (const r of rows) { if (r.sku && seen.has(r.sku)) r.twin = seen.get(r.sku); else seen.set(r.sku, r.n); }
  return { rows, unknown, missing };
}

export const FILE_ERR = { bad_table: 'Fayl oxunmadı. .xlsx və ya .csv cədvəli seçin', old_excel: 'Bu fayl köhnə Excel formatındadır və ya parolla bağlıdır. Excel-də onu parolsuz .xlsx kimi yadda saxlayın', bad_encoding: 'Faylda hərflər düzgün oxunmur. Cədvəli .xlsx kimi yadda saxlayın', table_too_large: 'Fayl 5 MB-dan böyükdür. Cədvəli iki yerə bölün', empty_table: 'Cədvəl boşdur', too_many_rows: 'Bir faylda ən çox 1000 məhsul ola bilər. Cədvəli iki yerə bölün', no_header: 'SKU sütunu tapılmadı. Cədvəlin birinci sətrində sütun adları olmalıdır' };

export async function bulkPage(el, { api, h, toast, icon, ERR, FIELD }) {
  const cats = await api('GET', '/catalog/categories');
  el.innerHTML = `<div class="stackv"><div class="card"><h3 class="mt0">1. Şablonu doldurun</h3><p class="section-note">Hər kateqoriyanın öz şablonu var. Bir faylda bir kateqoriyanın məhsulları olur, ən çox 1000 sətir.</p>
      <div class="row2"><label>Kateqoriya<select id="bcat">${cats.map((c) => `<option value="${c.id}">${h(c.name)}</option>`).join('')}</select></label></div>
      <div class="actions"><button type="button" class="btn ghost" id="btpl">Excel şablonunu endir</button></div></div>
    <div class="card"><h3 class="mt0">2. Doldurulmuş faylı seçin</h3><p class="section-note">Fayl əvvəlcə yoxlanılır, siz təsdiqləyənə qədər heç nə əlavə olunmur. Mağazanızda olan SKU-nun yalnız qiyməti və stoku yenilənir, boş xana köhnə dəyəri saxlayır.</p>
      <label>Cədvəl (.xlsx və ya .csv)<input type="file" id="bfile" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"></label><p id="berr" class="small" style="color:var(--bad)" role="alert"></p></div>
    <div id="bout" class="stackv" aria-live="polite"></div></div>`;
  const $ = (s) => el.querySelector(s); const cat = () => cats.find((c) => c.id === +$('#bcat').value); let run = 0;
  const reset = () => { run++; $('#bout').innerHTML = ''; $('#berr').textContent = ''; };
  $('#bcat').onchange = () => { reset(); $('#bfile').value = ''; };
  $('#btpl').onclick = () => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([template(cat())], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = `lucemoon-${cat().slug}.xlsx`;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  };
  $('#bfile').onclick = (e) => { e.target.value = ''; }; // choosing the corrected file under the same name counts too
  $('#bfile').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return; reset(); const mine = run, c = cat();
    try {
      const { rows, unknown, missing } = toRows(await readTable(await f.arrayBuffer()), c);
      const stop = (code) => { throw Object.assign(new Error(code), { code }); };
      if (missing.length) stop('no_header'); if (!rows.length) stop('empty_table'); if (rows.length > MAX_ROWS) stop('too_many_rows');
      await send(c, rows, true, mine); if (mine === run) show(c, rows, unknown);
    } catch (err) { if (mine === run) { $('#bout').innerHTML = ''; $('#berr').textContent = FILE_ERR[err.code] || err.message; } }
  };
  async function send(c, rows, dry, mine) {
    for (let i = 0; i < rows.length; i += PART) {
      if (mine !== run) return; $('#bout').innerHTML = `<div class="card"><p class="mt0" role="status">${dry ? 'Yoxlanılır' : 'Əlavə olunur'}: ${Math.min(i + PART, rows.length)} / ${rows.length}</p></div>`;
      const part = rows.slice(i, i + PART); const r = await api('POST', '/seller/products/import', { category_id: c.id, dry, rows: part.map((x) => x.data) });
      r.rows.forEach((x, k) => { part[k].res = x; });
      if (dry) for (const x of part) if (x.twin) x.res = { action: 'error', errors: [{ field: 'sku', error: 'sku_repeated', n: x.twin }] };
    }
  }
  const label = (c, field) => columns(c).find((x) => x.key === field)?.label || FIELD[field] || field || ''; // named as the column in the template
  function problem(c, e) {
    if (e.error === 'sku_repeated') return `<div>Bu SKU cədvəldə təkrarlanır, sətir ${e.n}</div>`;
    const a = c.attributes.find((x) => 'attr_' + x.key === e.field);
    return `<div><b>${h(label(c, e.field))}</b>: <span>${h(ERR[e.error] || ERR.invalid)}</span></div>${a && a.type === 'enum' && e.error === 'invalid' ? `<div class="muted"><span>Mümkün qiymətlər:</span> <span>${h(a.enum_values.join(', '))}</span></div>` : ''}`;
  }
  function show(c, rows, unknown) {
    const of = (a) => rows.filter((r) => r.res.action === a); const bad = of('error'), good = [...of('create'), ...of('update')];
    const pill = (cls, text, n) => (n ? `<span class="pill7 ${cls}">${text}: ${n}</span>` : '');
    $('#bout').innerHTML = `<div class="card"><h3 class="mt0">3. Yoxlamanın nəticəsi</h3><div class="toolbar">${pill('green', 'Yeni məhsul', of('create').length)}${pill('blue', 'Qiyməti və ya stoku dəyişən', of('update').length)}${pill('', 'Dəyişikliyi olmayan', of('same').length)}${pill('red', 'Səhvi olan sətir', bad.length)}</div>
      ${unknown.length ? `<p class="section-note"><span>Bu sütunlar nəzərə alınmadı:</span> <span data-notr>${h(unknown.slice(0, 12).join(', '))}</span></p>` : ''}
      ${bad.length ? `<p class="section-note">Səhvi olan sətirlər göndərilmir. Onları cədvəldə düzəldib faylı yenidən seçin.</p>` : ''}
      ${good.length ? `<div class="actions"><button type="button" class="btn" id="bgo">Düzgün sətirləri göndər: ${good.length}</button></div>` : bad.length ? '' : '<p class="mt0">Cədvəldə yeni heç nə yoxdur.</p>'}</div>
      ${bad.length ? `<div class="tcard"><table class="stack"><thead><tr><th>Sətir</th><th>SKU</th><th>Nəyi düzəltməli</th></tr></thead><tbody>${bad.slice(0, 200).map((r) => `<tr><td data-l="Sətir"><b>Sətir ${r.n}</b></td><td data-l="SKU"><span data-notr>${h(r.sku || '—')}</span></td><td data-l="Nəyi düzəltməli"><div class="small">${r.res.errors.map((e) => problem(c, e)).join('')}</div></td></tr>`).join('')}</tbody></table></div>` : ''}`;
    const go = $('#bgo'); if (go) go.onclick = async () => {
      go.disabled = true; const mine = run;
      try { await send(c, good, false, mine); done(c, good, bad.length); }
      catch (err) { const n = good.filter((r) => r.res.done).length; $('#bout').innerHTML = `<div class="banner bad"><span>${h(err.message)}</span> <span>Göndərilmiş sətir: ${n}.</span> <span>Faylı yenidən seçin, artıq əlavə olunanlar təkrarlanmayacaq.</span></div>`; }
    };
  }
  function done(c, good, badN) {
    const n = (a, st) => good.filter((r) => r.res.action === a && (!st || r.res.status === st)).length; const late = good.filter((r) => r.res.action === 'error');
    $('#bout').innerHTML = `<div class="card"><h3 class="mt0">Hazırdır</h3><ul class="ticks">${n('create', 'pending') ? `<li>Yoxlamaya göndərilən yeni məhsul: ${n('create', 'pending')}</li>` : ''}${n('create', 'approved') ? `<li>Kataloqa əlavə olunan yeni məhsul: ${n('create', 'approved')}</li>` : ''}${n('update') ? `<li>Qiyməti və ya stoku yenilənən məhsul: ${n('update')}</li>` : ''}</ul>
      ${late.length || badN ? `<p class="section-note">Göndərilməyən sətir: ${late.length + badN}. Onları düzəldib faylı yenidən seçin.</p>` : ''}${n('create') ? '<p class="section-note">Şəkli hər məhsulun öz səhifəsindən əlavə edə bilərsiniz.</p>' : ''}
      <div class="actions"><a class="btn" href="/seller/products" data-go="/seller/products">Məhsullara bax</a></div></div>`;
    toast('Cədvəl yükləndi');
  }
}
