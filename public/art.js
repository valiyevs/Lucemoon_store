/* Lucemoon product illustrations: flat, consistent SVG drawings for each kind of product in the catalogue.
   Used when a seller has not uploaded a photo. Picked from the product title, brand and category.
   All drawings share one 200x200 grid, a soft floor shadow and one light direction (top left). */

export const BRAND = { Bosch: '#1f5fa8', Makita: '#0a9aa8', DeWalt: '#f5b800', Ingco: '#f08a00', Fluke: '#f6c400', 'UNI-T': '#d8262f',
  Huawei: '#d71920', Deye: '#1f63b6', Philips: '#0b5ed7', Osram: '#ff6a13', Feron: '#2b8a3e', ABB: '#d9232e', 'Schneider Electric': '#3dcd58',
  IEK: '#e5322d', EKF: '#00843d', Hager: '#f39200', Legrand: '#e2231a', Viko: '#00539f', Prysmian: '#00b2a9', Nexans: '#e30613' };
const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16); const f = (c) => Math.max(0, Math.min(255, Math.round(c * k))); return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((c) => f(c).toString(16).padStart(2, '0')).join(''); };
const floor = (rx = 62, cy = 176) => `<ellipse cx="100" cy="${cy}" rx="${rx}" ry="7" fill="#1b1530" opacity=".10"/>`;
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const svg = (body, label) => `<svg class="art" viewBox="0 0 200 200" ${label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'}>${body}</svg>`;
const COLORS = { 'ağ': ['#fbfbfd', '#e4e4ec'], antrasit: ['#4a4d57', '#33363f'], bej: ['#efe6d6', '#d9ccb6'], qara: ['#2c2d33', '#1c1d22'] };
const colorOf = (t) => { for (const k of Object.keys(COLORS)) if (t.includes(k)) return COLORS[k]; return COLORS['ağ']; };

/* ------------------------------------------------------------------ cable and installation */
function cable(t) {
  const black = /VVG|AVVG/.test(t), sheath = black ? '#2d2f37' : '#f2f2f6', edge = black ? '#17181d' : '#aeaebf', hi = black ? '#4b4e59' : '#ffffff';
  const cores = /4×|4x/.test(t) ? ['#8a5a2b', '#1f1f24', '#9aa0aa', '#3f7be0'] : /2×/.test(t) ? ['#8a5a2b', '#3f7be0'] : ['#8a5a2b', '#3f7be0', '#e9c94a'];
  const alu = /alüminium/i.test(t), metal = alu ? '#c9ced8' : '#e19a4c';
  const rings = [0, 1, 2, 3, 4].map((i) => `<ellipse cx="96" cy="${112 - i * 3}" rx="${64 - i * 1.5}" ry="${40 - i}" fill="none" stroke="${i % 2 ? edge : sheath}" stroke-width="11"/>`).join('');
  return floor(70, 160) + rings + `<ellipse cx="96" cy="100" rx="58" ry="35" fill="none" stroke="${hi}" stroke-width="2" opacity=".7"/>
    <ellipse cx="96" cy="104" rx="34" ry="18" fill="${shade(edge.length > 4 ? edge : '#cccccc', black ? 1 : .96)}" opacity="${black ? .55 : .35}"/>
    <path d="M150 118 C170 124 172 146 154 152" fill="none" stroke="${sheath}" stroke-width="12" stroke-linecap="round"/><path d="M150 118 C170 124 172 146 154 152" fill="none" stroke="${edge}" stroke-width="1.5" stroke-linecap="round" opacity=".6"/>
    ${cores.map((c, i) => `<path d="M${152 - i * 2} ${150 + i * 3} l-${18 + i * 3} ${6 + i * 2}" stroke="${c}" stroke-width="5.5" stroke-linecap="round"/><circle cx="${134 - i * 5}" cy="${156 + i * 5}" r="2.6" fill="${metal}"/>`).join('')}`;
}
function pipe(t) {
  const small = /16 mm/.test(t);
  return floor(66, 164) + [0, 1, 2, 3].map((i) => `<ellipse cx="100" cy="${116 - i * 4}" rx="${62 - i * 2}" ry="${36 - i}" fill="none" stroke="#5d6271" stroke-width="${small ? 11 : 14}" stroke-dasharray="3.2 2.2"/><ellipse cx="100" cy="${116 - i * 4}" rx="${62 - i * 2}" ry="${36 - i}" fill="none" stroke="#8d93a3" stroke-width="${small ? 6 : 8}" opacity=".55"/>`).join('')
    + '<path d="M156 120c16 8 18 30 2 40" fill="none" stroke="#5d6271" stroke-width="13" stroke-dasharray="3.2 2.2" stroke-linecap="round"/><ellipse cx="157" cy="160" rx="7" ry="4" fill="#2a2d36"/>';
}
function channel() {
  const piece = (x, y, w) => `<g transform="translate(${x} ${y})"><path d="M0 0l${w} -${w * .38}l26 10l-${w} ${w * .38}z" fill="#ffffff" stroke="#d3d3dd"/><path d="M0 0l26 10v16l-26 -10z" fill="#e8e8ef" stroke="#d3d3dd"/><path d="M26 10l${w} -${w * .38}v16l-${w} ${w * .38}z" fill="#f4f4f8" stroke="#d3d3dd"/></g>`;
  return floor(70, 170) + piece(30, 132, 120) + piece(38, 108, 112) + piece(46, 84, 104);
}
function jbox() {
  return floor(52, 170) + `<ellipse cx="100" cy="128" rx="52" ry="22" fill="#d9531e"/><rect x="48" y="86" width="104" height="42" fill="#f26a2e"/><ellipse cx="100" cy="86" rx="52" ry="22" fill="#ff8a4c"/>
    <ellipse cx="100" cy="86" rx="40" ry="15" fill="#e45d22"/><ellipse cx="100" cy="88" rx="30" ry="10" fill="#c94f1b"/>
    ${[60, 82, 118, 140].map((x) => `<ellipse cx="${x}" cy="${110 + (x > 100 ? 1 : 0)}" rx="7" ry="9" fill="#e45d22" stroke="#c94f1b"/>`).join('')}
    <circle cx="70" cy="84" r="3" fill="#b7471a"/><circle cx="130" cy="84" r="3" fill="#b7471a"/>`;
}
function clamp() {
  const unit = (x, y) => `<g transform="translate(${x} ${y})"><rect width="44" height="66" rx="6" fill="#e8f2fb" fill-opacity=".9" stroke="#b9cbe0"/><rect x="6" y="-8" width="9" height="40" rx="3" fill="#f39200"/><rect x="18" y="-8" width="9" height="40" rx="3" fill="#f39200"/><rect x="30" y="-8" width="9" height="40" rx="3" fill="#f39200"/>
    <rect x="6" y="40" width="32" height="18" rx="3" fill="#c7d6e6"/>${[11, 22, 33].map((cx) => `<circle cx="${cx}" cy="49" r="3.4" fill="#8aa0b8"/>`).join('')}</g>`;
  return floor(64, 168) + unit(44, 92) + unit(108, 84);
}
function tape() {
  const roll = (x, y, c) => `<g transform="translate(${x} ${y})"><ellipse cx="0" cy="18" rx="30" ry="12" fill="${shade(c, .72)}"/><rect x="-30" y="0" width="60" height="18" fill="${shade(c, .85)}"/><ellipse cx="0" cy="0" rx="30" ry="12" fill="${c}"/><ellipse cx="0" cy="0" rx="15" ry="6" fill="#efe7da"/><ellipse cx="0" cy="1" rx="10" ry="4" fill="#d8cdb9"/></g>`;
  return floor(70, 168) + roll(70, 128, '#2b6be0') + roll(130, 128, '#e33d33') + roll(100, 98, '#f0c419') + roll(100, 68, '#2fa65a');
}

/* ------------------------------------------------------------------ breakers */
function breakerModule(x, y, toggle = '#2c2d33', label = 'C16', w = 30) {
  return `<g transform="translate(${x} ${y})"><rect width="${w}" height="104" rx="4" fill="#fbfbfd" stroke="#d6d6e0"/><rect x="2" y="0" width="${w - 4}" height="16" rx="3" fill="#ececf2"/><rect x="2" y="88" width="${w - 4}" height="16" rx="3" fill="#ececf2"/>
    <circle cx="${w / 2}" cy="8" r="4" fill="#c4c4cf"/><circle cx="${w / 2}" cy="96" r="4" fill="#c4c4cf"/>
    <rect x="${w / 2 - 7}" y="36" width="14" height="30" rx="3" fill="#dcdce4"/><rect x="${w / 2 - 6}" y="34" width="12" height="18" rx="3" fill="${toggle}"/>
    <rect x="4" y="72" width="${w - 8}" height="10" rx="2" fill="#f1f1f6"/><text x="${w / 2}" y="80" font-size="7.5" font-family="Arial,sans-serif" font-weight="700" fill="#3a3a48" text-anchor="middle">${label}</text></g>`;
}
function breaker(t, brand) {
  const poles = +(t.match(/(\d)P/) || [0, 1])[1], label = (t.match(/[BCD]\d+/) || ['C16'])[0], tg = brand === 'ABB' ? '#3a3b44' : brand === 'Schneider Electric' ? '#2c2d33' : '#3b4a5e';
  const w = 30, total = poles * w, x0 = 100 - total / 2;
  const s = poles === 1 ? 1.45 : poles === 2 ? 1.3 : poles === 3 ? 1.12 : 1;
  return floor(26 + total * s / 1.6, 176) + `<g transform="translate(100 104) scale(${s}) translate(-100 -104)"><rect x="${x0 - 14}" y="104" width="${total + 28}" height="10" rx="2" fill="#b7bcc8"/>` + Array.from({ length: poles }, (_, i) => breakerModule(x0 + i * w, 52, tg, label, w)).join('')
    + (poles > 1 ? `<rect x="${x0 + w / 2 - 6}" y="40" width="${total - w + 12}" height="6" rx="2" fill="${tg}" transform="translate(0 4)"/>` : '') + '</g>';
}
function rcd(t) {
  return floor(66, 178) + `<g transform="translate(100 104) scale(1.3) translate(-100 -104)"><rect x="54" y="104" width="92" height="10" rx="2" fill="#b7bcc8"/>` + breakerModule(64, 52, '#1f5fa8', (t.match(/C16|40A/) || ['40A'])[0], 36) + breakerModule(100, 52, '#1f5fa8', '30mA', 36)
    + '<circle cx="118" cy="66" r="6" fill="#f2c200" stroke="#c59c00"/><text x="118" y="69" font-size="7" font-family="Arial" font-weight="700" fill="#5a4600" text-anchor="middle">T</text></g>';
}
function panel(t) {
  const n = /24/.test(t) ? 12 : 8;
  return floor(70, 176) + `<rect x="36" y="34" width="128" height="134" rx="10" fill="#f6f6f9" stroke="#d6d6e0"/><rect x="44" y="42" width="112" height="118" rx="7" fill="#e7e9ef"/>
    ${[0, 1].map((r) => `<rect x="52" y="${58 + r * 52}" width="96" height="6" rx="2" fill="#b7bcc8"/>${Array.from({ length: n / 2 }, (_, i) => `<rect x="${54 + i * (92 / (n / 2))}" y="${50 + r * 52}" width="${92 / (n / 2) - 2}" height="22" rx="2" fill="#fff" stroke="#d3d6de"/><rect x="${54 + i * (92 / (n / 2)) + (92 / (n / 2) - 2) / 2 - 2.5}" y="${55 + r * 52}" width="5" height="8" rx="1" fill="#3a3b44"/>`).join('')}`).join('')}
    <rect x="40" y="38" width="120" height="126" rx="8" fill="#cfe6ff" opacity=".22"/><path d="M48 46l40 0-40 40z" fill="#fff" opacity=".35"/><rect x="150" y="92" width="6" height="22" rx="3" fill="#b7bcc8"/>`;
}

/* ------------------------------------------------------------------ sockets, switches */
function frame(x, y, c) { return `<rect x="${x}" y="${y}" width="78" height="78" rx="16" fill="${c[0]}" stroke="${c[1]}" stroke-width="1.5"/><rect x="${x + 6}" y="${y + 6}" width="66" height="66" rx="12" fill="none" stroke="${c[1]}" opacity=".7"/>`; }
function socketFace(x, y, c, ground = true) {
  const dark = c[0] < '#8';
  return `<circle cx="${x + 39}" cy="${y + 39}" r="24" fill="${dark ? shade(c[0], 1.25) : '#f3f3f7'}" stroke="${c[1]}"/><circle cx="${x + 30}" cy="${y + 39}" r="3.6" fill="#1d1e24"/><circle cx="${x + 48}" cy="${y + 39}" r="3.6" fill="#1d1e24"/>
    ${ground ? `<rect x="${x + 36}" y="${y + 16}" width="6" height="5" rx="1" fill="#c9ccd4"/><rect x="${x + 36}" y="${y + 57}" width="6" height="5" rx="1" fill="#c9ccd4"/>` : ''}`;
}
function socket(t) {
  const c = colorOf(t), two = /2 yerli/.test(t);
  const big = (b) => `<g transform="translate(100 100) scale(1.4) translate(-100 -100)">${b}</g>`;
  if (/IP44/.test(t)) return floor(62, 172) + big(frame(61, 64, c) + socketFace(61, 64, c) + `<path d="M64 70h72v12c0 4-3 6-6 6H70c-3 0-6-2-6-6z" fill="#9fb8d6" opacity=".55"/><rect x="61" y="60" width="78" height="12" rx="6" fill="${c[1]}"/>`);
  return two ? floor(80, 160) + frame(22, 61, c) + `<rect x="22" y="61" width="156" height="78" rx="16" fill="${c[0]}" stroke="${c[1]}" stroke-width="1.5"/>` + socketFace(22, 61, c) + socketFace(100, 61, c)
    : floor(62, 166) + big(frame(61, 61, c) + socketFace(61, 61, c));
}
function switchP(t) {
  const c = colorOf(t), two = /2 yerli/.test(t), x0 = two ? 22 : 61, w = two ? 156 : 78;
  const dark = c[0] < '#8', line = dark ? '#5b5e69' : '#d2d3dc';
  const key = (x, w2) => `<rect x="${x}" y="70" width="${w2}" height="60" rx="9" fill="${dark ? shade(c[0], 1.18) : '#f7f7fa'}" stroke="${line}"/><path d="M${x + 3} 100h${w2 - 6}" stroke="${line}" stroke-width="1.4"/><rect x="${x + 4}" y="73" width="${w2 - 8}" height="25" rx="7" fill="${dark ? '#fff' : '#fff'}" opacity="${dark ? .07 : 1}"/><rect x="${x + w2 / 2 - 6}" y="112" width="12" height="3" rx="1.5" fill="${dark ? '#8b8e99' : '#b9bcc7'}"/>`;
  const body = `<rect x="${x0}" y="61" width="${w}" height="78" rx="16" fill="${c[0]}" stroke="${c[1]}" stroke-width="1.5"/>` + (two ? key(30, 68) + key(102, 68) : key(71, 58));
  return floor(two ? 80 : 62, two ? 160 : 166) + (two ? body : `<g transform="translate(100 100) scale(1.4) translate(-100 -100)">${body}</g>`);
}
function strip(t) {
  const c = colorOf(t);
  return floor(80, 156) + `<path d="M166 120c16 10 18 40-10 46-20 4-30-6-44 4" fill="none" stroke="#e4e4ec" stroke-width="7" stroke-linecap="round"/>
    <rect x="18" y="96" width="150" height="44" rx="14" fill="${c[0]}" stroke="${c[1]}" stroke-width="1.5" transform="rotate(-8 93 118)"/>
    <g transform="rotate(-8 93 118)">${[0, 1, 2, 3].map((i) => `<circle cx="${42 + i * 32}" cy="118" r="12" fill="#f1f1f5" stroke="${c[1]}"/><circle cx="${37 + i * 32}" cy="118" r="2.4" fill="#1d1e24"/><circle cx="${47 + i * 32}" cy="118" r="2.4" fill="#1d1e24"/>`).join('')}<rect x="150" y="110" width="10" height="16" rx="3" fill="#e5322d"/></g>`;
}

/* ------------------------------------------------------------------ lighting */
const warm = (t) => (t.match(/(\d{4})K/) || [0, 4000])[1] < 3500 ? '#ffd27a' : (t.match(/(\d{4})K/) || [0, 4000])[1] > 5500 ? '#dff1ff' : '#fff4d6';
function bulb(t) {
  const glow = warm(t);
  if (/GU10/.test(t)) return floor(40, 172) + `<circle cx="100" cy="74" r="56" fill="${glow}" opacity=".35"/><path d="M60 52h80l-18 70H78z" fill="#f3f3f7" stroke="#d5d5de"/><ellipse cx="100" cy="52" rx="40" ry="10" fill="${glow}" stroke="#e0d3a8"/>
    <rect x="80" y="122" width="40" height="22" rx="4" fill="#cfd2da"/><rect x="86" y="144" width="5" height="18" rx="2" fill="#a9adb8"/><rect x="109" y="144" width="5" height="18" rx="2" fill="#a9adb8"/>`;
  const candle = /E14/.test(t);
  const glass = candle ? 'M100 30c22 22 30 48 26 72-1 8-6 14-12 16H86c-6-2-11-8-12-16-4-24 4-50 26-72z' : 'M100 26c32 0 54 22 54 50 0 18-10 30-20 40-6 6-8 12-8 18H74c0-6-2-12-8-18-10-10-20-22-20-40 0-28 22-50 54-50z';
  return floor(40, 178) + `<circle cx="100" cy="${candle ? 78 : 76}" r="${candle ? 46 : 62}" fill="${glow}" opacity=".38"/><path d="${glass}" fill="#ffffff" stroke="#e3e3ea"/><path d="${glass}" fill="${glow}" opacity=".55"/>
    <path d="M${candle ? 92 : 76} ${candle ? 52 : 46}c-6 8-8 18-6 28" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".9"/>
    <rect x="76" y="132" width="48" height="14" rx="3" fill="#ececf2"/>${[0, 1, 2].map((i) => `<rect x="${79 + i}" y="${146 + i * 7}" width="${42 - i * 2}" height="6" rx="3" fill="#bfc3cc"/>`).join('')}<path d="M92 166h16l-4 8h-8z" fill="#3a3b44"/>`;
}
function ledPanel(t) {
  const glow = warm(t);
  return floor(76, 168) + `<path d="M28 116 100 80l72 36-72 36z" fill="#d9dbe2"/><path d="M28 112 100 76l72 36-72 36z" fill="#f6f6f9" stroke="#d1d3db"/><path d="M38 112 100 81l62 31-62 31z" fill="${glow}"/><path d="M38 112 100 81l62 31-62 31z" fill="#fff" opacity=".45"/>
    <path d="M28 112v6l72 36v-6zM172 112v6l-72 36v-6z" fill="#c9ccd5"/>`;
}
function flood(t) {
  const glow = warm(t);
  return floor(64, 174) + `<circle cx="100" cy="92" r="70" fill="${glow}" opacity=".3"/><path d="M40 98v40c0 8 6 12 14 12h92c8 0 14-4 14-12V98" fill="none" stroke="#4a4c56" stroke-width="7" stroke-linecap="round"/><rect x="84" y="148" width="32" height="16" rx="4" fill="#4a4c56"/>
    <rect x="46" y="42" width="108" height="98" rx="12" fill="#2e3039"/>${Array.from({ length: 7 }, (_, i) => `<rect x="${54 + i * 14}" y="34" width="7" height="12" rx="2" fill="#24262e"/>`).join('')}
    <rect x="55" y="51" width="90" height="80" rx="7" fill="${glow}"/><rect x="55" y="51" width="90" height="80" rx="7" fill="#fff" opacity=".4"/>${[0, 1, 2].map((r) => [0, 1, 2, 3].map((k) => `<circle cx="${70 + k * 20}" cy="${68 + r * 23}" r="5" fill="#fff" opacity=".85"/>`).join('')).join('')}<path d="M60 56h44l-44 34z" fill="#fff" opacity=".35"/>`;
}
function ledStrip(t) {
  const glow = warm(t);
  return floor(70, 172) + `<circle cx="78" cy="98" r="50" fill="#f1f1f5" stroke="#d6d6df"/><circle cx="78" cy="98" r="22" fill="#e3e3ea"/>
    ${[44, 38, 32].map((r) => `<circle cx="78" cy="98" r="${r}" fill="none" stroke="#fff6dc" stroke-width="5"/>`).join('')}
    <path d="M122 118c20 8 40 14 52 34" fill="none" stroke="#fff6dc" stroke-width="9" stroke-linecap="round"/><path d="M122 118c20 8 40 14 52 34" fill="none" stroke="${glow}" stroke-width="22" stroke-linecap="round" opacity=".45"/>
    ${[0, 1, 2, 3, 4].map((i) => `<rect x="${128 + i * 10}" y="${118 + i * (i > 2 ? 6 : 4)}" width="5" height="5" rx="1" fill="#ffd25a" transform="rotate(25 ${130 + i * 10} ${120 + i * 4})"/>`).join('')}`;
}

/* ------------------------------------------------------------------ power tools */
function tool(t, brand) {
  const c = BRAND[brand] || '#1f5fa8', d = shade(c, .72), g = '#2b2c33', bat = /Şurupovert/.test(t);
  if (/Bolqarka/.test(t)) return floor(70, 166) + `<rect x="30" y="92" width="110" height="38" rx="19" fill="${c}"/><rect x="30" y="92" width="110" height="12" rx="6" fill="#fff" opacity=".18"/>${Array.from({ length: 5 }, (_, i) => `<rect x="${44 + i * 8}" y="98" width="3" height="26" rx="1.5" fill="${d}"/>`).join('')}
    <rect x="132" y="86" width="26" height="50" rx="8" fill="${g}"/><ellipse cx="162" cy="146" rx="30" ry="9" fill="#9aa0ac"/><ellipse cx="162" cy="143" rx="30" ry="9" fill="#c9ccd5"/><path d="M134 136a30 22 0 0 1 56 0" fill="${g}"/><rect x="66" y="74" width="14" height="22" rx="4" fill="${g}"/>`;
  if (/Perforator/.test(t)) return floor(76, 170) + `<rect x="34" y="66" width="118" height="44" rx="14" fill="${c}"/><rect x="34" y="66" width="118" height="12" rx="6" fill="#fff" opacity=".18"/><rect x="146" y="78" width="22" height="20" rx="4" fill="${g}"/><rect x="166" y="84" width="22" height="8" rx="2" fill="#a9adb8"/>
    <path d="M44 106h40l-6 52H50z" fill="${g}"/><path d="M38 110c-6 20-4 38 6 48" stroke="${g}" stroke-width="10" fill="none" stroke-linecap="round"/><rect x="40" y="156" width="46" height="14" rx="5" fill="${d}"/><rect x="74" y="112" width="8" height="14" rx="3" fill="#d5d7de"/>`;
  return floor(64, 172) + `<path d="M40 60h94c12 0 20 8 20 20v10c0 12-8 20-20 20H40c-6 0-10-4-10-10V70c0-6 4-10 10-10z" fill="${c}"/><path d="M40 60h94c8 0 14 4 17 10H34c1-6 3-10 6-10z" fill="#fff" opacity=".2"/>
    <path d="M150 70h12l14 8v14l-14 8h-12z" fill="${g}"/><path d="M176 80h18v10h-18z" fill="#b9bdc7"/><path d="M194 82l4 3-4 3z" fill="#b9bdc7"/><path d="M60 110h40l-8 44H66z" fill="${g}"/><rect x="72" y="110" width="9" height="16" rx="3" fill="#d5d7de"/>
    ${bat ? `<rect x="50" y="152" width="62" height="20" rx="6" fill="${g}"/><rect x="56" y="156" width="50" height="4" rx="2" fill="${c}"/>` : `<path d="M66 154c-2 10-18 14-30 12" stroke="${g}" stroke-width="6" fill="none" stroke-linecap="round"/><rect x="58" y="148" width="40" height="10" rx="4" fill="${d}"/>`}`;
}

/* ------------------------------------------------------------------ meters */
function meter(t, brand) {
  const c = BRAND[brand] || '#f6c400', d = shade(c, .78);
  const probes = `<path d="M60 150c-20 10-30 18-34 26" stroke="#d8262f" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M140 150c20 10 30 18 34 26" stroke="#1d1e24" stroke-width="5" fill="none" stroke-linecap="round"/>`;
  if (/Kleşşi/.test(t)) return floor(40, 180) + `<path d="M70 66c0-34 60-34 60 0" fill="none" stroke="${d}" stroke-width="16" stroke-linecap="round"/><path d="M70 66c0-34 60-34 60 0" fill="none" stroke="${c}" stroke-width="10" stroke-linecap="round"/>
    <rect x="66" y="62" width="68" height="114" rx="16" fill="${c}"/><rect x="74" y="74" width="52" height="30" rx="5" fill="#cfd9cf"/><text x="100" y="95" font-size="15" font-family="Arial" font-weight="700" fill="#2b3a2b" text-anchor="middle">8.27</text>
    <circle cx="100" cy="134" r="17" fill="#2b2c33"/><circle cx="100" cy="134" r="6" fill="#4a4c56"/><rect x="58" y="76" width="10" height="20" rx="3" fill="#2b2c33"/>`;
  if (/İzolyasiya/.test(t)) return floor(64, 172) + `<rect x="40" y="56" width="120" height="106" rx="14" fill="${c}"/><rect x="50" y="66" width="70" height="40" rx="5" fill="#cfd9cf"/><text x="85" y="92" font-size="14" font-family="Arial" font-weight="700" fill="#2b3a2b" text-anchor="middle">500V</text>
    <circle cx="132" cy="120" r="18" fill="#2b2c33"/><circle cx="132" cy="120" r="6" fill="#4a4c56"/>${[0, 1, 2].map((i) => `<rect x="${52 + i * 22}" y="${116}" width="16" height="10" rx="3" fill="#2b2c33"/>`).join('')}<rect x="52" y="134" width="60" height="18" rx="4" fill="#e33d33"/>`;
  if (/indikator/.test(t)) return floor(56, 176) + `<rect x="40" y="40" width="34" height="110" rx="12" fill="${c}"/><rect x="126" y="40" width="34" height="110" rx="12" fill="${c}"/><rect x="47" y="56" width="20" height="38" rx="4" fill="#2b2c33"/>${[0, 1, 2, 3].map((i) => `<circle cx="57" cy="${62 + i * 9}" r="2.6" fill="${i < 2 ? '#3dd16b' : '#ff5a4f'}"/>`).join('')}
    <path d="M57 150v10M143 150v10" stroke="#9aa0ac" stroke-width="4" stroke-linecap="round"/><path d="M74 110c30 30 22 50 52 0" stroke="#2b2c33" stroke-width="5" fill="none"/>`;
  return floor(54, 180) + probes + `<rect x="54" y="30" width="92" height="140" rx="18" fill="${c}"/><rect x="62" y="38" width="76" height="124" rx="12" fill="#2b2c33"/><rect x="70" y="46" width="60" height="34" rx="4" fill="#cfd9cf"/>
    <text x="100" y="70" font-size="15" font-family="Arial" font-weight="700" fill="#2b3a2b" text-anchor="middle">230.4</text><circle cx="100" cy="112" r="20" fill="#3d3f49"/><circle cx="100" cy="112" r="14" fill="#53565f"/><rect x="98" y="96" width="4" height="12" rx="2" fill="#f2f2f5"/>
    ${[78, 100, 122].map((x, i) => `<circle cx="${x}" cy="148" r="5" fill="${i === 0 ? '#d8262f' : '#1a1b20'}" stroke="#53565f"/>`).join('')}`;
}

/* ------------------------------------------------------------------ solar and backup power */
function solarPanel() {
  const cells = []; for (let r = 0; r < 6; r++) for (let k = 0; k < 4; k++) cells.push(`<rect x="${46 + k * 27}" y="${36 + r * 19}" width="25" height="17" rx="1.5" fill="${(r + k) % 2 ? '#1d3f7a' : '#234b8f'}"/>`);
  return floor(66, 176) + `<path d="M66 150l-10 22M134 150l10 22" stroke="#9aa0ac" stroke-width="6" stroke-linecap="round"/><g transform="skewX(-8) translate(18 0)"><rect x="40" y="30" width="120" height="126" rx="4" fill="#cfd3db"/><rect x="44" y="34" width="112" height="118" fill="#152c56"/>${cells.join('')}<path d="M44 34l50 0-50 60z" fill="#fff" opacity=".12"/></g>`;
}
function inverter(t, brand) {
  const c = BRAND[brand] || '#1f63b6';
  return floor(56, 176) + `<rect x="48" y="30" width="104" height="140" rx="14" fill="#f6f6f9" stroke="#d6d6df"/><rect x="48" y="30" width="104" height="16" rx="8" fill="#ffffff"/><rect x="62" y="54" width="52" height="30" rx="4" fill="#1e2330"/><path d="M68 74l8-8 8 6 8-10 8 6" stroke="#53e08a" stroke-width="2.4" fill="none"/>
    <circle cx="132" cy="62" r="5" fill="#53e08a"/><circle cx="132" cy="76" r="5" fill="#ffc83d"/><rect x="62" y="100" width="76" height="5" rx="2.5" fill="${c}"/>${[0, 1, 2, 3].map((i) => `<rect x="62" y="${116 + i * 10}" width="76" height="4" rx="2" fill="#e3e4ea"/>`).join('')}
    ${[70, 90, 110, 130].map((x) => `<rect x="${x - 4}" y="170" width="8" height="8" rx="2" fill="#3a3b44"/>`).join('')}`;
}
function battery(t, brand) {
  const c = BRAND[brand] || '#1f63b6';
  return floor(48, 178) + `<rect x="56" y="26" width="88" height="148" rx="12" fill="#f3f3f7" stroke="#d6d6df"/><rect x="56" y="26" width="88" height="22" rx="10" fill="#ffffff"/><rect x="68" y="60" width="64" height="6" rx="3" fill="${c}"/>
    ${[0, 1, 2, 3].map((i) => `<rect x="${72 + i * 15}" y="84" width="11" height="22" rx="3" fill="${i < 3 ? '#3dd16b' : '#d9dbe2'}"/>`).join('')}<rect x="68" y="128" width="64" height="30" rx="5" fill="#e6e7ec"/><circle cx="100" cy="143" r="7" fill="#3a3b44"/>`;
}
function stabilizer() {
  return floor(62, 172) + `<rect x="40" y="56" width="120" height="108" rx="12" fill="#2b2c33"/><rect x="40" y="56" width="120" height="14" rx="7" fill="#44464f"/><rect x="54" y="80" width="56" height="30" rx="4" fill="#163222"/><text x="82" y="101" font-size="15" font-family="Arial" font-weight="700" fill="#53e08a" text-anchor="middle">220V</text>
    <circle cx="134" cy="95" r="12" fill="#44464f"/><circle cx="134" cy="95" r="4" fill="#ffc83d"/>${[0, 1, 2].map((i) => `<circle cx="${62 + i * 26}" cy="138" r="9" fill="#f1f1f5"/><circle cx="${59 + i * 26}" cy="138" r="1.8" fill="#1d1e24"/><circle cx="${65 + i * 26}" cy="138" r="1.8" fill="#1d1e24"/>`).join('')}<rect x="126" y="128" width="20" height="20" rx="4" fill="#e5322d"/>`;
}

/* ------------------------------------------------------------------ pick */
const RULES = [
  [/^Kabel kanal/i, channel], [/^Kabel /i, cable], [/Qofrə/i, pipe], [/Montaj qutusu/i, jbox], [/Klemma/i, clamp], [/İzolyasiya lenti/i, tape],
  [/Avtomat açar/i, breaker], [/Diferensial|UZO/i, rcd], [/Paylayıcı qutu/i, panel],
  [/^Rozetka/i, socket], [/^Açar/i, switchP], [/Uzadıcı/i, strip],
  [/LED lent/i, ledStrip], [/LED panel/i, ledPanel], [/projektor/i, flood], [/lampa/i, bulb],
  [/Drel|Perforator|Bolqarka|Şurupovert/i, tool], [/Multimetr|Kleşşi|İzolyasiya testeri|indikator/i, meter],
  [/Günəş paneli/i, solarPanel], [/İnvertor/i, inverter], [/Akkumulyator/i, battery], [/Stabilizator/i, stabilizer]
];
const BY_ICON = { cable: () => cable('Kabel NYM 3×2.5'), breaker: (t) => breaker('1P C16', 'ABB'), socket: () => socket('ağ'), bulb: () => bulb('3000K E27'), drill: () => tool('Drel', 'Bosch'),
  meter: () => meter('Multimetr', 'Fluke'), solar: solarPanel, box: jbox, plug: () => socket('ağ') };
/** Illustration for a product ({title, brand_name, category_icon}); falls back to the category's drawing. */
export function productArt(p) {
  const t = p.title || '', b = p.brand_name || '';
  for (const [re, fn] of RULES) if (re.test(t)) return svg(fn(t, b), t);
  return svg((BY_ICON[p.category_icon] || BY_ICON.box)(t, b), t);
}
/** Tint of the image tile behind a product, by category, so a grid reads as a calm, varied shelf. */
export const TINT = { cable: '#eef3f8', breaker: '#f1f1f6', socket: '#f4f1ec', bulb: '#fbf5e6', drill: '#edf3f7', meter: '#fbf6e3', solar: '#ebf1fa', box: '#f7efe9', plug: '#f1f1f6' };
export function categoryArt(icon) { return svg((BY_ICON[icon] || BY_ICON.box)('', ''), ''); }
