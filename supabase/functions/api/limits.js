// Limits against floods and guessing, per internet address. Generous on purpose: mobile operators put many people behind one address.
// 1. everything: counted in memory, before the database is touched, so a flood does not reach it. Each server process counts
//    for itself, so the real ceiling is a little higher.
// 2. actions that cost something or can be abused: counted in the database (login_attempts), shared by all processes.
// Sign-in attempts per account are a third limit, in the core.
const WINDOW = 600000; // ten minutes; the core clears older rows
const RULES = [ // the first match counts
  ['new', 20, (m, p) => /^\/auth\/register/.test(p)],
  ['forgot', 15, (m, p) => p === '/auth/forgot'],
  ['order', 30, (m, p) => p === '/checkout'],
  ['ip', 60, (m, p) => /^\/(auth\/|demo\/|orders\/[^/]+(\/cancel|\/returns(\/\d+\/status)?|\/reviews(\/\d+\/delete)?)?$)/.test(p)], // sign-in, reset, looking up an order by phone
  ['big', 60, (m, p, size) => size > 100000], // photos and papers fill the storage
  ['write', 300, (m) => m !== 'GET']
];
// One household or office gets a whole IPv6 /64, so its first half is the address that counts
export function addressKey(ip) {
  ip = String(ip || '-').trim().toLowerCase().slice(0, 60); const v4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(ip); if (v4) return v4[1];
  if (!ip.includes(':')) return ip;
  const [a, b] = ip.split('::'); const left = a ? a.split(':') : [], right = b ? b.split(':') : [];
  const all = b === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return all.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':') + '::/64';
}
export function makeLimits({ perMinute = 600, now = () => Date.now() } = {}) {
  let since = 0, seen = new Map();
  return {
    flood(key, max = perMinute) { // seconds to wait, or 0
      const t = now(); if (t - since >= 60000) { since = t; seen = new Map(); }
      const n = (seen.get(key) || 0) + 1; seen.set(key, n);
      return n > max ? Math.max(1, Math.ceil((since + 60000 - t) / 1000)) : 0;
    },
    async action(db, key, method, path, size) {
      const rule = RULES.find(([, , hit]) => hit(method, path, size)); if (!rule) return 0;
      const t = now(), k = rule[0] + ':' + key;
      await db.run('DELETE FROM login_attempts WHERE key=? AND since <= ?', [k, new Date(t - WINDOW).toISOString()]);
      const row = await db.get('INSERT INTO login_attempts (key, n, since) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET n=login_attempts.n+1 RETURNING n, since', [k, new Date(t).toISOString()]);
      return row.n > rule[1] ? Math.max(1, Math.ceil((Date.parse(row.since) + WINDOW - t) / 1000)) : 0;
    }
  };
}
