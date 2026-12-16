// Builds the self-contained browser demo into demo/dist (no server needed).
// Needs the dev dependency sql.js: `npm install` once, then `npm run build:demo`.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const root = new URL('..', import.meta.url).pathname, out = join(root, 'demo/dist');
const sqlDist = join(dirname(createRequire(import.meta.url).resolve('sql.js')));
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
cpSync(join(root, 'src/core'), join(out, 'core'), { recursive: true });
mkdirSync(join(out, 'db')); cpSync(join(root, 'src/db/sqljs.js'), join(out, 'db/sqljs.js'));
for (const f of ['app.js', 'art.js', 'photos.js', 'style.css']) cpSync(join(root, 'public', f), join(out, f));
cpSync(join(root, 'demo/boot.js'), join(out, 'boot.js'));
cpSync(join(root, 'public/fonts'), join(out, 'fonts'), { recursive: true });
cpSync(join(root, 'public/img'), join(out, 'img'), { recursive: true });
cpSync(join(root, 'public/3d'), join(out, '3d'), { recursive: true });
for (const f of ['sql-wasm.js', 'sql-wasm.wasm', 'sql-asm.js']) cpSync(join(sqlDist, f), join(out, f));
let html = readFileSync(join(root, 'public/index.html'), 'utf8');
html = html.replace('</title>', '</title>\n<meta name="claude:search" content="Lucemoon: interactive demo of an online marketplace for electrical goods where many sellers each run their own store cabinet and buyers shop by technical specs. Browse cables, breakers, sockets, lighting, tools and solar parts, filter by amperage or cross-section, check out with a mock card payment, then switch to the seller or admin role to accept orders, moderate products and pay out balances. Deep violet night hero with a crescent moon and floating product tiles, flat product illustrations on soft tinted cards, green buy buttons and orange sale tags, mobile bottom navigation, in Azerbaijani, similar to a modern multi-vendor e-commerce app.">')
  .replace('<script type="module" src="app.js"></script>', '<script type="module" src="boot.js"></script>\n<script type="module" src="app.js"></script>');
writeFileSync(join(out, 'index.html'), html);
console.log('Demo built in', out);
