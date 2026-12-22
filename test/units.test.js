import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toQepik, formatAzn, percentOf } from '../src/core/money.js';
import { canTransition } from '../src/core/status.js';
import { matches, tokens } from '../src/core/search.js';

test('money is integer qəpik', () => {
  assert.equal(toQepik('12.5'), 1250); assert.equal(toQepik('0,99'), 99); assert.equal(toQepik(19.99), 1999);
  assert.throws(() => toQepik('1.999')); assert.equal(formatAzn(123456), '1 234.56 ₼');
  assert.equal(percentOf(4592, 1000), 459); assert.equal(percentOf(5, 1000), 1);
});
test('order status machine allows only listed transitions', () => {
  assert.ok(canTransition('paid', 'accepted', 'seller'));
  assert.ok(!canTransition('pending_payment', 'accepted', 'seller'));
  assert.ok(!canTransition('paid', 'paid', 'seller'));
  assert.ok(!canTransition('shipped', 'cancelled', 'buyer'));
  assert.ok(!canTransition('accepted', 'paid', 'system'));
  assert.ok(canTransition('delivered', 'completed', 'admin'));
});
test('search handles Russian synonyms, Azerbaijani letters and one typo', () => {
  const p = { title: 'Avtomat açar 1P C16', brand_name: 'ABB', part_number: 'S201-C16' };
  assert.ok(matches(p, tokens('автомат')));
  assert.ok(matches(p, tokens('acar abb')));
  assert.ok(matches(p, tokens('avtomta')));
  assert.ok(matches(p, tokens('s201')));
  assert.ok(!matches(p, tokens('kabel')));
});
test('search understands sizes the way buyers type them', () => {
  const cable = { title: 'Kabel VVG-ng 3×2.5 mm² mis, 100 m', brand_name: 'Prysmian', category_name: 'Kabel və naqillər', ean: '4860000007919', attrs: { section: '2.5', cores: 3, length: 100 } };
  const thin = { ...cable, title: 'Kabel VVG-ng 3×1.5 mm² mis, 100 m', attrs: { section: '1.5', cores: 3, length: 100 } };
  for (const q of ['vvg 3x2.5', 'VVG 3х2,5', 'kabel 2.5 mm2', 'кабеля 3 x 2.5', '4860000007919']) assert.ok(matches(cable, tokens(q)), q);
  assert.ok(!matches(thin, tokens('vvg 3x2.5'))); // a wrong size is not a typo
  const breaker = { title: 'Avtomat açar 1P C16 6 kA', brand_name: 'ABB', category_name: 'Avtomatlar', ean: '4860000250015', attrs: { current: 16, poles: 1, kA: 6 } };
  for (const q of ['avtomat 16a', 'avtomat 16 A', 'автомат 16 А', 'автоматы c16', 'AVTOMAT AÇAR']) assert.ok(matches(breaker, tokens(q)), q);
  assert.ok(!matches(breaker, tokens('avtomat 25'))); // 25 inside the barcode does not count
  const inv = { title: 'İnvertor Deye SUN-6K 6 kW', brand_name: 'Deye', category_name: 'Günəş və ehtiyat enerji', attrs: { power: 6000 } };
  for (const q of ['İNVERTOR', 'инвертор 6 квт', 'inverter 6000w', 'солнечные', 'solar']) assert.ok(matches(inv, tokens(q)), q);
});
