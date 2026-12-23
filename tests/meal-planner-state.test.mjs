import assert from 'node:assert/strict';
import { test } from 'node:test';
import { availableRecipes, matchPantry, refreshPlannedRecipe } from '../src/utils/mealPlannerState.ts';

const recipe = (id, title, names) => ({ id, title, ingredients: names.map(name => ({ name })) });

test('planner selection uses a custom override and skips deleted built-ins', () => {
  const custom = recipe('mac', 'Custom mac', ['cheddar']);
  const baseline = recipe('mac', 'Classic mac', ['cheddar']);
  const hidden = recipe('soup', 'Hidden soup', ['tomato']);
  assert.deepEqual(availableRecipes([custom], [baseline, hidden], ['soup']), [custom]);
});

test('pantry recognizes plurals and prep descriptors but rejects substring collisions', () => {
  const risotto = recipe('rice', 'Risotto', ['Rice', 'Fresh tomatoes', 'diced tomatoes']);
  const wrong = recipe('drink', 'Chamomile tea', ['Chamomile']);
  const cider = recipe('dressing', 'Dressing', ['Rice vinegar']);
  const empty = recipe('empty', 'Empty recipe', []);
  assert.deepEqual(matchPantry('rice, tomato\nham', [risotto, wrong, cider, empty]), [
    { recipe: risotto, matchPct: 100, matchedItems: ['Rice', 'diced tomatoes'] },
  ]);
  assert.deepEqual(matchPantry('  ', [risotto]), []);
});

test('updating a scheduled recipe refreshes all occupied slots without changing unrelated meals', () => {
  const original = recipe('my-meal', 'Original title', ['rice']);
  const other = recipe('other', 'Other meal', ['carrot']);
  const plan = { mon: { lunch: other, dinner: original }, fri: { dinner: original }, sun: {} };
  const next = refreshPlannedRecipe(plan, original.id, { title: 'New title', ingredients: [{ name: 'basmati' }] });
  assert.equal(next.mon.lunch, other);
  assert.equal(next.sun, plan.sun);
  assert.equal(next.mon.dinner.title, 'New title');
  assert.equal(next.fri.dinner.ingredients[0].name, 'basmati');
  assert.equal(plan.mon.dinner.ingredients[0].name, 'rice');
  assert.equal(refreshPlannedRecipe(plan, 'unknown', {}), plan);
});

test('cuisine analytics report actual scheduled meals and no fabricated empty balance',async()=>{
 const {plannedCuisineMix}=await import('../src/utils/mealPlannerState.ts');
 assert.deepEqual(plannedCuisineMix({mon:{},tue:{}}),{total:0,cuisines:[]});
 const plan={mon:{breakfast:{cuisine:'Italian'},lunch:{cuisine:'Japanese'}},tue:{dinner:{cuisine:' italian '}}};
 assert.deepEqual(plannedCuisineMix(plan),{total:3,cuisines:[{cuisine:'Italian',count:2},{cuisine:'Japanese',count:1}]});
});
