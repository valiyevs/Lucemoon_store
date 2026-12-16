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
