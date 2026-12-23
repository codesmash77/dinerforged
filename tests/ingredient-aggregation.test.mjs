import test from 'node:test';
import assert from 'node:assert/strict';
import {aggregateRecipeIngredients} from '../src/utils/aggregator.ts';
import {combineShoppingItems} from '../src/utils/shoppingList.ts';

const ingredient=(name,amount,unit='g',category='Produce')=>({name,amount,unit,category});
const recipe=(...ingredients)=>({ingredients});

test('aggregated fractional quantities remain readable and stable across planning order',()=>{
 const a=aggregateRecipeIngredients([recipe(ingredient('Salt',0.1)),recipe(ingredient('salt',0.2))]);
 const b=aggregateRecipeIngredients([recipe(ingredient('Salt',0.3))]);
 assert.equal(a.Produce[0].amount,0.3);
 assert.equal(combineShoppingItems(a,[]).get('Produce')[0].id,combineShoppingItems(b,[]).get('Produce')[0].id);
});
test('ingredient names and quantities cannot collide with inherited keys',()=>{
 const groups=aggregateRecipeIngredients([recipe(ingredient('__proto',1,'_','__proto__'),ingredient('A_B',2,'C','constructor'),ingredient('A',3,'B_C','toString'),ingredient('rice',4,'g'),ingredient('rice',4,'kg'))]);
 assert.deepEqual(groups.Other.map(x=>x.amount),[1,2,3]);
 assert.deepEqual(groups.Produce.map(x=>x.unit),['g','kg']);
 assert.equal(Object.prototype.amount,undefined);
});
test('invalid and negative legacy quantities do not poison valid totals',()=>{
 const x=aggregateRecipeIngredients([recipe(ingredient('Rice',Infinity),ingredient('Rice',-40),ingredient('Rice','2foo'),ingredient('Rice',''),ingredient('Rice',2.5))]);
 assert.equal(x.Produce[0].amount,2.5);
});
