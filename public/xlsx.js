// Reads the first sheet of an .xlsx file (or a .csv one) and writes small .xlsx files. No library: an .xlsx is a zip of XML.
// Works in the browser and in Node, on the seller's own device; the file itself is never sent anywhere.
const te = new TextEncoder(), td = new TextDecoder();
const fail = (code) => { throw Object.assign(new Error(code), { code }); };
export const MAX_FILE = 5e6;

/* ---------------- reading */
const unesc = (s) => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (m, x, d, n) => (x ? String.fromCodePoint(parseInt(x, 16)) : d ? String.fromCodePoint(+d) : { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[n] ?? m)).replace(/_x000D_/g, '');
const attr = (tag, name) => { const m = new RegExp('[\\s:]' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')').exec(tag); return m ? unesc(m[1] ?? m[2]) : null; };
const inflate = async (bytes) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());

async function unzip(b) { // name -> () => text
  const v = new DataView(b.buffer, b.byteOffset, b.length); let e = b.length - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) fail('bad_table');
  const out = new Map(); let p = v.getUint32(e + 16, true);
  for (let i = v.getUint16(e + 10, true); i > 0; i--) {
    if (v.getUint32(p, true) !== 0x02014b50) fail('bad_table');
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true);
    const name = td.decode(b.subarray(p + 46, p + 46 + nl)).replace(/\\/g, '/').replace(/^\//, '');
    out.set(name.toLowerCase(), async () => {
      const from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true); const raw = b.subarray(from, from + size);
      if (method !== 0 && method !== 8) fail('bad_table');
      return td.decode(method ? await inflate(raw) : raw).replace(/<(\/?)[A-Za-z_][\w.-]*:(?=\w)/g, '<$1'); // <x:c> is the same as <c>
    });
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return out;
}
const texts = (xml) => [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)].map((m) => unesc(m[1] || '')).join('');
// 4.860000015838E+12 is how a barcode is stored, 12.300000000000001 how 12.3 may be
const number = (s) => { const n = Number(s); return s !== '' && Number.isFinite(n) ? (Math.abs(n) < 1e21 && Number.isInteger(n) ? BigInt(n).toString() : String(Number(n.toPrecision(15)))) : s; };
const column = (ref) => [...ref.replace(/\d+/g, '')].reduce((a, c) => a * 26 + c.toUpperCase().charCodeAt(0) - 64, 0) - 1;

async function readXlsx(b) {
  const zip = await unzip(b); const get = async (n) => (zip.has(n.toLowerCase()) ? zip.get(n.toLowerCase())() : null);
  const book = await get('xl/workbook.xml'); if (!book) fail('bad_table');
  const sheet = [...book.matchAll(/<sheet\b[^>]*>/g)].map((m) => m[0]).find((t) => !/hidden/i.test(attr(t, 'state') || '')); if (!sheet) fail('bad_table');
  const rels = (await get('xl/_rels/workbook.xml.rels')) || ''; const rel = [...rels.matchAll(/<Relationship\b[^>]*>/g)].map((m) => m[0]).find((t) => attr(t, 'Id') === attr(sheet, 'id'));
  const target = rel ? attr(rel, 'Target') : 'worksheets/sheet1.xml'; const xml = await get(target.startsWith('/') ? target.slice(1) : 'xl/' + target); if (!xml) fail('bad_table');
  const shared = [...((await get('xl/sharedStrings.xml')) || '').matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map((m) => texts(m[1] || ''));
  const rows = []; let rn = 0;
  for (const r of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    rn = Number(attr(' ' + r[1], 'r')) || rn + 1; const cells = []; let cn = -1;
    for (const c of (r[2] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = attr(' ' + c[1], 'r'), t = attr(' ' + c[1], 't'); cn = ref ? column(ref) : cn + 1; const body = c[2] || '';
      const v = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(body)?.[1] ?? '';
      cells[cn] = t === 's' ? shared[+v] ?? '' : t === 'inlineStr' ? texts(body) : t === 'str' ? unesc(v) : t === 'b' ? (v === '1' ? 'TRUE' : 'FALSE') : t === 'e' ? '' : number(v);
    }
    rows.push({ n: rn, cells: Array.from(cells, (x) => String(x ?? '').trim()) });
  }
  return rows;
}
function readCsv(b) {
  let text; try { text = b[0] === 0xff && b[1] === 0xfe ? new TextDecoder('utf-16le').decode(b) : new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { fail('bad_encoding'); } // an old Excel .csv has already lost letters such as ə
  text = text.replace(/^\ufeff/, '').replace(/^sep=(.)\r?\n/i, ''); const first = text.split(/\r?\n/, 1)[0].replace(/"[^"]*"/g, '');
  const sep = [';', '\t', ','].map((s) => [first.split(s).length, s]).sort((x, y) => y[0] - x[0])[0][1];
  const rows = []; let cells = [], cur = '', q = false, n = 1, start = 1;
  const cell = () => { cells.push(cur.trim()); cur = ''; }; const row = () => { cell(); rows.push({ n: start, cells }); cells = []; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i]; if (c === '\n') n++;
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else if (c !== '\r') cur += c; }
    else if (c === '"' && !cur.trim()) { q = true; cur = ''; } else if (c === sep) cell(); else if (c === '\n') { row(); start = n; } else if (c !== '\r') cur += c;
  }
  if (cur || cells.length) row();
  return rows;
}
// -> [{ n: row number as Excel shows it, cells: [text] }], empty rows left out. Throws { code }.
export async function readTable(bytes) {
  const b = new Uint8Array(bytes); if (b.length > MAX_FILE) fail('table_too_large'); if (!b.length) fail('empty_table');
  if (b[0] === 0xd0 && b[1] === 0xcf) fail('old_excel'); // .xls, or a file closed with a password
  let rows; if (b[0] === 0x50 && b[1] === 0x4b) { try { rows = await readXlsx(b); } catch (e) { if (e.code) throw e; fail('bad_table'); } } else { if (b.subarray(0, 2000).some((x, i) => x === 0 && !(b[0] === 0xff && b[1] === 0xfe))) fail('bad_table'); rows = readCsv(b); }
  return rows.filter((r) => r.cells.some((x) => x !== ''));
}

/* ---------------- writing */
const esc = (s) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const colName = (i) => (i >= 26 ? colName(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));
let table; const crc = (b) => { table ||= Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; }); let c = ~0; for (const x of b) c = table[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
function zip(files) { // stored, not compressed: the templates are a few kilobytes
  const parts = [], dir = []; let at = 0;
  for (const [name, text] of files) {
    const n = te.encode(name), d = te.encode(text), sum = crc(d);
    const head = (sig, extra) => { const h = new DataView(new ArrayBuffer(extra ? 46 : 30)); let o = 0; const u16 = (x) => { h.setUint16(o, x, true); o += 2; }, u32 = (x) => { h.setUint32(o, x, true); o += 4; };
      u32(sig); if (extra) u16(20); u16(20); u16(0x800); u16(0); u16(0); u16(0x5c21); u32(sum); u32(d.length); u32(d.length); u16(n.length); u16(0); if (extra) { u16(0); u16(0); u16(0); u32(0); u32(at); } return new Uint8Array(h.buffer); };
    dir.push(head(0x02014b50, true), n); const l = head(0x04034b50, false); parts.push(l, n, d); at += l.length + n.length + d.length;
  }
  const size = dir.reduce((a, x) => a + x.length, 0); const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, at, true);
  const all = [...parts, ...dir, new Uint8Array(e.buffer)]; const out = new Uint8Array(all.reduce((a, x) => a + x.length, 0)); let o = 0; for (const x of all) { out.set(x, o); o += x.length; }
  return out;
}
// sheets: [{ name, rows: [[value]], widths: [n], text: [column index kept as text], lists: [{ col, ref }], hidden }]. The first row is a bold header that stays in view.
export function writeXlsx(sheets) {
  const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"', X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const cell = (v, r, c, s) => { if (v === '' || v == null) return ''; const at = `r="${colName(c)}${r}"${s ? ` s="${s}"` : ''}`; return typeof v === 'number' ? `<c ${at}><v>${v}</v></c>` : `<c ${at} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`; };
  const sheetXml = (s) => `${X}<worksheet ${NS}><sheetViews><sheetView workbookViewId="0"${s === sheets[0] ? ' tabSelected="1"' : ''}><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    + `<cols>${s.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"${s.text?.includes(i) ? ' style="2"' : ''}/>`).join('')}</cols>`
    + `<sheetData>${s.rows.map((row, i) => `<row r="${i + 1}">${row.map((v, c) => cell(v, i + 1, c, i ? (s.wrap ? 3 : s.text?.includes(c) ? 2 : 0) : 1)).join('')}</row>`).join('')}</sheetData>`
    + (s.lists?.length ? `<dataValidations count="${s.lists.length}">${s.lists.map((l) => `<dataValidation type="list" errorStyle="warning" allowBlank="1" showErrorMessage="1" sqref="${colName(l.col)}2:${colName(l.col)}1001"><formula1>${esc(l.ref)}</formula1></dataValidation>`).join('')}</dataValidations>` : '') + '</worksheet>';
  return zip([
    ['[Content_Types].xml', `${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${X}<Relationships xmlns="${P}"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${X}<workbook ${NS} xmlns:r="${R}"><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name.replace(/[\\/?*[\]:']/g, ' ').slice(0, 31))}" sheetId="${i + 1}"${s.hidden ? ' state="hidden"' : ''} r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${X}<Relationships xmlns="${P}">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${X}<styleSheet ${NS}><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFDE9C8"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="4"><xf/><xf numFmtId="49" fontId="1" fillId="2" borderId="0" applyFont="1" applyFill="1" applyNumberFormat="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="49" fontId="0" fillId="0" borderId="0" applyNumberFormat="1"/><xf fontId="0" fillId="0" borderId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)])
  ]);
}
