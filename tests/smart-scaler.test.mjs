import assert from 'node:assert/strict';
import { test } from 'node:test';
import { smartScaleIngredients } from '../src/utils/smartScaler.ts';

test('scales bell peppers as produce; seasoning and leavening grow more slowly', () => {
  const ingredients = [
    { name: 'Red bell pepper', amount: 2, category: 'Produce' },
    { name: 'Black pepper', amount: 1, category: 'Pantry' },
    { name: 'Ground cumin', amount: 1, category: 'Spices' },
    { name: 'Baking soda', amount: 1, category: 'Baking' },
    { name: 'Salted butter', amount: 2, category: 'Dairy' },
  ];
  assert.deepEqual(smartScaleIngredients(ingredients, 4, 8).map(x => x.amount), [4, 1.68, 1.68, 1.57, 4]);
  assert.deepEqual(ingredients.map(x => x.amount), [2, 1, 1, 1, 2]);
});

test('honors explicit scaling and rejects invalid serving counts', () => {
  const ingredients = [
    { name: 'Fine salt', amount: 3, scalingType: 'linear' },
    { name: 'Binder', amount: 2, scalingType: 'fixed_binders' },
  ];
  assert.deepEqual(smartScaleIngredients(ingredients, 4, 8).map(x => x.amount), [6, 2]);
  assert.equal(smartScaleIngredients(ingredients, 4, NaN), ingredients);
  assert.equal(smartScaleIngredients(ingredients, 0, 8), ingredients);
});
