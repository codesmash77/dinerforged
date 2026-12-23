import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spokenRecipePartial as parse} from '../shared/spokenRecipePartial.ts';

test('ordinary spoken recipe extracts explicit fields, leaves vague amounts and times blank',()=>{
 const result=parse('I make scrambled eggs with two eggs and some milk. Whisk the eggs and milk.');
 assert.equal(result.title,'scrambled eggs');
 assert.deepEqual(result.ingredients,[{name:'eggs',amount:2,unit:'unit',category:'Other'},{name:'milk',amount:null,unit:null,category:'Other'}]);
 assert.deepEqual(result.instructions,['Whisk the eggs and milk.']);
 assert.equal(result.prepTimeMinutes,null);assert.equal(result.cookTimeMinutes,null);assert.equal(result.baseServings,null);assert.equal(result.cuisine,null);
});
test('explicit words, fractions, units, durations and servings map without guessed timings',()=>{
 const result=parse('Recipe title is tomato soup. Serves four people. Prep time ten minutes. Cook time one hour and thirty minutes. Ingredients: two hundred grams tomatoes, one and a half cups stock and a pinch of salt. Then simmer for 20 minutes. Serve warm.');
 assert.equal(result.title,'tomato soup');
 assert.equal(result.baseServings,4);assert.equal(result.prepTimeMinutes,10);assert.equal(result.cookTimeMinutes,90);
 assert.deepEqual(result.ingredients.map(({name,amount,unit})=>[name,amount,unit]),[['tomatoes',200,'g'],['stock',1.5,'cup'],['salt',1,'pinch']]);
 assert.deepEqual(result.instructions,['simmer for 20 minutes.','Serve warm.']);
});
test('partial title or explicitly spoken metadata can stand alone; random text cannot',()=>{
 assert.equal(parse('Recipe title is my weekend soup.').title,'my weekend soup');
 assert.equal(parse('Prep time is ten minutes. Cook time is 15 minutes.').prepTimeMinutes,10);
 assert.equal(parse('The weather is very nice today and I enjoyed lunch.'),null);
 assert.equal(parse('I saw a red car outside with two passengers.'),null);
});
test('exact corrections replace previous explicitly measured ingredient only',()=>{
 const result=parse('I make soup with two cups broth and some salt. Actually, use three cups broth. Stir gently.');
 assert.deepEqual(result.ingredients.map(({name,amount,unit})=>[name,amount,unit]),[['broth',3,'cup'],['salt',null,null]]);
});
test('ranges and approximate quantities remain unknown and narrative is not an instruction',()=>{
 const result=parse('I make pasta with two to three tomatoes, about 50 grams cheese and some oil. Stir gently. It tastes excellent.');
 assert.equal(result.ingredients.every(i=>i.amount===null),true);
 assert.deepEqual(result.instructions,['Stir gently.']);
 assert.equal(result.cookTimeMinutes,null);
});
test('unknown amount, absent ingredients or prior photo cannot create fabricated fields',()=>{
 const result=parse('Recipe title is dinner. Instructions: Heat the pan.');
 assert.deepEqual(result.ingredients,[]);assert.equal(result.prepTimeMinutes,null);
 assert.equal(parse('x'.repeat(12001)),null);
});

test('spoken section format retains explicit heading title and word servings',()=>{
 const r=parse('Simple soup\nIngredients\none cup broth\nsome salt\nMakes four servings.\nInstructions\nSimmer gently.');
 assert.equal(r.title,'Simple soup');assert.equal(r.baseServings,4);assert.deepEqual(r.ingredients.map(i=>i.name),['broth','salt']);
});

test('punctuationless dictated title, explicit ingredient heading and simmer/serve boundaries are parsed',()=>{
 const r=parse('recipe title is tomato soup ingredients two cups broth and three tomatoes then simmer gently for ten minutes finally serve warm');
 assert.equal(r.title,'tomato soup');
 assert.deepEqual(r.ingredients.map(({name,amount,unit})=>[name,amount,unit]),[['broth',2,'cup'],['tomatoes',3,'unit']]);
 assert.deepEqual(r.instructions,['simmer gently for ten minutes','serve warm']);
 assert.equal(r.cookTimeMinutes,null);
});
test('punctuationless with-clause does not absorb simmer instruction into ingredient name',()=>{
 const r=parse('I make tomato soup with two cups of stock and three tomatoes then simmer gently');
 assert.equal(r.title,'tomato soup');assert.deepEqual(r.ingredients.map(i=>i.name),['stock','tomatoes']);assert.deepEqual(r.instructions,['simmer gently']);
});
test('explicit title and compact measured ingredient tokens are preserved accurately',()=>{
 const r=parse('Recipe title is tomato soup. Ingredients: 250g tomatoes, 100ml stock, some salt. Stir gently.');
 assert.equal(r.title,'tomato soup');assert.deepEqual(r.ingredients.map(({name,amount,unit})=>[name,amount,unit]),[['tomatoes',250,'g'],['stock',100,'ml'],['salt',null,null]]);
});
test('compound numbers and counts over ten split correctly without fabricating exact ranges',()=>{
 const r=parse('Recipe title is soup. Ingredients: one hundred and twenty grams tomatoes and twelve carrots and fifteen potatoes. Stir gently.');
 assert.equal(r.title,'soup');assert.deepEqual(r.ingredients.map(({name,amount,unit})=>[name,amount,unit]),[['tomatoes',120,'g'],['carrots',12,'unit'],['potatoes',15,'unit']]);
 const unknown=parse('Recipe title is soup. Ingredients: two to three tomatoes and some oil. Stir gently.');
 assert.equal(unknown.ingredients[0].amount,null);
});
test('high-number ranges remain unknown rather than presenting an exact lower endpoint',()=>{
 const r=parse('Recipe title is soup. Ingredients: twenty to thirty grams cheese and one cup broth. Stir gently.');
 assert.equal(r.ingredients[0].amount,null);assert.equal(r.ingredients[1].amount,1);
});
