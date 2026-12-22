// The one place that decides which seller-order status changes are allowed.
export const TRANSITIONS = {
  pending_payment: ['paid', 'cancelled'],
  placed: ['accepted', 'rejected', 'cancelled'], // cash on delivery
  paid: ['accepted', 'rejected', 'cancelled'],
  accepted: ['packed', 'cancelled'],
  packed: ['shipped'],
  shipped: ['delivered'],
  delivered: ['completed'],
  completed: [], rejected: [], cancelled: []
};
// who may trigger which target status
export const ACTOR = {
  paid: ['system'], accepted: ['seller', 'admin'], rejected: ['seller', 'admin'],
  packed: ['seller', 'admin'], shipped: ['seller', 'admin'], delivered: ['seller', 'admin'],
  completed: ['system', 'admin'], cancelled: ['buyer', 'admin', 'system']
};
// a buyer may cancel only until the seller accepts: that is when the sale is agreed (public offer, section 3)
const BUYER_CANCEL = ['pending_payment', 'placed', 'paid'];
export function canTransition(from, to, actor = 'system') {
  if (to === 'cancelled' && actor === 'buyer' && !BUYER_CANCEL.includes(from)) return false;
  return (TRANSITIONS[from] || []).includes(to) && (ACTOR[to] || []).includes(actor);
}
export function assertTransition(from, to, actor) {
  if (!canTransition(from, to, actor)) {
    const e = new Error(`bad_transition:${from}->${to}`); e.status = 409; throw e;
  }
}
