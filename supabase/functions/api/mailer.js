// Letters through Brevo's API. The key lives only in the function's secrets (BREVO_API_KEY); without it nothing is sent.
// From: the account's verified sender named Lucemoon, and no other: the account may also hold senders of other businesses.
// So no address is written in this repository.
const API = 'https://api.brevo.com/v3';
export function brevoMailer({ key, name = 'Lucemoon', fetch: f = fetch }) {
  if (!key) return null;
  const headers = { 'api-key': key.trim(), accept: 'application/json', 'content-type': 'application/json' };
  let from = null;
  async function call(path, init = {}) {
    const r = await f(API + path, { ...init, headers, signal: AbortSignal.timeout(10000) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`mail ${r.status} ${String(d.code || '').slice(0, 40)}`); // no address or text in the log
    return d;
  }
  return async function sendMail({ to, subject, text }) {
    if (!from) {
      const s = ((await call('/senders')).senders || []).find((x) => x.active && String(x.name).trim().toLowerCase() === name.toLowerCase()); if (!s) throw new Error('mail no_verified_sender');
      from = { name, email: s.email };
    }
    await call('/smtp/email', { method: 'POST', body: JSON.stringify({ sender: from, to: [{ email: to }], subject, textContent: text }) });
  };
}
