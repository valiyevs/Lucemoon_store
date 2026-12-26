import { cpSync, readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const D = 'demo/dist', P = D + '/proto', A = P + '/app'; mkdirSync(A, { recursive: true });
for (const f of readdirSync(D)) if (/\.(js|css|wasm)$/.test(f) || ['3d', 'core', 'db', 'fonts', 'scenes', 'brand'].includes(f)) cpSync(`${D}/${f}`, `${A}/${f}`, { recursive: true });
cpSync('demo/proto', P, { recursive: true });
const pk = {}; for (const f of readdirSync(D + '/img/p')) pk[f.slice(0, -5)] = 'data:image/webp;base64,' + readFileSync(`${D}/img/p/${f}`).toString('base64');
writeFileSync(A + '/pictures.js', 'window.__PACK__=' + JSON.stringify(pk) + ';');
cpSync(A + '/index.html', A + '/i.html'); writeFileSync(P + '/cmp.html', readFileSync(P + '/index.html', 'utf8').replace("'app/index.html'", "'app/i.html'"));
