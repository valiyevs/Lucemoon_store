// Products from a table: the template, the reading of .xlsx and .csv, and the server route behind the page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setup, isPg } from './helpers.js';
import { readTable, writeXlsx } from '../public/xlsx.js';
import { template, columns, toRows, FILE_ERR } from '../public/bulk.js';
import { setLang, tr } from '../public/i18n.js';
globalThis.document ??= { documentElement: {}, querySelectorAll: () => [], body: null };
const inLang = (l) => { try { setLang(l); } catch { /* there is no page to redraw here */ } };
const csv = (...lines) => new TextEncoder().encode(lines.join('\r\n'));

test('table upload', async (t) => {
  const { call, login, db, pg, make } = await setup();
  const cats = (await call('GET', '/catalog/categories')).body; const cable = cats.find((c) => c.slug === 'kabel');
  const s = await login('satici1@demo.az'); const send = (rows, dry, tok = s, category_id = cable.id) => call('POST', '/seller/products/import', { category_id, dry, rows }, tok);
  const good = (sku, more = {}) => ({ sku, title: 'Kabel ' + sku, brand: 'Sınaq brendi', price: '12,50', compare_at: '', stock: '7', warranty_months: '12', country: 'Türkiyə', part_number: '', ean: '', description: '', attributes: { section: '2.5', cores: '3', material: 'Mis', cable_type: '', length: '' }, ...more });
  const count = async () => Number((await db.get('SELECT COUNT(*) AS n FROM products WHERE seller_id=1')).n);

  await t.test('a template is read back in any of the languages', async () => {
    for (const l of ['az', 'ru', 'en']) for (const c of cats) {
      inLang(l); const table = await readTable(template(c)); inLang('az');
      const head = table[0].cells; const back = toRows([...table, { n: 5, cells: head.map((_, i) => 'x' + i) }], c);
      assert.deepEqual([back.unknown, back.missing, back.rows.length, back.rows[0].n], [[], [], 1, 5], l + c.slug);
      assert.equal(Object.keys(back.rows[0].data).length - 1 + Object.keys(back.rows[0].data.attributes).length, columns(c).length, l + c.slug);
    }
  });

  await t.test('cells as people and programs write them', async () => {
    const r = await readTable(csv('sep=;', 'КОД;Цена;"Ad";Stok;Barkod;Keçirici;Rəng', '"A;1";" 1 250,50 ₼";"Kabel ""3x2.5""', 'ikinci sətir";5;4860000015838;медь;qara', ';;;;;;', 'A;1b;2;3', '"A;1";1;x;1;;Copper;'));
    const { rows, unknown } = toRows(r, cable);
    assert.deepEqual(unknown, ['Rəng']); assert.deepEqual(rows.map((x) => [x.sku, x.twin]), [['A;1', undefined], ['A', undefined], ['A;1', rows[0].n]]);
    assert.deepEqual([rows[0].data.price, rows[0].data.title, rows[0].data.ean, rows[0].data.attributes.material], ['1250,50', 'Kabel "3x2.5" ikinci sətir', '4860000015838', 'Mis']); assert.equal(rows[2].data.attributes.material, 'Mis');
    const x = await readTable(writeXlsx([{ name: 'a', widths: [9, 9], rows: [['SKU', 'EAN / barkod'], ['A&<1>', 4860000015838], [], ['B', 0.1 + 0.2]] }]));
    assert.deepEqual(x, [{ n: 1, cells: ['SKU', 'EAN / barkod'] }, { n: 2, cells: ['A&<1>', '4860000015838'] }, { n: 4, cells: ['B', '0.3'] }]);
    assert.deepEqual(toRows(await readTable(csv('Ad,Qiymət', 'a,1')), cable).missing.length, 1);
  });

  await t.test('files that are not a table say why', async () => {
    const why = (b) => readTable(b).then(() => 'read', (e) => e.code);
    assert.equal(await why(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0])), 'old_excel'); assert.equal(await why(new Uint8Array([0x50, 0x4b, 3, 4, 1])), 'bad_table'); assert.equal(await why(new Uint8Array([0xff, 0xd8, 0, 1])), 'bad_table');
    assert.equal(await why(new Uint8Array([0x53, 0x4b, 0x55, 0xfd, 0x6e])), 'bad_encoding'); assert.equal(await why(new Uint8Array()), 'empty_table'); assert.equal(await why(new Uint8Array(5e6 + 1)), 'table_too_large');
  });

  await t.test('the check saves nothing and names every error of a row', async () => {
    const before = await count(); const r = await send([good('BU-1'), good('BU-2', { price: 'x', stock: '-1', ean: '12', attributes: { section: '99', cores: '' } }), good('BU-1'), {}, 'x'], true);
    assert.equal(r.status, 200); assert.equal(r.body.rows[0].action, 'create');
    assert.deepEqual(r.body.rows[1].errors, [{ field: 'price', error: 'invalid' }, { field: 'ean', error: 'invalid' }, { field: 'stock', error: 'invalid' }, { field: 'attr_section', error: 'invalid' }, { field: 'attr_cores', error: 'required' }, { field: 'attr_material', error: 'required' }]);
    assert.equal(r.body.rows[2].errors[0].error, 'sku_repeated'); assert.ok(r.body.rows[3].errors.length > 5); assert.equal(r.body.rows[4].action, 'error');
    assert.equal(await count(), before); assert.equal(await db.get("SELECT 1 FROM brands WHERE name='Sınaq brendi'"), undefined);
  });

  await t.test('good rows are saved for checking, wrong ones are left out, a second time changes nothing', async () => {
    const before = await count(); await db.run('UPDATE sellers SET trusted=0 WHERE id=1');
    const rows = [good('BU-1'), good('BU-2', { price: '' }), good('BU-3', { brand: 'SINAQ BRENDI'.toLowerCase() })]; const r = await send(rows, false);
    assert.deepEqual(r.body.rows.map((x) => [x.action, x.status]), [['create', 'pending'], ['error', undefined], ['create', 'pending']]); assert.equal(await count(), before + 2);
    const p = (await call('GET', '/seller/products/' + r.body.rows[0].id, {}, s)).body; assert.deepEqual([p.price_qepik, p.stock, p.brand_name, p.title, p.attrs.section], [1250, 7, 'Sınaq brendi', 'Kabel BU-1', '2.5']);
    assert.deepEqual((await send(rows, false)).body.rows.map((x) => x.action), ['same', 'error', 'same']); assert.equal(await count(), before + 2);
    await send([good('BU-4')], false); const notes = (await db.all("SELECT text FROM notifications WHERE text LIKE 'Yoxlama gözləyən%'")); assert.equal(notes.length, Number((await db.get("SELECT COUNT(*) AS n FROM users WHERE role='admin'")).n));
    for (const l of ['ru', 'en']) { inLang(l); assert.doesNotMatch(tr(notes[0].text), /gözləyən/); } inLang('az');
  });

  await t.test('a SKU the store has gets only a new price and stock', async () => {
    const id = (await db.get("SELECT id FROM products WHERE seller_id=1 AND sku='BU-1'")).id; await db.run("UPDATE products SET status='approved' WHERE id=?", [id]);
    const one = async (row) => (await send([row], false)).body.rows[0]; const now = () => db.get('SELECT price_qepik, compare_at_qepik, stock, title, status FROM products WHERE id=?', [id]);
    assert.equal((await one({ sku: 'BU-1', price: '10', compare_at: '15', stock: '', title: 'Başqa ad' })).action, 'update');
    assert.deepEqual({ ...(await now()) }, { price_qepik: 1000, compare_at_qepik: 1500, stock: 7, title: 'Kabel BU-1', status: 'approved' });
    assert.equal((await one({ sku: 'BU-1', price: '', stock: '0' })).action, 'update'); assert.deepEqual([(await now()).price_qepik, (await now()).compare_at_qepik, (await now()).stock], [1000, 1500, 0]);
    assert.equal((await one({ sku: 'BU-1', price: '20' })).action, 'update'); assert.equal((await now()).compare_at_qepik, null);
    assert.deepEqual((await one({ sku: 'BU-1', price: '20', compare_at: '20' })).errors, [{ field: 'compare_at', error: 'invalid' }]);
    await db.run("UPDATE products SET status='archived' WHERE id=?", [id]); assert.equal((await one({ sku: 'BU-1', price: '1' })).errors[0].error, 'sku_archived');
  });

  await t.test('who may upload, and how much at once', async () => {
    await db.run('UPDATE sellers SET trusted=1 WHERE id=1'); assert.equal((await send([good('BU-9')], false)).body.rows[0].status, 'approved');
    assert.equal((await send([], true)).body.field, 'rows'); assert.equal((await send(Array.from({ length: 201 }, (_, i) => good('Z' + i)), true)).body.field, 'rows'); assert.equal((await send([good('Q')], true, s, 99999)).body.field, 'category_id');
    assert.equal((await send([good('Q')], true, null)).status, 401); assert.ok([401, 403].includes((await send([good('Q')], true, await login('alici@demo.az'))).status));
    const s2 = await login('satici2@demo.az'); assert.equal((await send([good('BU-9')], true, s2)).body.rows[0].action, 'create'); // another store's SKU is its own
    await db.run("UPDATE sellers SET status='pending' WHERE id=2"); assert.equal((await send([good('Q')], true, s2)).body.error, 'seller_not_approved');
  });

  await t.test('the same table sent twice at one moment adds each product once', { skip: !isPg && 'needs PostgreSQL (TEST_PG_URL)' }, async () => {
    const conns = await Promise.all([pg.sql.reserve(), pg.sql.reserve()]); const rows = Array.from({ length: 30 }, (_, i) => good('TW-' + i));
    const r = await Promise.all(conns.map((c) => make(pg.wrapPg(c)).handle({ method: 'POST', path: '/seller/products/import', body: { category_id: cable.id, dry: false, rows }, token: s, query: {} }))); conns.forEach((c) => c.release());
    assert.deepEqual(r.map((x) => x.status), [200, 200]); assert.equal(Number((await db.get("SELECT COUNT(*) AS n FROM products WHERE sku LIKE 'TW-%'")).n), 30);
  });

  await t.test('every text of the page has a translation', () => {
    const src = readFileSync(new URL('../public/bulk.js', import.meta.url), 'utf8');
    const words = [...Object.values(FILE_ERR), ...[...src.matchAll(/>([^<>$`]*[əğışçöüƏĞİŞÇÖÜ][^<>$`]*)</g)].map((m) => m[1].trim()), ...[...src.matchAll(/data-l="([^"$]+)"/g)].map((m) => m[1])].filter((x) => x && !/[{};=]/.test(x)); assert.ok(words.length > 20);
    for (const l of ['ru', 'en']) { inLang(l); assert.deepEqual(words.filter((w) => tr(w) === w && !/^SKU$/.test(w)), [], l); } inLang('az');
  });
});
