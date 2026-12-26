// Builds the self-contained browser demo into demo/dist (no server needed).
// Needs the dev dependency sql.js: `npm install` once, then `npm run build:demo`.
// `npm run build:server` builds the same site for the hosted API instead: no database in the browser, /api goes to
// api/proxy.js. Outside Vercel's production environment it is marked as the test address.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { LIVE } from '../supabase/functions/api/config.js';

const root = new URL('..', import.meta.url).pathname, out = join(root, 'demo/dist');
const SERVER = process.argv.includes('--server');
const sqlDist = SERVER ? '' : join(dirname(createRequire(import.meta.url).resolve('sql.js')));
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
if (!SERVER) {
cpSync(join(root, 'src/core'), join(out, 'core'), { recursive: true });
// each account's password comes from its LM_PASS_* variable; only the hashes go into the site
  const { hashesFromEnv } = await import('../src/core/seed-passwords.js'); const { hashPassword } = await import('../src/core/crypto.js');
  const { hashes, skipped } = await hashesFromEnv(process.env, hashPassword);
  writeFileSync(join(out, 'core/seed-hashes.js'), `export const SEED_HASHES = ${JSON.stringify(hashes)};\n`);
  console.log('passwords set for', Object.keys(hashes).length, 'accounts' + (skipped.length ? '; not set (account locked): ' + skipped.join(', ') : ''));
mkdirSync(join(out, 'db')); cpSync(join(root, 'src/db/sqljs.js'), join(out, 'db/sqljs.js'));
cpSync(join(root, 'demo/boot.js'), join(out, 'boot.js'));
for (const f of ['sql-wasm.js', 'sql-wasm.wasm', 'sql-asm.js']) cpSync(join(sqlDist, f), join(out, f));
}
for (const f of ['app.js', 'art.js', 'photos.js', 'scenes.js', 'style.css', 'finish.css', 'i18n.js', 'i18n-dict.js', 'bulk.js', 'xlsx.js', 'returns.js', 'reviews.js', 'pages.js', 'site-config.js', 'analytics.js']) cpSync(join(root, 'public', f), join(out, f));
cpSync(join(root, 'public/fonts'), join(out, 'fonts'), { recursive: true });
cpSync(join(root, 'public/img'), join(out, 'img'), { recursive: true });
cpSync(join(root, 'public/3d'), join(out, '3d'), { recursive: true });
cpSync(join(root, 'public/brand'), join(out, 'brand'), { recursive: true });
let html = readFileSync(join(root, 'public/index.html'), 'utf8');
if (!SERVER) html = html.replace('</title>', '</title>\n<meta name="claude:search" content="Lucemoon: interactive demo of an online marketplace for electrical goods where many sellers each run their own store cabinet and buyers shop by technical specs. Browse cables, breakers, sockets, lighting, tools and solar parts, filter by amperage or cross-section, check out with a mock card payment, then switch to the seller or admin role to accept orders, moderate products and pay out balances. Navy and amber design with a crescent-in-bulb logo, a photo hero of a lit living room, white product cards with amber add-to-cart buttons, a 360° product viewer, dark navy seller and admin sidebars and mobile bottom navigation, in Azerbaijani with a working Russian and English switch, similar to a modern multi-vendor e-commerce app.">')
  .replace('<script type="module" src="app.js"></script>', '<script type="module" src="boot.js"></script>\n<script type="module" src="app.js"></script>');
const CARDS = !(SERVER && process.env.VERCEL_ENV === 'production') || !!LIVE.cards; // the live shop has no bank yet: cash on delivery only
if (!CARDS) writeFileSync(join(out, 'site-config.js'), readFileSync(join(out, 'site-config.js'), 'utf8').replace('export const SITE = {', 'export const SITE = {\n  cards: false,'));
if (SERVER) html = html.replace('Demo versiya: mağazalar və sifarişlər nümunədir.', '“Nümunə” yazılan mağazalara sifariş verilmir.');
if (SERVER && process.env.VERCEL_ENV !== 'production') writeFileSync(join(out, 'site-config.js'), readFileSync(join(out, 'site-config.js'), 'utf8').replace('export const SITE = {', 'export const SITE = {\n  test: true,').replace(/googleClientId: '[^']*'/, "googleClientId: ''")); // Google sign-in is allowed only from the live address
if (process.env.GOOGLE_CLIENT_ID && !(SERVER && process.env.VERCEL_ENV !== 'production')) { // Vercel variable wins over site-config.js
  const f = join(out, 'site-config.js');
  writeFileSync(f, readFileSync(f, 'utf8').replace(/googleClientId: '[^']*'/, `googleClientId: ${JSON.stringify(process.env.GOOGLE_CLIENT_ID.trim())}`));
}
writeFileSync(join(out, 'app.html'), html.replace('</title>', '</title>\n<meta name="robots" content="noindex">')); // shell for addresses with no ready page (cart, cabinets, search with filters)
if (SERVER) writeFileSync(join(out, 'open.html'), html); // the same shell for products and stores added later: search engines may list them
{ // ready pages for search engines and link previews, sitemap.xml, robots.txt
  const { prerender } = await import('./prerender.js');
  console.log('ready pages:', await prerender(out, html, process.env.SITE_URL || 'https://lucemoon.vercel.app', { samples: SERVER, cards: CARDS }));
}
await scenes();
console.log('Demo built in', out);

// Scene photos (tools/scenes.json): download each from Unsplash in two sizes, keep the first id that works.
// Offline builds skip this and the page uses its gradient fallback. SCENE_MOCK=1 uses product renders (layout checks).
async function scenes() {
  const list = Object.entries(JSON.parse(readFileSync(join(root, 'tools/scenes.json'), 'utf8'))).filter(([k]) => !k.startsWith('_'));
  const dir = join(out, 'scenes'); mkdirSync(dir, { recursive: true });
  const got = {};
  const get = async (id, w) => {
    const r = await fetch(`https://images.unsplash.com/photo-${id}?ixlib=rb-4.1.0&auto=format&fm=webp&fit=max&q=72&w=${w}`, { signal: AbortSignal.timeout(20000) });
    const type = r.headers.get('content-type') || '', buf = Buffer.from(await r.arrayBuffer());
    if (!r.ok || !type.startsWith('image/') || buf.length < 4000) throw new Error(`${r.status} ${type} ${buf.length}`);
    return buf;
  };
  await Promise.all(list.map(async ([key, s]) => {
    if (process.env.SCENE_MOCK) { const img = readFileSync(join(root, 'public/img/p', s.mock || 'gunes-paneli-deye-m10-550-550-w.webp')); writeFileSync(join(dir, key + '.webp'), img); writeFileSync(join(dir, key + '-s.webp'), img); got[key] = { alt: s.alt, pos: s.pos }; return; }
    for (const id of s.ids) {
      try { const [big, small] = await Promise.all([get(id, 1600), get(id, 720)]);
        writeFileSync(join(dir, key + '.webp'), big); writeFileSync(join(dir, key + '-s.webp'), small);
        got[key] = { alt: s.alt, pos: s.pos }; console.log('scene', key, id, big.length, small.length); return;
      } catch (e) { console.log('scene', key, id, 'failed:', e.message || e); }
    }
  }));
  writeFileSync(join(out, 'scenes.js'), `// Generated by demo/build.js from tools/scenes.json (photos: Unsplash).\nexport const SCENES = ${JSON.stringify(got)};\n`);
  console.log('scenes', Object.keys(got).length, 'of', list.length);
}
