import test from 'node:test';
import assert from 'node:assert/strict';
import {structuredRecipe} from '../shared/structuredRecipe.ts';
import {spokenRecipePartial} from '../shared/spokenRecipePartial.ts';
test('structured labelled title is stripped and conventional instructions are retained',()=>{
 const r=structuredRecipe('Recipe title is soup\nIngredients\n2 cups stock\n1 tomato\nInstructions\nSimmer gently.');
 assert.equal(r.title,'soup');assert.equal(r.ingredients.length,2);
});
test('structured ranges defer to partial local parser instead of inventing measured value',()=>{
 const txt='Soup\nIngredients\n2 to 3 tomatoes\n20 g cheese\nInstructions\nSimmer gently.';
 assert.equal(structuredRecipe(txt),null);
 const p=spokenRecipePartial(txt);assert.equal(p.ingredients[0].amount,null);assert.equal(p.ingredients[1].amount,20);
});
