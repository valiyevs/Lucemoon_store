// In-browser demo backend: the same core (src/core) runs against SQLite compiled to WebAssembly (sql.js).
// window.__DEMO_API__ is defined synchronously so app.js sees demo mode; calls wait until the database is ready.
import { createApp, migrate } from './core/app.js';
import { seed, seedOrders } from './core/seed.js';
import { SEED_HASHES } from './core/seed-hashes.js';
import { wrapSqlJs } from './db/sqljs.js';
import { googleVerifier } from './core/google.js';
import { SITE } from './site-config.js';
const G = { googleVerify: googleVerifier(), googleClientId: SITE.googleClientId };

// the key changes with the sample data version (v3: real descriptions) and when the passwords change, so a browser with older saved data starts fresh
const KEY = 'em_demo_db_v4_' + [...JSON.stringify(SEED_HASHES)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36), TOKEN = 'em_demo_token';
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } }, del: (k) => { try { localStorage.removeItem(k); } catch {} } };
const b64 = { enc(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); },
  dec(s) { const b = atob(s); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; } };

const loadScript = (src) => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('load ' + src)); document.head.append(s); });
const timeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
async function loadSql() {
  try { await loadScript('sql-wasm.js'); return await timeout(window.initSqlJs({ locateFile: (f) => f }), 10000); }
  catch { await loadScript('sql-asm.js'); return await window.initSqlJs(); } // pure-JS fallback where WebAssembly is not allowed
}

let SQL, raw, app, token = store.get(TOKEN), saveTimer;
const status = (t) => { const v = document.getElementById('view'); if (v && !app) v.innerHTML = `<p class="muted">${t}</p>`; };
async function fresh() {
  raw = new SQL.Database(); const db = wrapSqlJs(raw); await migrate(db);
  status('Nümunə mağazalar və məhsullar hazırlanır…');
  await seed(db, { hashes: SEED_HASHES }); // each sample account has its own password; only hashes ship with the site
  app = createApp({ db, demo: true, ...G }); await seedOrders(app); token = null; store.del(TOKEN); save();
}
function save() { clearTimeout(saveTimer); saveTimer = setTimeout(() => store.set(KEY, b64.enc(raw.export())), 300); }
const ready = (async () => {
  status('Demo yüklənir…');
  SQL = await loadSql();
  const saved = store.get(KEY);
  if (saved) { try { raw = new SQL.Database(b64.dec(saved)); const db = wrapSqlJs(raw); await migrate(db); app = createApp({ db, demo: true, ...G }); return; } catch { /* corrupted: start over */ } }
  await fresh();
})();

window.__DEMO_API__ = async (method, fullPath, body) => {
  await ready;
  const [path, qs = ''] = fullPath.split('?');
  const out = await app.handle({ method, path, query: Object.fromEntries(new URLSearchParams(qs)), body: body ? JSON.parse(JSON.stringify(body)) : {}, raw: body ? JSON.stringify(body) : '', headers: {}, token });
  if (out.setToken !== undefined) { token = out.setToken || null; token ? store.set(TOKEN, token) : store.del(TOKEN); }
  if (method !== 'GET' || out.setToken !== undefined) save(); else if (path.startsWith('/seller') || path.startsWith('/admin')) save(); // GETs may sweep completed orders
  return { status: out.status, body: JSON.parse(JSON.stringify(out.body ?? {})) };
};
window.__DEMO_RESET__ = async () => { await ready; app = null; await fresh(); };
