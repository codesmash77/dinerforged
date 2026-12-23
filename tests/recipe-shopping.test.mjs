import test from 'node:test';
import assert from 'node:assert/strict';
import {missingRecipeGroceries} from '../src/utils/recipeShopping.ts';
const ing=(name,amount,unit='g')=>({name,amount,unit,category:'Produce'});
const recipe=(...ingredients)=>({ingredients});
const empty={mon:{},tue:{},wed:{},thu:{},fri:{},sat:{},sun:{}};
test('only positive valid unchecked items are copied; scaled repeated item quantities combine',()=>{
 const r=recipe(ing('Tomato',2),ing('tomato',3),ing('Basil',0),ing('Lime',-1));
 const m=missingRecipeGroceries(r,r.ingredients,empty,[]);
 assert.deepEqual(m.items,[{name:'Tomato',category:'Produce',amount:'5',unit:'g'}]);assert.equal(m.alreadyListed,0);
});
test('never double-add items already represented in plan or custom shopping list, normalized by name',()=>{
 const r=recipe(ing(' Milk ',100,'ml'),ing('Flour',20),ing('Salt',1));
 const m=missingRecipeGroceries(r,r.ingredients,{...empty,mon:{breakfast:recipe(ing('milk',4,'l'))}},[{id:'custom-123',name:'FLOUR',amount:'10',unit:'g',category:'Produce'}]);
 assert.deepEqual(m.items.map(i=>i.name),['Salt']);assert.equal(m.alreadyListed,2);
});
test('different units of newly needed ingredient remain distinct, without speculative conversion',()=>{
 const r=recipe(ing('Flour',3,'g'),ing('flour',1,'cup'));
 const m=missingRecipeGroceries(r,r.ingredients,empty,[]);
 assert.deepEqual(m.items.map(i=>i.unit),['g','cup']);
});
