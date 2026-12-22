// WebCrypto only, so the same code runs in Node 22 and in the browser demo.
const subtle = globalThis.crypto.subtle;
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (s) => new Uint8Array(s.match(/../g).map((h) => parseInt(h, 16)));
export function randomToken(bytes = 24) {
  const a = new Uint8Array(bytes); globalThis.crypto.getRandomValues(a); return hex(a);
}
const PW_ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
// readable random password (no 0/O, 1/l/I) for temporary staff passwords
export function randomPassword(n = 14) {
  const a = new Uint32Array(n); globalThis.crypto.getRandomValues(a);
  return [...a].map((x) => PW_ALPHABET[x % PW_ALPHABET.length]).join('');
}
export async function hashPassword(pw, iterations = 120000) {
  const salt = new Uint8Array(16); globalThis.crypto.getRandomValues(salt);
  const key = await subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  return `pbkdf2$${iterations}$${hex(salt)}$${hex(bits)}`;
}
export async function verifyPassword(pw, stored) {
  const [alg, it, saltH, hashH] = String(stored).split('$');
  if (alg !== 'pbkdf2') return false;
  const key = await subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = hex(await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unhex(saltH), iterations: Number(it) }, key, 256));
  let diff = bits.length ^ hashH.length;
  for (let i = 0; i < bits.length; i++) diff |= bits.charCodeAt(i) ^ hashH.charCodeAt(i);
  return diff === 0;
}
export async function sha256(message) { return hex(await subtle.digest('SHA-256', enc.encode(message))); }
export async function hmac(secret, message) {
  const key = await subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await subtle.sign('HMAC', key, enc.encode(message)));
}
