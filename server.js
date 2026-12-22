// Zero-dependency HTTP server: serves the SPA from ./public and the JSON API under /api.
import http from 'node:http';
import { readFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { openDb } from './src/db/node-sqlite.js';
import { createApp, migrate } from './src/core/app.js';
import { seed, seedOrders } from './src/core/seed.js';
import { hashesFromEnv } from './src/core/seed-passwords.js';
import { hashPassword } from './src/core/crypto.js';
import { googleVerifier } from './src/core/google.js';
import { SITE } from './public/site-config.js';

const PORT = Number(process.env.PORT || 3000);
const DB_FILE = process.env.DB_FILE || './data/marketplace.db';
const PUBLIC = new URL('./public/', import.meta.url).pathname;
const SECURE_COOKIE = process.env.NODE_ENV === 'production';
// The built-in payment provider is a test: anyone can press "paid" on its page. A real shop must not start with it by accident.
if (SECURE_COOKIE && process.env.LM_ALLOW_TEST_PAYMENTS !== '1') {
  console.error('Only the test payment provider is installed. Connect a real one (src/core/payment.js), or set LM_ALLOW_TEST_PAYMENTS=1 for a closed test.');
  process.exit(1);
}

if (process.argv.includes('--reset') && existsSync(DB_FILE)) await rm(DB_FILE);
await import('node:fs').then((fs) => fs.mkdirSync(join(DB_FILE, '..'), { recursive: true }));
const fresh = !existsSync(DB_FILE);
const db = openDb(DB_FILE);
await migrate(db);
const app = createApp({ db, googleVerify: googleVerifier(), googleClientId: process.env.GOOGLE_CLIENT_ID || SITE.googleClientId });
if (fresh) { const { hashes, skipped } = await hashesFromEnv(process.env, hashPassword); if (skipped.length) console.log('No password set, account locked:', skipped.join(', ')); await seed(db, { hashes }); const n = await seedOrders(app); console.log('Seeded sample data, orders:', n.join(', ')); }

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png' };
const SEC = { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin',
  // accounts.google.com: Sign in with Google; googletagmanager, google-analytics, mc.yandex: visitor statistics (off until an ID is set)
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob: https://*.google-analytics.com https://mc.yandex.ru; style-src 'self' 'unsafe-inline' https://accounts.google.com; font-src 'self'; script-src 'self' https://accounts.google.com https://www.googletagmanager.com https://mc.yandex.ru; connect-src 'self' https://accounts.google.com https://*.google-analytics.com https://*.analytics.google.com https://mc.yandex.ru; frame-src https://accounts.google.com; base-uri 'self'; object-src 'none'; frame-ancestors 'none'" };
const cookie = (req) => Object.fromEntries((req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).filter((x) => x[0]));

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname.startsWith('/api/')) {
      // CSRF: state-changing requests must come from our own page (custom header + same-origin)
      if (req.method !== 'GET' && req.headers['x-requested-with'] !== 'fetch' && url.pathname !== '/api/payments/webhook/mock') {
        res.writeHead(403, SEC); return res.end('{"error":"csrf"}');
      }
      const parts = []; let size = 0; // joined as bytes: a letter like ə can be split between two chunks
      for await (const chunk of req) { size += chunk.length; if (size > 2e6) { res.writeHead(413, SEC); return res.end('{"error":"too_large"}'); } parts.push(chunk); }
      const raw = Buffer.concat(parts).toString('utf8');
      let body = {};
      if (raw && req.headers['content-type']?.includes('json')) { try { body = JSON.parse(raw); } catch { res.writeHead(400, SEC); return res.end('{"error":"bad_json"}'); } }
      const out = await app.handle({ method: req.method, path: url.pathname.slice(4), query: Object.fromEntries(url.searchParams), body, raw, headers: req.headers, token: cookie(req).sid || null });
      const headers = { ...SEC, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
      if (out.setToken !== undefined) headers['Set-Cookie'] = `sid=${out.setToken}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${out.setToken ? 1209600 : 0}${SECURE_COOKIE ? '; Secure' : ''}`;
      res.writeHead(out.status, headers);
      return res.end(JSON.stringify(out.body ?? {}));
    }
    let file = normalize(join(PUBLIC, url.pathname === '/' ? 'index.html' : url.pathname));
    if (!file.startsWith(PUBLIC) || !existsSync(file) || !extname(file)) file = join(PUBLIC, 'index.html'); // SPA fallback
    res.writeHead(200, { ...SEC, 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' });
    res.end(await readFile(file));
  } catch (e) { console.error(e); res.writeHead(500); res.end(); }
}).listen(PORT, () => console.log(`Lucemoon: http://localhost:${PORT}  (alıcı /#/login, satıcı /#/seller/login, admin /#/admin/login; parollar LM_PASS_* mühit dəyişənlərindən)`));
