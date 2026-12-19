/* Automatic 360° model for any product, built from its category and specs.
   The demo's original products have hand-tuned jobs (jobs.js); every new product a seller adds gets a job
   from this function, so its 360° view exists as soon as the product is saved. No upload or service needed:
   the parametric models in models.js take the product's own specs (poles, rating, colour, gangs, colour
   temperature, brand colour and so on). Returns null when the category has no model yet. */
const BRAND = { Bosch: '#1f5fa8', Makita: '#0a9aa8', DeWalt: '#f5b800', Ingco: '#f08a00', Fluke: '#f6c400', 'UNI-T': '#d8262f', Metabo: '#1e8a4c', Hilti: '#d2051e' };
const ACCENT = { ABB: '#d9232e', 'Schneider Electric': '#3dcd58', Hager: '#f39200', IEK: '#e5322d', EKF: '#00843d', Legrand: '#d9232e' };
const HANDLE = { 'Schneider Electric': '#3c3f47', Hager: '#5d6068', EKF: '#2a2b30' };
const COLOR = { 'Ağ': '#f6f6f4', 'Qara': '#16171a', 'Bej': '#efe6d4', 'Antrasit': '#4a4b50' };
const SHEATH = { 'VVG-ng': '#1c1d21', NYM: '#c9cbcf', PVS: '#f1f1ef', ShVVP: '#f3f3f1' };
const num = (v, d) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : d; };

export function autoJob(p) {
  const a = p.attrs || {}; const t = String(p.title || ''); const b = p.brand_name || '';
  const cat = p.category_slug || '';
  const has = (s) => t.toLowerCase().includes(s.toLowerCase());
  if (cat === 'kabel') {
    const cores = Math.round(num(a.cores, 3)), sq = num(a.section, 2.5);
    const type = a.cable_type || Object.keys(SHEATH).find((k) => t.includes(k)) || 'VVG-ng';
    const alu = a.material === 'Alüminium' || has('AVVG') || has('alüminium');
    const sheath = SHEATH[type] || '#1c1d21';
    const dia = 0.9 + 0.12 * Math.sqrt(sq) * cores / 3 * 1.5;
    return { model: 'cable', sheath, dark: sheath === '#1c1d21', cores, dia: Math.round(Math.min(dia, 2.2) * 100) / 100, flat: type === 'ShVVP', alu };
  }
  if (cat === 'avtomat') {
    const dev = a.device || (has('Paylayıcı') ? 'Paylayıcı qutu' : has('UZO') ? 'UZO' : has('Diferensial') ? 'Diferensial avtomat' : 'Avtomat açar');
    if (dev === 'Paylayıcı qutu') return { model: 'panel', metal: has('ShRN') || has('metal') };
    const rcd = dev !== 'Avtomat açar'; const cur = Math.round(num(a.current, 16));
    const label = rcd ? (a.curve ? a.curve + cur : cur + 'A') : (a.curve || 'C') + cur;
    return { model: 'breaker', poles: Math.min(4, Math.max(1, Math.round(num(a.poles, rcd ? 2 : 1)))), label, rcd,
      accent: ACCENT[b] || '#d9232e', handle: HANDLE[b] || '#2a2b30', sub: rcd ? '30mA' : Math.round(num(a.kA, 6) * 1000) + '' };
  }
  if (cat === 'rozetka') {
    const item = a.item || (has('Açar') ? 'Açar' : has('Uzadıcı') ? 'Uzadıcı' : 'Rozetka');
    const color = COLOR[a.color] || '#f6f6f4'; const two = num(a.gangs, 1) > 1;
    if (item === 'Uzadıcı') return { model: 'strip' };
    if (item === 'Açar') return { model: 'switchP', color, keys: two ? 2 : 1, square: b === 'Viko' };
    return { model: 'socket', color, gang: two ? 2 : 1, ip: !!a.ip && a.ip !== 'IP20', square: b === 'Viko' || has('Valena') };
  }
  if (cat === 'isiq') {
    const k = Math.round(num(a.kelvin, 4000));
    const lamp = a.lamp || (has('panel') ? 'Panel' : has('projektor') ? 'Projektor' : has('lent') ? 'LED lent' : 'Lampa');
    if (lamp === 'Panel') return { model: 'ledPanel', k };
    if (lamp === 'Projektor') return { model: 'flood', k, big: num(a.power, 50) >= 100 };
    if (lamp === 'LED lent') return { model: 'ledStrip', k: 3000 };
    return { model: 'bulb', k, shape: a.base === 'GU10' ? 'gu10' : a.base === 'E14' ? 'candle' : 'a60' };
  }
  if (cat === 'aletler') {
    const tool = a.tool || ['Bolqarka', 'Perforator', 'Şurupovert', 'Drel'].find((x) => has(x)) || 'Drel';
    return { model: 'tool', kind: { Bolqarka: 'grinder', Perforator: 'perf', 'Şurupovert': 'cordless', Drel: 'drill' }[tool], color: BRAND[b] || '#1f5fa8' };
  }
  if (cat === 'olcu') {
    const color = BRAND[b] || '#f6c400';
    const dev = a.device || (has('Kleşşi') ? 'Kleşşi-ampermetr' : has('İzolyasiya') ? 'İzolyasiya testeri' : has('indikator') ? 'Gərginlik indikatoru' : 'Multimetr');
    if (dev === 'Kleşşi-ampermetr') return { model: 'meter', kind: 'clamp', color, read: '12.48' };
    if (dev === 'İzolyasiya testeri') return { model: 'meter', kind: 'insul', color, read: '550', unit: 'MΩ' };
    if (dev === 'Gərginlik indikatoru') return { model: 'meter', kind: 'tester', color };
    return { model: 'meter', color, read: '230.4', unit: 'V' };
  }
  if (cat === 'gunes') {
    const item = a.item || ['İnvertor', 'Akkumulyator', 'Stabilizator', 'Günəş paneli'].find((x) => has(x)) || 'Günəş paneli';
    if (item === 'İnvertor') return { model: 'inverter', hybrid: b === 'Deye' };
    if (item === 'Akkumulyator') return { model: 'battery', stack: b === 'Huawei' };
    if (item === 'Stabilizator') return { model: 'stabilizer' };
    return { model: 'solarPanel', poly: a.panel === 'Polikristal' };
  }
  if (cat === 'montaj') {
    const item = a.item || ['Qofrə boru', 'Kabel kanalı', 'Montaj qutusu', 'Klemma', 'İzolyasiya lenti'].find((x) => has(x.split(' ')[0])) || '';
    if (item === 'Qofrə boru') return { model: 'pipe', color: '#8e9299', dia: num(a.size, 20) <= 16 ? 1.6 : 2.0 };
    if (item === 'Kabel kanalı') return { model: 'channel' };
    if (item === 'Montaj qutusu') return { model: 'jbox', color: '#2f6fd6' };
    if (item === 'Klemma') return { model: 'clamp' };
    if (item === 'İzolyasiya lenti') return { model: 'tape' };
  }
  return null;
}
