import { percentOf } from './money.js';
// Rule priority: seller override > category (walks up the tree) > platform default.
export async function resolveCommissionBps(db, sellerId, categoryId) {
  const s = await db.get(`SELECT pct_bps FROM commission_rules WHERE scope='seller' AND ref_id=?`, [sellerId]);
  if (s) return s.pct_bps;
  let cat = categoryId;
  while (cat) {
    const c = await db.get(`SELECT pct_bps FROM commission_rules WHERE scope='category' AND ref_id=?`, [cat]);
    if (c) return c.pct_bps;
    const row = await db.get(`SELECT parent_id FROM categories WHERE id=?`, [cat]);
    cat = row && row.parent_id;
  }
  const d = await db.get(`SELECT pct_bps FROM commission_rules WHERE scope='default'`);
  return d ? d.pct_bps : 1000;
}
export async function commissionFor(db, sellerId, categoryId, lineTotalQ) {
  const bps = await resolveCommissionBps(db, sellerId, categoryId);
  return { bps, amount: percentOf(lineTotalQ, bps) };
}
