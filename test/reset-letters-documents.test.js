// Forgotten password, letters about orders, and the stores' papers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, buyer } from './helpers.js';
import { documentStorage } from '../supabase/functions/api/storage.js';
const SITE = 'https://site.example';
const memory = () => { const m = new Map(); return { m, put: async (k, b, t) => { m.set(k, { b, t }); }, get: async (k) => m.get(k)?.b || null, del: async (k) => { m.delete(k); } }; };
const data = (type, bytes) => `data:${type};base64,${Buffer.from(bytes, 'latin1').toString('base64')}`;
const PDF = data('application/pdf', '%PDF-1.4 test'), PNG = data('image/png', '\x89PNG\r\n\x1a\nxxxx');
const letters = (s, kind) => s.db.all('SELECT * FROM emails WHERE kind=? ORDER BY id', [kind]);
const signUp = async (s, email = 'aygun@example.com') => (await s.call('POST', '/auth/register', { name: 'Aygün Test', email, phone: '+994501112233', password: 'kohne-parol-1' })).setToken;
const codeOf = (body) => /\/reset#buyer\.([0-9a-f]{64})/.exec(body)[1];

test('forgotten password: one-time link by e-mail', async () => {
  let t = new Date('2026-12-22T10:00:00Z'); const s = await setup({ mail: { site: SITE }, now: () => t });
  const old = await signUp(s);
  const ask = (email, portal = 'buyer') => s.call('POST', '/auth/forgot', { email, portal });
  // the same answer for an unknown address, another cabinet and the admin; no letter goes out
  const good = await ask('Aygun@Example.com '); assert.deepEqual([good.status, good.body], [200, { ok: true }]);
  for (const [e, p] of [['yoxdur@example.com', 'buyer'], ['aygun@example.com', 'seller'], ['admin@demo.az', 'buyer'], ['admin@demo.az', 'seller']]) assert.deepEqual((await ask(e, p)).body, { ok: true });
  assert.equal((await ask('admin@demo.az', 'admin')).status, 400);
  const sent = await letters(s, 'password_reset'); assert.equal(sent.length, 1); assert.equal(sent[0].to_addr, 'aygun@example.com');
  const code = codeOf(sent[0].body); assert.ok(sent[0].body.includes(SITE + '/reset#'));
  assert.equal((await s.db.all('SELECT * FROM password_resets')).some((r) => r.token_hash === code), false); // only its hash is stored
  const reset = (token, new_password = 'yeni-parol-22') => s.call('POST', '/auth/reset', { token, new_password });
  assert.equal((await reset('0'.repeat(64))).status, 410); assert.equal((await reset(code.toUpperCase())).status, 410); assert.equal((await reset({ x: 1 })).status, 410);
  assert.equal((await reset(code, 'qisa')).status, 400); // a short password does not use the link up
  for (let i = 0; i < 11; i++) await s.call('POST', '/auth/login', { email: 'aygun@example.com', password: 'x', portal: 'buyer' });
  assert.equal((await reset(code)).status, 200);
  assert.equal((await reset(code)).status, 410);
  assert.equal((await s.call('GET', '/me', {}, old)).body.user, null); // signed out everywhere
  const login = (password) => s.call('POST', '/auth/login', { email: 'aygun@example.com', password, portal: 'buyer' });
  assert.equal((await login('yeni-parol-22')).status, 200); assert.equal((await login('kohne-parol-1')).status, 401); // the sign-in lock is lifted too
  assert.equal((await letters(s, 'password_changed')).length, 1);
  // at most three links an hour; the last one dies after an hour, and its letter's text with it
  t = new Date('2026-12-22T12:00:00Z'); for (let i = 0; i < 5; i++) await ask('aygun@example.com');
  const more = await letters(s, 'password_reset'); assert.equal(more.length, 4); const late = codeOf(more[3].body);
  t = new Date('2026-12-22T13:00:01Z'); assert.equal((await reset(late)).status, 410);
  assert.equal((await letters(s, 'password_reset')).every((m) => m.body === ''), true);
});
test('an unused link dies when the password is changed another way', async () => {
  const s = await setup({ mail: { site: SITE } }); const tok = await signUp(s);
  await s.call('POST', '/auth/forgot', { email: 'aygun@example.com', portal: 'buyer' });
  const code = codeOf((await letters(s, 'password_reset'))[0].body);
  assert.equal((await s.call('POST', '/auth/password', { current_password: 'kohne-parol-1', new_password: 'basqa-parol-3' }, tok)).status, 200);
  assert.equal((await s.call('POST', '/auth/reset', { token: code, new_password: 'yeni-parol-22' })).status, 410);
});
test('without a mail service set up these routes do not exist', async () => {
  const s = await setup();
  assert.equal((await s.call('POST', '/auth/forgot', { email: 'a@b.az', portal: 'buyer' })).status, 404); assert.equal((await s.call('POST', '/auth/reset', { token: 'x', new_password: 'yeni-parol-22' })).status, 404);
  assert.deepEqual((await s.call('GET', '/me')).body.features, { reset: false, documents: false, letters: false });
  assert.equal((await s.call('GET', '/seller/documents', {}, await s.login('satici1@demo.az'))).status, 404);
  assert.equal((await s.call('GET', '/admin/emails', {}, await s.login('admin@demo.az'))).status, 404);
});

test('a new order reaches the store at once: notice, latest text and a letter without buyer details', async () => {
  const s = await setup({ mail: { site: SITE, preview: true } });
  const seller = await s.login('satici3@demo.az'), tok = await signUp(s); const before = (await s.call('GET', '/me', {}, seller)).body.unread;
  const cod = (await s.call('POST', '/checkout', { items: [{ productId: 40, qty: 1 }], buyer, paymentMethod: 'cod' }, tok)).body;
  const me = (await s.call('GET', '/me', {}, seller)).body; assert.equal(me.unread, before + 1); assert.match(me.latest.text, new RegExp(cod.number));
  const [m] = await letters(s, 'order_new'); assert.equal(m.to_addr, 'satici3@demo.az'); assert.match(m.body, /Perforator Bosch/); assert.ok(m.body.includes(SITE + '/seller/orders'));
  for (const x of [buyer.phone, buyer.address, buyer.name]) assert.ok(!m.body.includes(x));
  assert.equal((await letters(s, 'order_placed'))[0].to_addr, 'aygun@example.com');
  // a card order is announced only when it is paid, and once
  const card = (await s.call('POST', '/checkout', { items: [{ productId: 40, qty: 1 }], buyer, paymentMethod: 'card' })).body;
  assert.equal((await letters(s, 'order_new')).length, 1); await s.call('POST', `/payments/${card.paymentRef}/mock-pay`, {}); assert.equal((await letters(s, 'order_new')).length, 2);
  assert.equal((await letters(s, 'order_placed')).length, 1); // a guest left no e-mail
  const so = (await s.call('GET', '/seller/orders', {}, seller)).body.find((x) => x.number === cod.number);
  await s.call('POST', `/seller/orders/${so.id}/status`, { to: 'accepted' }, seller); await s.call('POST', `/seller/orders/${so.id}/status`, { to: 'packed' }, seller); await s.call('POST', `/seller/orders/${so.id}/status`, { to: 'shipped', tracking: 'K-7' }, seller);
  const st = await letters(s, 'order_status'); assert.equal(st.length, 2); assert.match(st[1].body, /İzləmə: K-7/);
  const adm = await s.login('admin@demo.az'); const page = (await s.call('GET', '/admin/emails', {}, adm)).body; assert.equal(page.list[0].body.length > 0, true); assert.equal((await s.call('GET', '/admin/emails', {}, seller)).status, 401);
  const n = (await s.call('GET', '/notifications', {}, seller)).body; assert.match(n[0].text, /Yeni ödənilmiş sifariş/); assert.equal((await s.call('GET', '/me', {}, seller)).body.unread, 0);
});
test('letters are sent once, tried again after a failure, erased afterwards, and hidden from the admin', async () => {
  let t = new Date('2026-12-22T10:00:00Z'); const out = []; let broken = true;
  const s = await setup({ now: () => t, mail: { site: SITE, send: async (m) => { if (broken) throw new Error('down'); out.push(m); } } });
  await signUp(s); await s.call('POST', '/auth/forgot', { email: 'aygun@example.com', portal: 'buyer' });
  await s.call('POST', '/auth/forgot', { email: 'satici1@demo.az', portal: 'seller' }); // sample accounts have no mailbox
  const err = console.error; console.error = () => {}; assert.equal(await s.app.sendLetters(), 0); assert.equal(await s.app.sendLetters(), 0); console.error = err;
  assert.equal((await letters(s, 'password_reset'))[0].attempts, 1); // not hammered: the next try is later
  broken = false; t = new Date('2026-12-22T10:05:00Z'); assert.equal(await s.app.sendLetters(), 1); assert.equal(await s.app.sendLetters(), 0);
  assert.equal(out.length, 1); assert.equal(out[0].to, 'aygun@example.com'); assert.match(out[0].text, /\/reset#buyer\./);
  const [a, b] = await letters(s, 'password_reset'); assert.deepEqual([a.status, a.body, b.status], ['sent', '', 'kept']);
  const page = (await s.call('GET', '/admin/emails', {}, await s.login('admin@demo.az'))).body; assert.equal(page.preview, false); assert.ok(page.list.every((m) => !('body' in m)));
});

test("a store's papers: upload, who may open them, and approval only with them", async () => {
  const files = memory(); const s = await setup({ files, mail: { site: SITE } });
  const own = await s.login('satici5@demo.az'), other = await s.login('satici1@demo.az'), adm = await s.login('admin@demo.az'), byr = await s.login('alici@demo.az');
  const id = (await s.call('GET', '/me', {}, own)).body.seller; assert.equal(id.needs_voen_document, true);
  const approve = () => s.call('POST', `/admin/sellers/${id.id}/decision`, { decision: 'approve' }, adm);
  assert.deepEqual([(await approve()).status, (await approve()).body.error], [409, 'documents_missing']);
  const up = (body, tok = own) => s.call('POST', '/seller/documents', body, tok);
  for (const [file, code] of [['', 'bad_file'], [data('text/html', '<script>'), 'bad_file'], [data('application/pdf', '<html>'), 'bad_file'], [data('image/png', '%PDF-1.4'), 'bad_file'], [data('application/pdf', '%PDF-' + 'x'.repeat(3 * 1024 * 1024)), 'file_too_large']])
    assert.equal((await up({ kind: 'voen', name: 'a.pdf', file })).body.error, code);
  assert.equal((await up({ kind: 'passport', name: 'a.pdf', file: PDF })).status, 400); assert.equal(files.m.size, 0);
  const d = await up({ kind: 'voen', name: '../../VÖEN "şəhadətnaməsi".pdf', file: PDF }); assert.equal(d.status, 201);
  const [doc] = (await s.call('GET', '/seller/documents', {}, own)).body; assert.ok(!/["\\/]/.test(doc.name)); assert.ok(!('file_key' in doc));
  const open = (tok) => s.call('GET', '/documents/' + d.body.id, {}, tok);
  assert.equal(Buffer.from((await open(own)).file.bytes).toString(), '%PDF-1.4 test'); assert.equal((await open(adm)).status, 200);
  for (const t of [other, byr]) assert.equal((await open(t)).status, 404); assert.equal((await open(null)).status, 401);
  assert.equal((await s.call('POST', `/seller/documents/${d.body.id}/remove`, {}, other)).status, 404);
  assert.ok((await s.call('GET', '/notifications', {}, adm)).body.some((n) => /sənəd yüklədi/.test(n.text)));
  assert.equal((await s.call('GET', '/admin/sellers', {}, adm)).body.find((x) => x.id === id.id).documents.length, 1);
  assert.equal((await s.db.get("SELECT COUNT(*) AS n FROM audit_log WHERE action='seller.document_open'")).n, 1);
  // staff without access to the store's papers
  const st = (await s.call('POST', '/seller/staff', { name: 'Anbar İşçisi', email: 'anbar@example.com', role: 'warehouse' }, own)).body;
  const wt = (await s.call('POST', '/auth/login', { email: 'anbar@example.com', password: st.temp_password, portal: 'seller' })).setToken;
  assert.equal((await s.call('GET', '/seller/documents', {}, wt)).status, 403); assert.equal((await open(wt)).status, 404);
  const two = await up({ kind: 'other', name: 'b.png', file: PNG }); assert.equal((await s.call('POST', `/seller/documents/${two.body.id}/remove`, {}, own)).status, 200); assert.equal(files.m.size, 1);
  for (let i = 0; i < 7; i++) assert.equal((await up({ kind: 'other', name: 'b.png', file: PNG })).status, 201);
  assert.equal((await up({ kind: 'other', name: 'b.png', file: PNG })).body.error, 'too_many_documents'); assert.equal(files.m.size, 8);
  assert.equal((await approve()).status, 200); assert.equal((await s.call('POST', `/seller/documents/${d.body.id}/remove`, {}, own)).body.error, 'documents_locked');
  assert.match((await letters(s, 'store_approve'))[0].to_addr, /satici5@/);
});
test('storage: private bucket, key in a header, missing files', async () => {
  const seen = []; let next = new Response('ok');
  const st = documentStorage({ url: 'https://x.supabase.co', key: 'K', fetch: async (u, o) => { seen.push([o.method, u, o.headers]); return next; } });
  await st.put('5/ab', new Uint8Array([1]), 'image/png'); assert.deepEqual(seen[0], ['POST', 'https://x.supabase.co/storage/v1/object/seller-documents/5/ab', { apikey: 'K', 'Content-Type': 'image/png', 'x-upsert': 'false' }]);
  next = new Response('{"error":"not_found"}', { status: 400 }); assert.equal(await st.get('5/ab'), null);
  next = new Response('no bucket', { status: 500 }); await assert.rejects(st.put('5/ab', new Uint8Array([1]), 'image/png')); assert.equal(documentStorage({ url: 'x' }), null);
});
