import { strict as assert } from 'node:assert';
import test from 'node:test';
import { combineShoppingItems, deleteCustomShoppingItem, readCustomShoppingItems, shoppingListText } from '../src/utils/shoppingList.ts';

const grocery = (name, amount, unit = 'g') => ({ name, amount, unit, category: 'Produce' });
const custom = (id, name, category = 'Pantry') => ({ id, name, category, amount: '2', unit: 'bags' });

test('deletes by the full custom ID and leaves other items alone', () => {
  const items = [custom('custom-42', 'Rice'), custom('custom-43', 'Beans')];
  assert.deepEqual(deleteCustomShoppingItem(items, 'custom-42'), [items[1]]);
  assert.equal(items.length, 2);
});

test('planner IDs survive reordering, but different quantities or units need a new check', () => {
  const id = (items) => combineShoppingItems({ Produce: items }, []).get('Produce').find(({ name }) => name.toLowerCase() === 'rice').id;
  const base = id([grocery('Rice', 20)]);
  assert.equal(id([grocery('Lime', 1), grocery('rice', 20)]), base);
  assert.notEqual(id([grocery('Rice', 25)]), base);
  assert.notEqual(id([grocery('Rice', 20, 'cup')]), base);
});

test('special category names remain ordinary list groups; copied checks and units match', () => {
  const items = [custom('custom-1', 'Rice', '__proto__'), custom('custom-2', 'Beans', 'constructor')];
  const groups = combineShoppingItems({ Produce: [] }, items);
  assert.equal(groups.size, 2);
  assert.equal(groups.get('__proto__')[0].name, 'Rice');
  assert.match(shoppingListText(groups, { 'custom-1': true }), /\[x\] Rice: 2 bags[\s\S]*\[ \] Beans: 2 bags/);
});

test('restores legacy manual entries while skipping malformed and duplicate records', () => {
  const item = custom('custom-1', 'Rice');
  assert.deepEqual(readCustomShoppingItems({ getItem: () => JSON.stringify([null, {}, item, item]) }), [item]);
  assert.deepEqual(readCustomShoppingItems({ getItem: () => '{"bad":true}' }), []);
  assert.deepEqual(readCustomShoppingItems({ getItem: () => 'unexpected' }), []);
});
