// Google sign-in tokens (ID tokens from Google Identity Services, signed RS256 by Google).
// The signature is checked against Google's public keys with WebCrypto, so no client secret is needed;
// the app then checks audience (our client ID), issuer, expiry and that the e-mail is verified.
// Works the same on the Node server and in the browser demo.
const CERTS = 'https://www.googleapis.com/oauth2/v3/certs';
const b64url = (s) => { const b = String(s).replace(/-/g, '+').replace(/_/g, '/'); return b + '==='.slice((b.length + 3) % 4); };
const bytes = (s) => Uint8Array.from(atob(b64url(s)), (c) => c.charCodeAt(0));
const json = (s) => JSON.parse(new TextDecoder().decode(bytes(s)));

export function googleVerifier({ fetchKeys = async () => (await fetch(CERTS)).json(), ttlMs = 3600_000, now = () => Date.now() } = {}) {
  let cache = null, at = 0;
  const keys = async (force) => {
    if (!cache || force || now() - at > ttlMs) { cache = (await fetchKeys()).keys || []; at = now(); }
    return cache;
  };
  return async function verify(credential) {
    const [h, p, sig] = String(credential).split('.');
    if (!h || !p || !sig) throw new Error('bad token');
    const head = json(h);
    if (head.alg !== 'RS256' || !head.kid) throw new Error('bad token');
    let jwk = (await keys()).find((k) => k.kid === head.kid);
    if (!jwk) jwk = (await keys(true)).find((k) => k.kid === head.kid); // Google rotates its keys
    if (!jwk) throw new Error('unknown key');
    const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, bytes(sig), new TextEncoder().encode(h + '.' + p));
    if (!ok) throw new Error('bad signature');
    return json(p); // claims; the app checks aud, iss, exp and email_verified
  };
}
