// Letters through Brevo: made-up answers, nothing leaves the machine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { brevoMailer } from '../supabase/functions/api/mailer.js';
const KEY = 'K'.repeat(8); const json = (status, body) => new Response(JSON.stringify(body), { status });
test('Brevo: no key, sender from the account, failures', async () => {
  assert.equal(brevoMailer({ key: undefined }), null);
  const seen = []; let senders = [{ name: 'Lucemoon', email: 'off@example.com', active: false }, { name: 'Another firm', email: 'other@example.com', active: true }, { name: 'Lucemoon ', email: 'shop@example.com', active: true }]; let sent = () => json(201, { messageId: 'm' });
  const f = async (u, o) => { seen.push([u, o]); return u.endsWith('/senders') ? json(200, { senders }) : sent(); };
  const send = brevoMailer({ key: KEY + '\n', fetch: f }); const m = { to: 'aygun@example.com', subject: 'Salam', text: 'ə\nü' };
  await send(m); await send(m);
  assert.equal(seen.length, 3); // the sender is asked for once
  assert.equal(seen[1][1].headers['api-key'], KEY);
  assert.deepEqual(JSON.parse(seen[1][1].body), { sender: { name: 'Lucemoon', email: 'shop@example.com' }, to: [{ email: m.to }], subject: 'Salam', textContent: 'ə\nü' });
  sent = () => json(401, { code: 'unauthorized', message: 'aygun@example.com' });
  await assert.rejects(send(m), (e) => e.message === 'mail 401 unauthorized');
  senders = senders.slice(0, 2); // another firm's address is never used
   await assert.rejects(brevoMailer({ key: KEY, fetch: f })(m), /no_verified_sender/);
});
