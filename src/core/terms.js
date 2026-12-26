// The seller terms the owner chose on 19 Dec 2026: the opening offer for the first stores, the smallest commission on a line,
// the smallest payout and the days payouts are made. Numbers live in `settings`; these are the defaults.
export const TERMS = { min_commission_qepik: 10, min_payout_qepik: 2000, pilot_sellers: 20, pilot_days: 90, pilot_discount_bps: 100 };
export const PAYOUT_DAYS = [2, 5]; // Tuesday and Friday
const DAY = 86400000, BAKU = 4 * 3600000; // Azerbaijan keeps UTC+4 all year

// The next day payouts are made, today included, as a Baku date.
export function payoutDay(now) {
  const d = new Date(now.getTime() + BAKU); let n = 0;
  while (!PAYOUT_DAYS.includes((d.getUTCDay() + n) % 7)) n++;
  return { today: n === 0, next: new Date(d.getTime() + n * DAY).toISOString().slice(0, 10) };
}
// Where a store of the opening offer stands: no commission for pilot_days, then a lower rate for 12 months. Null for any other store.
export function pilotOf(seller, days, now) {
  if (!seller || !seller.pilot_no || !seller.pilot_from) return null;
  const free = new Date(new Date(seller.pilot_from).getTime() + days * DAY);
  const low = new Date(free); low.setUTCFullYear(low.getUTCFullYear() + 1);
  const t = now.getTime();
  return { no: seller.pilot_no, phase: t < free.getTime() ? 'free' : t < low.getTime() ? 'discount' : 'over', free_until: free.toISOString(), discount_until: low.toISOString() };
}
export function createTerms({ db, now }) {
  const get = async (k) => { const r = await db.get('SELECT value FROM settings WHERE key=?', [k]); return r ? Number(r.value) : TERMS[k]; };
  const all = async () => { const o = {}; for (const k of Object.keys(TERMS)) o[k] = await get(k); return o; };
  const pilot = async (sellerId) => pilotOf(await db.get('SELECT pilot_no, pilot_from FROM sellers WHERE id=?', [sellerId]), await get('pilot_days'), now());
  const taken = async () => (await db.get('SELECT COUNT(*) AS n FROM sellers WHERE pilot_no IS NOT NULL')).n;
  // At a store's first approval, inside the caller's lock: the next free place, counted from that moment. A store keeps its place for good.
  async function givePlace(sellerId) {
    const s = await db.get('SELECT pilot_no FROM sellers WHERE id=?', [sellerId]), n = await taken();
    if (s.pilot_no || n >= await get('pilot_sellers')) return null;
    await db.run('UPDATE sellers SET pilot_no=?, pilot_from=? WHERE id=?', [n + 1, now().toISOString(), sellerId]);
    return n + 1;
  }
  const publicTerms = async () => { const t = await all(); return { ...t, pilot_left: Math.max(0, t.pilot_sellers - await taken()), hold_days: Number((await db.get("SELECT value FROM settings WHERE key='hold_days'"))?.value ?? 14) }; };
  return { get, all, pilot, taken, givePlace, publicTerms };
}
