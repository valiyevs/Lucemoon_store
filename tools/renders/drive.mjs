import { chromium } from 'playwright-core'; import chr from '@sparticuz/chromium';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const [jobsFile, out] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const jobs = JSON.parse(fs.readFileSync(jobsFile, 'utf8')); const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const mime = { '.html': 'text/html', '.js': 'text/javascript' };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = p.startsWith('/three/') ? path.join('/tmp/chr/node_modules', p) : path.join('/tmp/r3d', p);
  fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream' }); r.end(b); }); }).listen(8797);
const args = (await chr.args).filter((a) => !/single-process|no-zygote/.test(a));
const b = await chromium.launch({ executablePath: await chr.executablePath(), args });
const pg = await b.newPage({ viewport: { width: 1100, height: 1100 } });
pg.on('pageerror', (e) => console.log('ERR', e.message)); pg.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text()));
await pg.goto('http://localhost:8797/'); await pg.waitForFunction(() => window.ready, null, { timeout: 60000 });
for (const j of jobs) { if (only && !only.test(j.key)) continue; const t = Date.now();
  try { const url = await pg.evaluate((j) => window.renderJob(j), j); fs.writeFileSync(path.join(out, j.key + '.png'), Buffer.from(url.split(',')[1], 'base64')); console.log('ok', j.key, Date.now() - t, 'ms'); }
  catch (e) { console.log('FAIL', j.key, e.message.split('\n')[0]); } }
await b.close(); srv.close();
