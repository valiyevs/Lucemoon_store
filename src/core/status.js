// The one place that decides which seller-order status changes are allowed.
export const TRANSITIONS = {
  pending_payment: ['paid', 'cancelled'],
  placed: ['accepted', 'rejected', 'cancelled'], // cash on delivery
  paid: ['accepted', 'rejected'],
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
export function canTransition(from, to, actor = 'system') {
  return (TRANSITIONS[from] || []).includes(to) && (ACTOR[to] || []).includes(actor);
}
export function assertTransition(from, to, actor) {
  if (!canTransition(from, to, actor)) {
    const e = new Error(`bad_transition:${from}->${to}`); e.status = 409; throw e;
  }
}
