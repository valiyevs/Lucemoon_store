import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/* ---------- helpers */
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
export const M = {
  plastic: (c, r = 0.42, cc = 0.25) => new THREE.MeshPhysicalMaterial({ color: c, roughness: r, metalness: 0, clearcoat: cc, clearcoatRoughness: 0.4 }),
  matte: (c, r = 0.78) => new THREE.MeshStandardMaterial({ color: c, roughness: r }),
  rubber: (c = '#27282d') => new THREE.MeshStandardMaterial({ color: c, roughness: 0.88 }),
  metal: (c = '#cfd2d8', r = 0.26) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: 1 }),
  copper: () => new THREE.MeshStandardMaterial({ color: '#e08a52', metalness: 1, roughness: 0.28 }),
  alu: () => new THREE.MeshStandardMaterial({ color: '#d4d7dd', metalness: 1, roughness: 0.34 }),
  glass: (c = '#ffffff', op = 0.35) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.05, metalness: 0, transparent: true, opacity: op, clearcoat: 1, clearcoatRoughness: 0.05 }),
  glow: (c, i = 1) => new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: c, emissiveIntensity: i, roughness: 0.6 }),
  tex: (t, o = {}) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, ...o })
};
const rbox = (w, h, d, r, m) => new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 5, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3)), m);
const cyl = (rt, rb, h, m, seg = 56) => new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
const at = (o, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };
const grp = (...k) => { const g = new THREE.Group(); k.flat().forEach((x) => x && g.add(x)); return g; };
const plane = (w, h, m) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
const tex = (draw, w = 512, h = 256) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const lathe = (pts, m, seg = 96) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), m);
const tube = (pts, r, m, seg = 200) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, 20, false), m);
const align = (o, from, dir) => { o.quaternion.setFromUnitVectors(from.clone().normalize(), dir.clone().normalize()); return o; };
const stripeTex = (a, b, n = 10) => tex((x, w, h) => { x.fillStyle = a; x.fillRect(0, 0, w, h); x.fillStyle = b; for (let i = -n; i < n * 2; i++) { x.beginPath(); x.moveTo(i * w / n, 0); x.lineTo(i * w / n + w / n / 2, 0); x.lineTo(i * w / n + w / n / 2 - h * 0.6, h); x.lineTo(i * w / n - h * 0.6, h); x.fill(); } }, 256, 64);
const font = (x, s, wgt = 700) => { x.font = `${wgt} ${s}px Arial, Helvetica, sans-serif`; };
const CORE = { brown: '#7a4a2a', blue: '#2f63c6', black: '#202125', grey: '#8d9098', pe: 'pe' };
const coreMat = (c) => c === 'pe' ? new THREE.MeshPhysicalMaterial({ map: stripeTex('#2fa44f', '#f1d21c', 6), roughness: 0.4, clearcoat: 0.3 }) : M.plastic(CORE[c], 0.38, 0.3);

/* ---------- cable coil */
function cable(j) {
  seed = 11; const g = new THREE.Group(); const d = j.dia || 1.15, R = 8.2, rows = 4, cols = 5;
  const sheath = j.flat ? M.plastic(j.sheath, 0.45, 0.25) : M.plastic(j.sheath, j.dark ? 0.36 : 0.48, 0.35);
  for (let i = 0; i < rows; i++) for (let k = 0; k < cols; k++) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(R + k * d * 0.97 + (rnd() - 0.5) * 0.18, d / 2, 28, 220), sheath);
    at(t, (rnd() - 0.5) * 0.25, d / 2 + i * d * 0.93, (rnd() - 0.5) * 0.25, Math.PI / 2 + (rnd() - 0.5) * 0.03, 0, (rnd() - 0.5) * 0.03);
    if (j.flat) t.scale.set(1, 1, 0.75);
    g.add(t);
  }
  const mid = R + (cols - 1) * d * 0.97 / 2, tie = M.plastic('#f4f4f2', 0.5, 0.1);
  for (const th of [0.5, 2.6, 4.7]) {
    const tt = new THREE.Mesh(new THREE.TorusGeometry(1, 0.11, 12, 64), tie);
    tt.scale.set(cols * d * 0.62, rows * d * 0.66, 1);
    tt.position.set(Math.cos(th) * mid, rows * d * 0.47, Math.sin(th) * mid); tt.rotation.y = -th; g.add(tt);
  }
  // free end leaving the coil towards the camera
  const th0 = 1.15, Ro = R + (cols - 1) * d * 0.97, y0 = rows * d * 0.93 - d * 0.4;
  const pts = [[Math.cos(th0 - 0.25) * Ro, y0, Math.sin(th0 - 0.25) * Ro], [Math.cos(th0) * (Ro + 0.2), y0 + 0.2, Math.sin(th0) * (Ro + 0.2)], [Math.cos(th0 + 0.15) * (Ro + 3), y0 + 0.4, Math.sin(th0 + 0.15) * (Ro + 3)], [Math.cos(th0 + 0.05) * (Ro + 6), y0 + 0.2, Math.sin(th0 + 0.05) * (Ro + 6)]];
  const lead = tube(pts, d / 2, sheath); if (j.flat) lead.scale.set(1, 1, 1); g.add(lead);
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))); const P = curve.getPoint(1), T = curve.getTangent(1);
  const cores = j.cores || 3, colors = { 2: ['brown', 'blue'], 3: ['brown', 'blue', 'pe'], 4: ['brown', 'black', 'grey', 'pe'] }[cores] || ['brown', 'blue', 'pe'];
  const ends = new THREE.Group();
  colors.forEach((c, i) => {
    const a = (i / colors.length) * Math.PI * 2 + 0.4, off = cores > 1 ? 0.2 : 0;
    const len = 2.4 - i * 0.18, ins = cyl(0.27, 0.27, len, coreMat(c), 24); at(ins, Math.cos(a) * off, len / 2, Math.sin(a) * off, Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12);
    const tip = cyl(0.16, 0.16, 0.8, j.alu ? M.alu() : M.copper(), 16); at(tip, Math.cos(a) * off * 1.6, len + 0.35, Math.sin(a) * off * 1.6, Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12);
    ends.add(ins, tip);
  });
  ends.position.copy(P); align(ends, new THREE.Vector3(0, 1, 0), T); g.add(ends);
  // printed label band on the outer ring
  return g;
}

/* ---------- DIN rail breaker */
function labelTex(main, sub, accent) {
  return tex((x, w, h) => { x.fillStyle = '#f7f7f5'; x.fillRect(0, 0, w, h); x.fillStyle = accent; x.fillRect(0, 0, w, 18); x.fillStyle = '#1c1d22'; font(x, 88); x.textAlign = 'center'; x.fillText(main, w / 2, 130); font(x, 34, 600); x.fillStyle = '#4a4c55'; x.fillText(sub, w / 2, 190); x.strokeStyle = '#4a4c55'; x.lineWidth = 3; x.strokeRect(w / 2 - 60, 210, 120, 30); font(x, 22, 700); x.fillText('230/400V', w / 2, 233); }, 256, 256);
}
function breaker(j) {
  const g = new THREE.Group(), W = 1.78, poles = j.poles || 1, body = M.plastic('#f3f3f1', 0.5, 0.15), dark = M.matte('#2b2c31', 0.6);
  const handle = M.plastic(j.handle || '#2a2b30', 0.4, 0.3), mods = j.rcd ? 2 : poles;
  for (let p = 0; p < mods; p++) {
    const x0 = (p - (mods - 1) / 2) * W;
    g.add(at(rbox(W - 0.05, 8.6, 4.4, 0.16, body), x0, 4.3, 0));
    g.add(at(rbox(W - 0.05, 4.4, 1.7, 0.14, body), x0, 4.3, 2.6));
    g.add(at(rbox(W - 0.05, 1.2, 0.6, 0.1, body), x0, 7.9, 2.35)); g.add(at(rbox(W - 0.05, 1.2, 0.6, 0.1, body), x0, 0.7, 2.35));
    for (const y of [8.62, -0.02]) { g.add(at(rbox(1.0, 0.1, 1.4, 0.04, dark), x0, y, 1.2)); const s = cyl(0.36, 0.36, 0.12, M.metal(), 24); at(s, x0, y + (y > 1 ? 0.06 : -0.06), 1.2); g.add(s); const sl = rbox(0.6, 0.06, 0.1, 0.02, M.metal('#888b92')); at(sl, x0, y + (y > 1 ? 0.13 : -0.13), 1.2); g.add(sl); }
    g.add(at(rbox(0.9, 1.7, 0.4, 0.12, dark), x0, 6.0, 3.43));
    if (!j.rcd || p === 0) { const lv = rbox(0.66, 1.55, 1.15, 0.22, handle); at(lv, x0, 6.35, 3.85, -0.42, 0, 0); g.add(lv); }
    const lab = plane(W - 0.32, W - 0.32, M.tex(labelTex(j.rcd ? (p === 0 ? j.label : '30mA') : p === 0 ? j.label : '', j.sub || '6000', j.accent || '#d9232e')));
    if (j.rcd && p === 1) { const tb = rbox(0.7, 0.7, 0.35, 0.15, M.plastic(j.test || '#f1c21b', 0.4, 0.3)); at(tb, x0, 6.1, 3.55); g.add(tb); }
    at(lab, x0, 3.35, 3.46); g.add(lab);
  }
  if (poles > 1 && !j.rcd) { const bar = rbox(W * (poles - 1) + 0.5, 0.42, 0.5, 0.15, handle); at(bar, 0, 6.95, 4.25, -0.42, 0, 0); g.add(bar); }
  g.add(at(rbox(W * mods - 0.2, 0.9, 0.5, 0.1, dark), 0, 0.6, -2.05));
  return g;
}

/* ---------- LED bulbs */
const KELVIN = { 3000: '#ffbf6e', 4000: '#ffe3b8', 6500: '#dceaff' };
function screwBase(r = 1.32, len = 2.3, steps = 9) {
  const pts = [[0.001, -0.55], [0.55, -0.55], [0.7, -0.35], [0.8, 0]];
  for (let i = 0; i <= steps; i++) pts.push([r - (i % 2 ? 0.1 : 0), (i / steps) * len]);
  pts.push([r + 0.05, len + 0.05]);
  const m = lathe(pts.slice(3), M.metal('#d4d6db', 0.3)), tip = lathe(pts.slice(0, 4), M.rubber('#1d1d21')), c = cyl(0.3, 0.3, 0.15, M.metal('#b89b5b', 0.3), 24); at(c, 0, -0.6, 0);
  return grp(m, tip, c);
}
function bulb(j) {
  const glow = KELVIN[j.k] || KELVIN[3000];
  if (j.shape === 'gu10') {
    const body = lathe([[0.001, 0], [1.6, 0], [2.4, 2.6], [2.5, 3.0], [2.45, 3.25], [0.001, 3.25]], M.metal('#c9ccd2', 0.32));
    const lt = tex((x, w, h) => { x.fillStyle = '#e9e7e2'; x.fillRect(0, 0, w, h); for (let r = w / 2; r > 8; r -= 22) { const gr = x.createRadialGradient(w / 2, h / 2, Math.max(0, r - 22), w / 2, h / 2, r); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(150,150,160,.55)'); x.fillStyle = gr; x.beginPath(); x.arc(w / 2, h / 2, r, 0, 7); x.fill(); } const g2 = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, 60); g2.addColorStop(0, '#fff6d8'); g2.addColorStop(1, 'rgba(255,220,140,0)'); x.fillStyle = g2; x.fillRect(0, 0, w, h); x.fillStyle = '#f7e39a'; x.fillRect(w / 2 - 18, h / 2 - 18, 36, 36); }, 512, 512);
    const lens = cyl(2.25, 2.25, 0.12, M.tex(lt, { roughness: 0.15, emissive: glow, emissiveIntensity: 0.12 }), 64); at(lens, 0, 3.24, 0, 0, 0, 0);
    const lip = lathe([[2.25, 3.2], [2.5, 3.2], [2.5, 3.45], [2.25, 3.45]], M.plastic('#f4f4f2', 0.35, 0.4)); 
    const pins = [-0.6, 0.6].map((x) => grp(at(cyl(0.12, 0.12, 0.8, M.metal(), 16), x, -0.4, 0), at(cyl(0.22, 0.22, 0.22, M.metal(), 16), x, -0.85, 0)));
    const g = grp(body, lens, lip, ...pins); g.rotation.x = 0.95; return g;
  }
  const candle = j.shape === 'candle';
  const base = screwBase(candle ? 0.72 : 1.32, candle ? 1.9 : 2.3, candle ? 7 : 9);
  const neckPts = candle ? [[0.78, 1.9], [0.9, 2.3], [1.0, 2.7]] : [[1.38, 2.3], [1.55, 2.8], [1.9, 3.6], [2.45, 4.3]];
  const neck = lathe(neckPts, M.plastic('#f5f5f3', 0.35, 0.4));
  const gp = []; if (candle) { gp.push([0.98, 2.7]); for (let i = 0; i <= 24; i++) { const t = i / 24; gp.push([1.25 * Math.sin(Math.PI * (0.15 + 0.85 * t)) * (1 - 0.55 * t) + 0.001, 2.7 + t * 4.2]); } }
  else { const R = 3.05, cy = 6.4; for (let i = 0; i <= 40; i++) { const a = -Math.PI / 2 + Math.asin((4.3 - cy) / R) + 0 + (i / 40) * (Math.PI / 2 - Math.asin((4.3 - cy) / R)) * 1; const aa = Math.asin((4.3 - cy) / R) + (i / 40) * (Math.PI / 2 - Math.asin((4.3 - cy) / R)); gp.push([Math.max(0.001, R * Math.cos(aa)), cy + R * Math.sin(aa)]); } }
  const globeMat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.55, emissive: glow, emissiveIntensity: 0.55, sheen: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.2 });
  const globe = lathe(gp, globeMat);
  const g = grp(base, neck, globe); g.rotation.z = j.tilt ?? -0.18; return g;
}

/* ---------- LED panel, floodlight, strip */
function ledPanel(j) {
  const glow = KELVIN[j.k] || KELVIN[4000];
  const frame = rbox(30, 30, 1.1, 0.35, M.metal('#b8bcc4', 0.3));
  const dt = tex((x, w, h) => { const gr = x.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, w * 0.75); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#e3e6ee'); x.fillStyle = gr; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(160,170,190,.18)'; x.lineWidth = 1; for (let i = 0; i < w; i += 8) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); } x.fillStyle = 'rgba(255,240,200,.35)'; x.fillRect(0, 0, w, 6); x.fillRect(0, h - 6, w, 6); }, 512, 512);
  const diff = rbox(28.4, 28.4, 0.2, 0.08, new THREE.MeshStandardMaterial({ map: dt, emissive: glow, emissiveIntensity: 0.32, roughness: 0.85 })); at(diff, 0, 0, 0.5);
  const back = rbox(24, 24, 1.6, 0.6, M.metal('#b9bdc4', 0.4)); at(back, 0, 0, -1.1);
  const drv = rbox(8, 3, 2.2, 0.4, M.plastic('#f2f2f0')); at(drv, 8, -16, -3);
  const g = grp(frame, diff, back); g.rotation.set(-0.28, -0.42, 0); return g;
}
function flood(j) {
  const glow = KELVIN[j.k] || KELVIN[6500], body = M.plastic('#2c2e33', 0.45, 0.3), w = j.big ? 22 : 17, h = j.big ? 17 : 13.5;
  const g = new THREE.Group();
  g.add(at(rbox(w, h, 3.2, 0.7, body), 0, 0, 0));
  for (let i = 0; i < 13; i++) g.add(at(rbox(0.35, h - 2, 1.6, 0.1, body), -w / 2 + 1.6 + i * (w - 3.2) / 12, 0, -2.2));
  const chips = tex((x, W, H) => { x.fillStyle = '#d9dade'; x.fillRect(0, 0, W, H); const n = 9, m2 = 7; for (let i = 0; i < n; i++) for (let k = 0; k < m2; k++) { const cx = (i + 0.5) * W / n, cy = (k + 0.5) * H / m2; const gr = x.createRadialGradient(cx, cy, 2, cx, cy, 26); gr.addColorStop(0, '#fffbe8'); gr.addColorStop(0.5, '#ffd86a'); gr.addColorStop(1, 'rgba(255,216,106,0)'); x.fillStyle = gr; x.fillRect(cx - 30, cy - 30, 60, 60); x.fillStyle = '#f3e08a'; x.fillRect(cx - 9, cy - 9, 18, 18); } }, 512, 400);
  g.add(at(rbox(w - 2, h - 2, 0.3, 0.3, M.tex(chips, { emissive: glow, emissiveIntensity: 0.25, roughness: 0.35 })), 0, 0, 1.55));
  const lens = rbox(w - 1.6, h - 1.6, 0.15, 0.3, M.glass('#ffffff', 0.18)); at(lens, 0, 0, 1.75); g.add(lens);
  const br = M.metal('#3a3c42', 0.45);
  g.add(at(rbox(w + 2.4, 1.2, 1.4, 0.3, br), 0, -h / 2 - 3.2, -0.8)); g.add(at(rbox(1.2, 4.2, 1.4, 0.3, br), -w / 2 - 1, -h / 2 - 1.2, -0.8)); g.add(at(rbox(1.2, 4.2, 1.4, 0.3, br), w / 2 + 1, -h / 2 - 1.2, -0.8));
  g.add(tube([[w / 2 - 3, -h / 2, -1], [w / 2 - 2, -h / 2 - 2.5, 0], [w / 2 + 3, -h / 2 - 4.5, 4]], 0.35, M.rubber()));
  g.rotation.set(-0.25, -0.35, 0); return g;
}
function ledStrip(j) {
  const glow = KELVIN[j.k] || KELVIN[3000], g = new THREE.Group(), band = M.matte('#d8b97a', 0.6), led = new THREE.MeshStandardMaterial({ color: '#ffd45c', emissive: '#ffb020', emissiveIntensity: 0.9, roughness: 0.35 }), sil = M.glass('#ffffff', 0.12);
  let a = 0.8, r = 3.2; const step = 0.95;
  for (let i = 0; i < 230; i++) { const rr = 3.2 + a * 0.3; const x = Math.cos(a) * rr, z = Math.sin(a) * rr; const seg = rbox(step + 0.08, 0.14, 1.5, 0.04, band); seg.position.set(x, 0.07, z); seg.rotation.y = -a; g.add(seg);
    
    if (i % 2 === 0) { const l = rbox(0.55, 0.22, 0.55, 0.05, led); l.position.set(x, 0.22, z); l.rotation.y = -a; g.add(l); } a += step / rr; }
  const tail = new THREE.Group(); for (let i = 0; i < 10; i++) { const s2 = rbox(1.0, 0.14, 1.0, 0.04, band); at(s2, 0, 0.07, i * 1.0); tail.add(s2); if (i % 2 === 0) tail.add(at(rbox(0.5, 0.18, 0.5, 0.05, led), 0, 0.2, i * 1.0)); }
  tail.position.set(Math.cos(a) * (3.2 + a * 0.35), 0, Math.sin(a) * (3.2 + a * 0.35)); tail.rotation.y = -a + Math.PI / 2 - 0.3; g.add(tail);
  return g;
}
export const LIB = { THREE, M, rbox, cyl, at, grp, plane, tex, lathe, tube, align, font, stripeTex };

/* ---------- wiring accessories */
function cup(r, h, m, wall = 0.25) { return lathe([[0.001, 0], [r, 0], [r, h], [r - wall, h], [r - wall, wall], [0.001, wall]], m); }
function socketInsert(m, dark, ip) {
  const g = new THREE.Group(); const rim = lathe([[1.9, 0], [2.25, 0], [2.3, 0.35], [2.1, 0.5], [1.95, 0.5]], m); rim.rotation.x = Math.PI / 2; g.add(rim);
  const floor = cyl(2.0, 2.0, 0.1, M.plastic(m.color.clone().multiplyScalar(0.96).getStyle(), 0.5, 0), 64); floor.rotation.x = Math.PI / 2; floor.position.z = -0.9; g.add(floor);
  const wallm = cyl(2.0, 2.0, 1.0, M.plastic(m.color.clone().multiplyScalar(0.92).getStyle(), 0.5, 0), 64); wallm.material.side = THREE.BackSide; wallm.rotation.x = Math.PI / 2; wallm.position.z = -0.4; g.add(wallm);
  for (const x of [-0.95, 0.95]) { const h = cyl(0.27, 0.27, 0.06, dark, 24); h.rotation.x = Math.PI / 2; h.position.set(x, 0, -0.83); g.add(h); }
  for (const y of [1.75, -1.75]) { const c = rbox(0.9, 0.18, 0.7, 0.05, M.metal('#c9ccd2', 0.3)); c.position.set(0, y, -0.45); g.add(c); }
  return g;
}
function holedPlate(W, H, r, holes, depth, m) {
  const sh = new THREE.Shape(), x = -W / 2, y = -H / 2; sh.moveTo(x + r, y); sh.lineTo(x + W - r, y); sh.quadraticCurveTo(x + W, y, x + W, y + r); sh.lineTo(x + W, y + H - r); sh.quadraticCurveTo(x + W, y + H, x + W - r, y + H); sh.lineTo(x + r, y + H); sh.quadraticCurveTo(x, y + H, x, y + H - r); sh.lineTo(x, y + r); sh.quadraticCurveTo(x, y, x + r, y);
  for (const [hx, hy, hr] of holes) { const p = new THREE.Path(); p.absarc(hx, hy, hr, 0, Math.PI * 2, true); sh.holes.push(p); }
  const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: 0.25, bevelSize: 0.25, bevelSegments: 4, curveSegments: 64 }); return new THREE.Mesh(geo, m);
}
function socket(j) {
  const m = M.plastic(j.color, 0.34, 0.45), dark = M.matte('#1a1a1d', 0.9), n = j.gang || 1, S = 8.4, W = S + (n - 1) * 7.1;
  const g = new THREE.Group(); const hp = holedPlate(W - 0.5, S - 0.5, j.square ? 0.35 : 0.9, Array.from({ length: n }, (_, i) => [(i - (n - 1) / 2) * 7.1, 0, 2.25]), 0.55, m); hp.position.z = 0.2; g.add(hp);
  g.add(at(rbox(W - 0.6, S - 0.6, 0.3, 0.3, m), 0, 0, -0.75));
  if (j.frame) g.add(at(rbox(W + 0.5, S + 0.5, 0.55, j.square ? 0.4 : 1.0, M.plastic(j.frame, 0.3, 0.6)), 0, 0, 0.27));
  for (let i = 0; i < n; i++) { const ins = socketInsert(m, dark); ins.position.set((i - (n - 1) / 2) * 7.1, 0, 1.02); g.add(ins); }
  if (j.ip) { const lid = rbox(S - 0.8, S - 0.8, 1.6, 0.9, M.plastic(j.color, 0.25, 0.7)); lid.geometry.translate(0, -(S - 0.8) / 2, 0.8); lid.position.set(0, S / 2 - 0.2, 1.1); lid.rotation.x = -1.05; g.add(lid); g.add(at(rbox(S - 0.4, S - 0.4, 0.6, 0.6, M.rubber('#8f949c')), 0, 0, 0.45)); }
  g.rotation.y = -0.12; return g;
}
function switchP(j) {
  const m = M.plastic(j.color, j.color === '#16171a' ? 0.3 : 0.34, 0.55), n = j.keys || 1, S = 8.4;
  const g = new THREE.Group(); g.add(at(rbox(S, S, 1.0, j.square ? 0.35 : 0.9, m), 0, 0, 0.5)); g.add(at(rbox(S - 1.1, S - 1.1, 0.2, 0.2, M.matte(j.color === '#16171a' ? '#0d0d0f' : '#d9d9dc')), 0, 0, 1.0));
  const kw = (S - 1.4 - (n - 1) * 0.15) / n;
  for (let i = 0; i < n; i++) { const k = rbox(kw, S - 1.4, 0.7, j.square ? 0.2 : 0.4, m); k.position.set(-((S - 1.4) / 2) + kw / 2 + i * (kw + 0.15), 0, 1.15); k.rotation.x = 0.06; g.add(k); }
  g.rotation.y = -0.12; return g;
}
function strip(j) {
  const m = M.plastic('#f4f4f2', 0.32, 0.5), dark = M.matte('#1a1a1d', 0.9), g = new THREE.Group();
  g.add(at(rbox(31, 3.8, 6.0, 1.4, m), 0, 1.9, 0));
  for (let i = 0; i < 4; i++) { const ins = socketInsert(m, dark); ins.scale.setScalar(1.02); ins.rotation.x = -Math.PI / 2; ins.rotation.z = Math.PI / 2; ins.position.set(-10 + i * 6.3, 3.82, 0); g.add(ins); }
  g.add(at(rbox(2.4, 0.5, 3.2, 0.3, M.plastic('#d4322c', 0.3, 0.6)), 13.4, 4.0, 0, 0, 0, 0.12));
  g.add(at(rbox(2.0, 0.1, 2.8, 0.3, M.glow('#ff4a3a', 0.4)), 13.3, 4.28, 0, 0, 0, 0.12));
  const cord = M.plastic('#f2f2f0', 0.4, 0.4);
  g.add(tube([[15.4, 1.6, 0], [18, 1.0, 1], [20, 0.6, 6], [16, 0.6, 12], [8, 0.6, 13], [3, 0.6, 10.5]], 0.38, cord));
  const plug = grp(at(rbox(3.6, 2.6, 4.6, 0.9, cord), 0, 1.3, 0)); plug.add(...[-0.95, 0.95].map((x) => at(cyl(0.22, 0.22, 2.0, M.metal(), 16), x, 1.3, -3.2, Math.PI / 2)));
  plug.position.set(1.0, 0, 9.6); plug.rotation.y = 2.1; g.add(plug);
  return g;
}
function moduleRow(n, y, g, zf) { for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 1.8; g.add(at(rbox(1.75, 4.6, 1.2, 0.12, M.plastic('#f4f4f2', 0.5, 0.1)), x, y, zf)); g.add(at(rbox(0.55, 1.3, 0.9, 0.15, M.plastic(i % 4 === 0 ? '#2a2b30' : '#3d4048', 0.4, 0.3)), x, y + 0.6, zf + 0.7)); } }
function panel(j) {
  const g = new THREE.Group();
  if (j.metal) {
    const m = M.plastic('#e2e3e6', 0.38, 0.5); g.add(at(rbox(24, 30, 12, 0.6, m), 0, 15, 0));
    g.add(at(rbox(23.2, 29.2, 0.5, 0.5, M.plastic('#ececee', 0.35, 0.55)), 0, 15, 6.1));
    const win = rbox(18, 6, 0.3, 0.4, M.glass('#9aa3b5', 0.45)); at(win, 0, 18, 6.35); g.add(win); moduleRow(9, 18, g, 4.9);
    g.add(at(rbox(1.2, 3.2, 0.6, 0.4, M.metal('#9fa3ab', 0.3)), 9.5, 12, 6.5)); g.add(at(cyl(0.3, 0.3, 0.3, M.matte('#222'), 16), 9.5, 12.6, 6.85, Math.PI / 2));
    return g;
  }
  const m = M.plastic('#f6f6f4', 0.3, 0.6); g.add(at(rbox(32, 38, 3.2, 1.6, m), 0, 19, 1.6));
  g.add(at(rbox(29, 30, 0.2, 1.0, M.matte('#e6e6ea')), 0, 19, 1.0)); moduleRow(12, 24, g, 1.6); moduleRow(12, 13.5, g, 1.6);
  const door = rbox(30.5, 34, 0.6, 1.4, M.glass('#5d6170', 0.55)); door.position.set(0, 19, 3.6); g.add(door);
  g.add(at(rbox(30.5, 2.4, 0.7, 1.0, m), 0, 34.8, 3.6)); g.add(at(rbox(30.5, 2.4, 0.7, 1.0, m), 0, 3.2, 3.6));
  g.add(at(rbox(1.0, 6, 0.6, 0.45, M.plastic('#d8d8dc', 0.4, 0.4)), 13.8, 19, 4.1));
  g.rotation.y = -0.2; return g;
}
function channel(j) {
  const m = M.plastic('#f5f5f3', 0.3, 0.5), g = new THREE.Group(), L = 44;
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Group(); const u = new THREE.Shape([[-1.3, 0], [1.3, 0], [1.3, 1.6], [1.12, 1.6], [1.12, 0.18], [-1.12, 0.18], [-1.12, 1.6], [-1.3, 1.6]].map(([a, b]) => new THREE.Vector2(a, b)));
    const ug = new THREE.ExtrudeGeometry(u, { depth: L, bevelEnabled: false }); ug.translate(0, 0, -L / 2); const um = new THREE.Mesh(ug, m); um.rotation.y = Math.PI / 2; s.add(um);
    const lid = rbox(L - 6 * i, 0.4, 2.8, 0.15, M.plastic('#fbfbf9', 0.28, 0.6)); lid.position.set(-3 * i, 1.75 + (i === 0 ? 0.6 : 0), i === 0 ? 0.6 : 0); lid.rotation.x = i === 0 ? -0.25 : 0; s.add(lid);
    s.position.set(i * 1.2, i * 2.15, -i * 3.4); g.add(s);
  }
  g.rotation.y = -0.45; return g;
}
const ribTex = (() => { let t; return () => t || (t = tex((x, w, h) => { const gr = x.createLinearGradient(0, 0, w, 0); for (let i = 0; i <= 8; i++) gr.addColorStop(i / 8, i % 2 ? '#000' : '#fff'); x.fillStyle = gr; x.fillRect(0, 0, w, h); }, 64, 8)); })();
function pipe(j) {
  seed = 5; const g = new THREE.Group(), d = j.dia, R = 8.5, rows = 3, cols = 4;
  const t0 = ribTex(); t0.wrapS = t0.wrapT = THREE.RepeatWrapping; t0.repeat.set(90, 1); t0.colorSpace = THREE.NoColorSpace;
  const mat = new THREE.MeshPhysicalMaterial({ color: j.color, roughness: 0.42, clearcoat: 0.3, bumpMap: t0, bumpScale: 3.5 });
  for (let i = 0; i < rows; i++) for (let k = 0; k < cols; k++) { const t = new THREE.Mesh(new THREE.TorusGeometry(R + k * d * 0.98, d / 2, 28, 240), mat); at(t, 0, d / 2 + i * d * 0.95, 0, Math.PI / 2 + (rnd() - .5) * .03); g.add(t); }
  const tie = M.plastic('#202125', 0.5, 0.1), mid = R + (cols - 1) * d * 0.49;
  for (const th of [0.6, 2.7, 4.8]) { const tt = new THREE.Mesh(new THREE.TorusGeometry(1, 0.13, 12, 64), tie); tt.scale.set(cols * d * 0.6, rows * d * 0.62, 1); tt.position.set(Math.cos(th) * mid, rows * d * 0.47, Math.sin(th) * mid); tt.rotation.y = -th; g.add(tt); }
  return g;
}
function jbox(j) {
  const m = M.plastic(j.color || '#2f6fd6', 0.4, 0.3), g = new THREE.Group();
  const one = () => { const b = new THREE.Group(); b.add(cup(3.4, 4.6, m, 0.22)); b.add(at(cyl(3.75, 3.75, 0.3, m, 64), 0, 4.45, 0)); const ring = cyl(3.2, 3.2, 0.32, new THREE.MeshStandardMaterial({ color: '#000', transparent: true, opacity: 0 }), 64); b.add(at(ring, 0, 4.47, 0));
    for (const a of [0, Math.PI]) { b.add(at(cyl(0.45, 0.45, 0.6, M.metal('#cfd2d8', 0.3), 20), Math.cos(a) * 2.9, 4.2, Math.sin(a) * 2.9)); }
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; const k = cyl(0.8, 0.8, 0.12, M.plastic(j.color || '#2f6fd6', 0.55, 0.05), 24); k.position.set(Math.cos(a) * 3.38, 2.2, Math.sin(a) * 3.38); k.rotation.set(0, -a, Math.PI / 2); b.add(k); } return b; };
  const a = one(); a.position.set(-3.8, 0, 1.5); const b = one(); b.position.set(3.6, 0, -1.2); b.rotation.y = 0.7; const c = one(); c.position.set(0.2, 4.75, 0.2); c.rotation.y = 0.3;
  g.add(a, b, c); return g;
}
function clamp(j) {
  const body = M.glass('#dfe3ea', 0.72), lever = M.plastic('#f07b16', 0.35, 0.5), g = new THREE.Group();
  const one = (n) => { const c = new THREE.Group(); const W = n * 0.62; c.add(at(rbox(W, 1.6, 1.85, 0.2, body), 0, 0.8, 0)); c.add(at(rbox(W - 0.1, 1.1, 1.4, 0.18, M.matte('#c5c9cf', 0.4)), 0, 0.75, -0.1));
    for (let i = 0; i < n; i++) { const x = -W / 2 + 0.31 + i * 0.62; c.add(at(rbox(0.5, 0.35, 2.0, 0.12, lever), x, 1.72, 0.05, -0.12)); c.add(at(cyl(0.18, 0.18, 0.3, M.matte('#2b2c31'), 16), x, 0.65, 0.95, Math.PI / 2)); } return c; };
  const a = one(5); a.position.set(0, 0, 0); a.rotation.y = 0.15; const b = one(3); b.position.set(-3.1, 0, 1.9); b.rotation.y = -0.4; const c = one(2); c.position.set(2.6, 0, 2.4); c.rotation.y = 0.6;
  g.add(a, b, c); return g;
}
function tape(j) {
  const g = new THREE.Group(), cols = ['#1f56c3', '#d42d2d', '#1b1c20', 'pe', '#f4f4f2'];
  const roll = (c) => { const m = c === 'pe' ? new THREE.MeshPhysicalMaterial({ map: stripeTex('#2fa44f', '#f1d21c', 10), roughness: 0.3, clearcoat: 0.6 }) : M.plastic(c, 0.28, 0.7);
    const r = lathe([[2.55, 0], [3.6, 0], [3.62, 1.9], [2.55, 1.9]], m); const core = lathe([[2.2, 0], [2.55, 0], [2.55, 1.9], [2.2, 1.9], [2.2, 0]], M.matte('#d9d2c2', 0.8)); const inner = cyl(2.2, 2.2, 1.9, M.matte('#cfc7b4', 0.8), 48); inner.material.side = THREE.BackSide; inner.position.y = 0.95; return grp(r, core, inner); };
  const pos = [[-4.2, 0, 1.5, 0], [3.4, 0, 2.6, 0], [-0.6, 0, -3.4, 0], [0, 1.9, 0.2, 0], [5.6, 0, -3.2, 0]];
  cols.forEach((c, i) => { const r = roll(c); const p = pos[i]; r.position.set(p[0], p[1], p[2]); if (i === 3) { r.rotation.set(-1.25, 0, 0.1); r.position.set(-0.6, 3.6, 3.2); } g.add(r); });
  return g;
}

/* ---------- power tools */
function tool(j) {
  const col = M.plastic(j.color, 0.36, 0.45), blk = M.rubber('#202125'), g = new THREE.Group(), met = M.metal('#c4c7cd', 0.28), dark = M.plastic('#2b2c31', 0.45, 0.3);
  if (j.kind === 'grinder') {
    g.add(at(cyl(2.6, 2.4, 17, col, 48), 0, 4, 0, 0, 0, Math.PI / 2)); g.add(at(cyl(2.4, 2.1, 6, blk, 48), -11, 4, 0, 0, 0, Math.PI / 2));
    for (let i = 0; i < 6; i++) g.add(at(rbox(0.4, 1.4, 0.3, 0.1, dark), -2 + i * 0.8, 6.55, 0));
    g.add(at(rbox(5.5, 4.4, 5.2, 1.0, M.metal('#5c6068', 0.45)), 10.5, 4.4, 0)); const disc = cyl(6.2, 6.2, 0.35, M.metal('#9a9da3', 0.55), 64); at(disc, 11.5, 0.6, 0); g.add(disc);
    const guard = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 6.8, 1.6, 64, 1, true, Math.PI * 0.95, Math.PI * 1.1), M.metal('#aeb1b7', 0.35)); guard.material.side = THREE.DoubleSide; at(guard, 11.5, 1.4, 0); g.add(guard);
    g.add(at(cyl(0.9, 0.9, 7, blk, 24), 10.5, 4.5, 6, Math.PI / 2)); g.add(at(cyl(1.2, 1.2, 3.5, blk, 24), -2, 1.6, 0)); 
    g.rotation.y = 0.35; return g;
  }
  const L = j.kind === 'perf' ? 22 : j.kind === 'cordless' ? 14 : 17, H = j.kind === 'cordless' ? 5.6 : 6.4;
  g.add(at(rbox(L, H, 5.6, 2.2, col), 0, 17, 0));
  g.add(at(rbox(4.2, H + 0.3, 5.9, 2.0, blk), -L / 2 + 2, 17, 0));
  for (let i = 0; i < 5; i++) g.add(at(rbox(0.35, 1.6, 0.25, 0.1, dark), -L / 2 + 4.6 + i * 0.75, 17, 2.88));
  const nose = cyl(2.3, 2.6, 3.2, j.kind === 'perf' ? M.metal('#6c7078', 0.45) : dark, 48); at(nose, L / 2 + 1.4, 17, 0, 0, 0, Math.PI / 2); g.add(nose);
  if (j.kind === 'perf') { g.add(at(cyl(1.6, 2.0, 4, blk, 40), L / 2 + 5, 17, 0, 0, 0, Math.PI / 2)); g.add(at(cyl(0.5, 0.5, 9, met, 20), L / 2 + 11, 17, 0, 0, 0, Math.PI / 2));
    for (let i = 0; i < 10; i++) { const fl = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.1, 6, 20), met); at(fl, L / 2 + 11.5 + i * 0.6, 17, 0, 0, Math.PI / 2 + 0.4); g.add(fl); }
    g.add(at(cyl(0.9, 0.9, 9, blk, 24), L / 2 - 0.5, 12.5, 2.4, 0.35, 0, 0.1)); g.add(at(rbox(3.4, 6.5, 3.6, 1.2, col), -L / 2 + 3.2, 21.2, 0)); }
  else { const ch = cyl(1.6, 1.9, 4, M.metal('#3a3c42', 0.38), 40); at(ch, L / 2 + 4.4, 17, 0, 0, 0, Math.PI / 2); g.add(ch); for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; g.add(at(rbox(3.4, 0.25, 0.25, 0.08, blk), L / 2 + 4.4, 17 + Math.cos(a) * 1.85, Math.sin(a) * 1.85, a)); }
    g.add(at(cyl(0.35, 0.35, 3.5, met, 16), L / 2 + 7.8, 17, 0, 0, 0, Math.PI / 2)); }
  const grip = rbox(4.2, 12, 4.6, 1.6, blk); at(grip, -L / 2 + 6.2, 9.8, 0, 0, 0, 0.18); g.add(grip);
  const grip2 = rbox(3.2, 9, 4.8, 1.4, col); at(grip2, -L / 2 + 7.8, 10.2, 0, 0, 0, 0.18); g.add(grip2);
  g.add(at(rbox(1.6, 3, 2.2, 0.6, dark), -L / 2 + 9.0, 12.6, 0, 0, 0, 0.18));
  if (j.kind === 'cordless') { g.add(at(rbox(10, 4.4, 7.4, 1.4, blk), -L / 2 + 6.8, 2.2, 0)); g.add(at(rbox(9.4, 1.6, 7.6, 0.6, col), -L / 2 + 6.8, 4.6, 0)); g.add(at(rbox(1.6, 0.4, 3, 0.15, M.glow('#4ade80', 0.5)), -L / 2 + 10.8, 3.4, 3.72, Math.PI / 2)); }
  else { g.add(at(rbox(6.4, 3.2, 6, 1.4, col), -L / 2 + 5.0, 3.6, 0)); g.add(tube([[-L / 2 + 2, 3.2, 0], [-L / 2 - 1.5, 1.2, 0], [-L / 2 - 4, 0.5, 3], [-L / 2 - 1, 0.5, 7]], 0.45, blk)); }
  g.rotation.y = -0.4; return g;
}

/* ---------- meters */
const lcdTex = (txt, unit) => tex((x, w, h) => { const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#c9d3c4'); gr.addColorStop(1, '#aebaa8'); x.fillStyle = gr; x.fillRect(0, 0, w, h); x.fillStyle = '#1e2421'; font(x, 150, 700); x.textAlign = 'right'; x.fillText(txt, w - 120, 190); font(x, 54, 700); x.fillText(unit, w - 28, 190); font(x, 34, 700); x.textAlign = 'left'; x.fillText('AUTO', 28, 50); }, 512, 256);
const dialTex = () => tex((x, w, h) => { x.fillStyle = '#2b2d33'; x.fillRect(0, 0, w, h); x.translate(w / 2, h / 2); font(x, 26, 700); x.fillStyle = '#e8e9ec'; x.textAlign = 'center'; const L = ['OFF', 'V~', 'V=', 'mV', 'Ω', '→', 'A', 'mA', 'Hz']; L.forEach((s, i) => { const a = -Math.PI * 0.85 + i * Math.PI * 1.7 / (L.length - 1); x.save(); x.rotate(a); x.fillText(s, 0, -h * 0.4); x.restore(); }); }, 512, 512);
function meter(j) {
  const g = new THREE.Group(), hol = M.rubber(j.color), face = M.plastic('#33353c', 0.5, 0.2);
  if (j.kind === 'tester') {
    const a = new THREE.Group(); a.add(at(rbox(4, 17, 3, 1.4, M.plastic(j.color, 0.4, 0.4)), 0, 8.5, 0)); a.add(at(rbox(3, 6, 2.4, 1.0, M.rubber('#2a2b30')), 0, 2, 0)); a.add(at(cyl(0.35, 0.2, 2.5, M.metal(), 16), 0, -1.1, 0));
    for (let i = 0; i < 6; i++) a.add(at(rbox(1.6, 0.6, 0.2, 0.1, M.glow(i < 4 ? '#ffb020' : '#ff3b30', i < 4 ? 0.6 : 1.1)), 0, 9 + i * 1.1, 1.55)); a.position.set(-3, 1.3, 0); a.rotation.z = -0.12;
    const b = new THREE.Group(); b.add(at(rbox(3, 12, 2.6, 1.2, M.plastic('#4b4e57', 0.45, 0.3)), 0, 6, 0)); b.add(at(cyl(0.35, 0.2, 2.5, M.metal(), 16), 0, -1.1, 0)); b.position.set(4, 1.3, 2); b.rotation.z = 0.2;
    g.add(a, b, tube([[-3, 18, 0], [-1, 21, 2], [2, 20, 3], [4.5, 14, 2]], 0.3, M.rubber('#2a2b30'))); return g;
  }
  if (j.kind === 'clamp') {
    g.add(at(rbox(6.8, 15, 3.4, 1.8, hol), 0, 7.5, 0)); g.add(at(rbox(5.6, 12.5, 0.4, 1.2, face), 0, 7.0, 1.6));
    const lcd = plane(4.4, 2.6, M.tex(lcdTex(j.read || '12.48', 'A'), { roughness: 0.2 })); at(lcd, 0, 10.3, 1.82); g.add(lcd);
    const dial = cyl(1.9, 1.9, 0.6, M.tex(dialTex(), { roughness: 0.5 }), 48); at(dial, 0, 5.6, 1.85, Math.PI / 2, Math.PI / 2); g.add(dial);
    g.add(at(rbox(0.5, 1.6, 0.5, 0.2, M.plastic('#e8e9ec')), 0, 6.4, 2.25));
    const jaw = new THREE.Mesh(new THREE.TorusGeometry(3.6, 1.0, 24, 64, Math.PI * 1.82), M.plastic(j.jaw || '#2b2c31', 0.38, 0.4)); at(jaw, 0, 19, 0, 0, 0, -Math.PI / 2 + Math.PI * 0.09); jaw.scale.set(1, 1, 1.2); g.add(jaw);
    g.add(at(rbox(1.6, 3, 2.6, 0.6, M.plastic(j.jaw || '#2b2c31')), -3.6, 14.6, 0, 0, 0, 0.4)); g.rotation.set(-0.2, -0.25, 0); return g;
  }
  const wide = j.kind === 'insul'; const W = wide ? 11 : 8.2, H = wide ? 17 : 15.5;
  g.add(at(rbox(W + 0.9, H + 0.9, 4.6, 1.5, hol), 0, H / 2, 0)); g.add(at(rbox(W - 0.6, H - 0.8, 0.5, 0.9, face), 0, H / 2, 2.15));
  const lcd = plane(W - 2.2, (W - 2.2) * 0.5, M.tex(lcdTex(j.read || '230.4', j.unit || 'V'), { roughness: 0.2 })); at(lcd, 0, H - 3.4, 2.42); g.add(lcd);
  g.add(at(rbox(W - 1.8, (W - 1.8) * 0.5 + 0.6, 0.3, 0.3, M.matte('#1e1f23')), 0, H - 3.4, 2.32));
  for (let i = 0; i < 4; i++) g.add(at(rbox(1.3, 0.7, 0.35, 0.2, M.plastic(i === 0 ? '#e6b316' : '#5a5d66', 0.4)), -W / 2 + 1.7 + i * ((W - 3.4) / 3), H - 6.6, 2.45));
  const dial = cyl(2.6, 2.6, 0.6, M.tex(dialTex(), { roughness: 0.5 }), 64); at(dial, 0, H * 0.4, 2.5, Math.PI / 2, Math.PI / 2); g.add(dial);
  const knob = rbox(1.0, 4.4, 0.9, 0.4, M.plastic('#2a2b30', 0.35, 0.4)); at(knob, 0, H * 0.4, 3.1, 0, 0, -0.55); g.add(knob); g.add(at(rbox(0.25, 1.2, 0.2, 0.1, M.plastic('#f3f3f1')), -0.6, H * 0.4 + 1.2, 3.56, 0, 0, -0.55));
  const jacks = [[-2.4, '#1b1c20'], [-0.8, '#1b1c20'], [0.8, '#d42d2d'], [2.4, '#d42d2d']]; for (const [x, c] of jacks.slice(wide ? 1 : 0)) { g.add(at(cyl(0.55, 0.55, 0.3, M.matte('#111'), 24), x, 1.7, 2.45, Math.PI / 2)); }
  g.add(tube([[0.8, 1.7, 2.6], [1.5, 1.4, 6], [5, 0.4, 9], [9, 0.4, 7], [11, 0.5, 3]], 0.22, M.rubber('#c22a2a')));
  g.add(tube([[-0.8, 1.7, 2.6], [-1.5, 1.4, 6], [-3, 0.4, 10], [3, 0.4, 12], [8, 0.5, 11.5]], 0.22, M.rubber('#1b1c20')));
  g.rotation.set(-0.22, -0.25, 0); return g;
}

/* ---------- solar & power */
const cellTex = (poly) => tex((x, w, h) => { const cols = 6, rows = 10, cw = w / cols, ch = h / rows; x.fillStyle = '#e8ebf2'; x.fillRect(0, 0, w, h);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const X = c * cw + 2, Y = r * ch + 2, W = cw - 4, H = ch - 4;
    if (poly) { x.fillStyle = '#1f4e9c'; x.fillRect(X, Y, W, H); for (let i = 0; i < 160; i++) { x.fillStyle = `rgba(${60 + Math.random() * 60},${110 + Math.random() * 70},${200 + Math.random() * 55},${0.25 + Math.random() * 0.4})`; x.fillRect(X + Math.random() * W, Y + Math.random() * H, 3 + Math.random() * 9, 3 + Math.random() * 9); } }
    else { x.fillStyle = '#121624'; x.beginPath(); x.roundRect(X, Y, W, H, 8); x.fill(); }
    x.fillStyle = poly ? 'rgba(220,225,235,.7)' : 'rgba(160,170,190,.55)'; for (let k = 1; k <= 3; k++) x.fillRect(X + (W * k) / 4 - 1, Y, 2, H); }
}, 768, 1280);
function solarPanel(j) {
  const g = new THREE.Group(), fr = M.alu();
  const p = new THREE.Group(); p.add(at(rbox(22.6, 38.6, 1.4, 0.25, fr), 0, 0, 0));
  const glass = new THREE.MeshPhysicalMaterial({ map: cellTex(j.poly), roughness: 0.3, clearcoat: 0.35, clearcoatRoughness: 0.2, metalness: 0 });
  p.add(at(plane(21.6, 37.6, glass), 0, 0, 0.72));
  p.rotation.x = -1.05; p.position.set(0, 17.5, 0); g.add(p);
  const leg = M.metal('#9aa0a8', 0.4); g.add(at(rbox(1, 16, 1, 0.2, leg), -9, 8, -8.5, -0.5)); g.add(at(rbox(1, 16, 1, 0.2, leg), 9, 8, -8.5, -0.5));
  g.rotation.y = -0.35; return g;
}
function inverter(j) {
  const g = new THREE.Group(), white = M.plastic('#f3f3f1', 0.32, 0.55), grey = M.metal('#8f949c', 0.45);
  g.add(at(rbox(30, 40, 15, 2.2, white), 0, 20, 0));
  for (let i = 0; i < 11; i++) g.add(at(rbox(0.5, 30, 2.4, 0.15, grey), -12.5 + i * 2.5, 20, -8.4));
  if (j.hybrid) { g.add(at(rbox(24, 26, 0.6, 1.8, M.plastic('#2c2f37', 0.3, 0.6)), 0, 23, 7.4)); const scr = plane(10, 6, M.glow('#7fb2ff', 0.45)); at(scr, 0, 28, 7.75); g.add(scr); for (let i = 0; i < 4; i++) g.add(at(cyl(0.5, 0.5, 0.3, M.plastic('#d9dbe0'), 20), -4.5 + i * 3, 20, 7.75, Math.PI / 2)); g.add(at(rbox(14, 0.5, 0.3, 0.2, M.glow('#45d07a', 0.8)), 0, 15.5, 7.76)); }
  else { g.add(at(rbox(26, 6, 0.6, 1.2, M.plastic('#e7e7e9', 0.3, 0.5)), 0, 31, 7.4)); for (let i = 0; i < 3; i++) g.add(at(cyl(0.45, 0.45, 0.3, M.glow(['#45d07a', '#45d07a', '#5aa0ff'][i], 0.9), 20), -3 + i * 3, 31, 7.75, Math.PI / 2)); }
  for (let i = 0; i < 6; i++) g.add(at(cyl(0.9, 0.9, 2, M.matte('#1f2024'), 24), -10 + i * 4, -0.2, 2));
  g.rotation.y = -0.3; return g;
}
function battery(j) {
  const g = new THREE.Group();
  if (j.stack) { const w = M.plastic('#f3f3f1', 0.3, 0.6); g.add(at(rbox(31, 3, 16, 0.6, M.plastic('#3a3d45', 0.4, 0.3)), 0, -1.5, 0)); for (let i = 0; i < 3; i++) { g.add(at(rbox(30, 11.7, 15, 0.9, w), 0, 5.85 + i * 12, 0)); g.add(at(rbox(10, 0.5, 0.2, 0.2, M.plastic('#c9ccd2')), 0, 9 + i * 12, 7.55)); g.add(at(rbox(28, 0.3, 14.2, 0.1, M.matte('#9aa0a8')), 0, 11.85 + i * 12, 0.5)); } g.add(at(rbox(30, 6, 15, 0.9, M.plastic('#ebebed', 0.32, 0.55)), 0, 39.2, 0)); g.add(at(rbox(6, 0.6, 0.3, 0.2, M.glow('#45d07a', 1)), 0, 39.5, 7.52)); g.rotation.y = -0.35; return g; }
  const body = M.plastic('#e9eaed', 0.33, 0.55), dark = M.plastic('#2a2c33', 0.35, 0.5);
  g.add(at(rbox(44, 13, 40, 1.4, body), 0, 6.5, 0)); g.add(at(rbox(44.2, 13.2, 1.2, 1.0, dark), 0, 6.5, 20.2));
  for (const x of [-19.8, 19.8]) g.add(at(rbox(2.4, 9, 2.6, 0.8, M.metal('#b5b9c0', 0.35)), x, 6.5, 21.3));
  for (let i = 0; i < 4; i++) g.add(at(cyl(0.45, 0.45, 0.3, M.glow(i < 3 ? '#45d07a' : '#9aa0a8', i < 3 ? 1 : 0.05), 20), -6 + i * 2, 9.5, 20.9, Math.PI / 2));
  g.add(at(cyl(1.0, 1.0, 1.2, M.plastic('#d42d2d', 0.4), 24), 10, 4, 21.2, Math.PI / 2)); g.add(at(cyl(1.0, 1.0, 1.2, M.plastic('#1b1c20', 0.4), 24), 13.5, 4, 21.2, Math.PI / 2));
  for (let i = 0; i < 2; i++) g.add(at(rbox(44, 13, 40, 1.4, body), 0, 6.5 + 13.4 * (i + 1), 0)); g.add(at(rbox(44.2, 13.2, 1.2, 1.0, dark), 0, 19.9, 20.2)); g.add(at(rbox(44.2, 13.2, 1.2, 1.0, dark), 0, 33.3, 20.2));
  g.rotation.y = -0.35; return g;
}
function stabilizer(j) {
  const g = new THREE.Group(), b = M.plastic('#26282e', 0.38, 0.45);
  g.add(at(rbox(30, 22, 34, 1.6, b), 0, 11, 0)); g.add(at(rbox(28, 18, 0.6, 1.2, M.plastic('#33363d', 0.3, 0.6)), 0, 11, 17.1));
  const scr = plane(8, 3.4, M.tex(tex((x, w, h) => { x.fillStyle = '#0b1a12'; x.fillRect(0, 0, w, h); x.fillStyle = '#5cff9c'; x.shadowColor = '#5cff9c'; x.shadowBlur = 18; font(x, 170, 700); x.textAlign = 'center'; x.fillText('220', w / 2, 200); }, 512, 220), { emissive: '#ffffff', emissiveIntensity: 0.35 })); at(scr, -4, 15, 17.45); g.add(scr);
  for (let i = 0; i < 2; i++) { const s = socketInsert(M.plastic('#1f2126', 0.5, 0.2), M.matte('#0c0c0e')); s.scale.setScalar(1.1); s.position.set(-6 + i * 7, 6.5, 17.5); g.add(s); }
  g.add(at(rbox(3, 4.2, 1, 0.4, M.plastic('#d42d2d', 0.35, 0.5)), 9, 15, 17.6)); for (let i = 0; i < 12; i++) g.add(at(rbox(0.5, 14, 0.4, 0.2, M.matte('#111216')), -15.1, 11, -12 + i * 2.2, 0, 0, 0));
  g.rotation.y = -0.45; return g;
}
export const MODELS = { cable, breaker, bulb, ledPanel, flood, ledStrip, socket, switchP, strip, panel, channel, pipe, jbox, clamp, tape, tool, meter, solarPanel, inverter, battery, stabilizer };
