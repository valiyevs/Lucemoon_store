import { percentOf } from './money.js';
// Rule priority: seller override > category (walks up the tree) > platform default.
export function resolveCommissionBps(db, sellerId, categoryId) {
  const s = db.get(`SELECT pct_bps FROM commission_rules WHERE scope='seller' AND ref_id=?`, [sellerId]);
  if (s) return s.pct_bps;
  let cat = categoryId;
  while (cat) {
    const c = db.get(`SELECT pct_bps FROM commission_rules WHERE scope='category' AND ref_id=?`, [cat]);
    if (c) return c.pct_bps;
    const row = db.get(`SELECT parent_id FROM categories WHERE id=?`, [cat]);
    cat = row && row.parent_id;
  }
  const d = db.get(`SELECT pct_bps FROM commission_rules WHERE scope='default'`);
  return d ? d.pct_bps : 1000;
}
export function commissionFor(db, sellerId, categoryId, lineTotalQ) {
  const bps = resolveCommissionBps(db, sellerId, categoryId);
  return { bps, amount: percentOf(lineTotalQ, bps) };
}
