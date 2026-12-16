// Money is always an integer number of qəpik (1 AZN = 100 qəpik). Never floats.
export function toQepik(azn) {
  if (typeof azn === 'number') return Math.round(azn * 100);
  const s = String(azn).trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) throw new Error('invalid_amount');
  const [a, b = ''] = s.split('.');
  return Number(a) * 100 + Number((b + '00').slice(0, 2));
}
export function formatAzn(q) {
  const neg = q < 0; q = Math.abs(q);
  const a = Math.floor(q / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return (neg ? '−' : '') + a + '.' + String(q % 100).padStart(2, '0') + ' ₼';
}
// percent in basis points (1250 = 12.50%), rounded half up
export function percentOf(amountQ, bps) {
  return Math.round((amountQ * bps) / 10000);
}
