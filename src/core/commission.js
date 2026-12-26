import { percentOf } from './money.js';
import { TERMS } from './terms.js';
// Rule priority: opening offer (0% for the first stores) > seller override > category (walks up the tree) > platform default.
// After the free time a store of the offer pays less than the category's rate for a year; a rate set for that store by hand stays as set.
export async function resolveCommissionBps(db, sellerId, categoryId, { pilot = null, discount = TERMS.pilot_discount_bps } = {}) {
  if (pilot?.phase === 'free') return 0;
  const s = await db.get(`SELECT pct_bps FROM commission_rules WHERE scope='seller' AND ref_id=?`, [sellerId]);
  if (s) return s.pct_bps;
  const less = (bps) => (pilot?.phase === 'discount' ? Math.max(0, bps - discount) : bps);
  let cat = categoryId;
  while (cat) {
    const c = await db.get(`SELECT pct_bps FROM commission_rules WHERE scope='category' AND ref_id=?`, [cat]);
    if (c) return less(c.pct_bps);
    const row = await db.get(`SELECT parent_id FROM categories WHERE id=?`, [cat]);
    cat = row && row.parent_id;
  }
  const d = await db.get(`SELECT pct_bps FROM commission_rules WHERE scope='default'`);
  return less(d ? d.pct_bps : 1000);
}
// A line that pays commission pays at least `min`, but never more than the line itself; a 0% line pays nothing.
export async function commissionFor(db, sellerId, categoryId, lineTotalQ, { min = 0, ...offer } = {}) {
  const bps = await resolveCommissionBps(db, sellerId, categoryId, offer);
  return { bps, amount: bps ? Math.min(lineTotalQ, Math.max(min, percentOf(lineTotalQ, bps))) : 0 };
}
