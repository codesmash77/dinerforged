import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';import {fileURLToPath} from 'node:url';
const built=await build({entryPoints:[fileURLToPath(new URL('../src/utils/recipeNormalizer.ts',import.meta.url))],bundle:true,write:false,format:'esm',platform:'node'});const {normalizeMealDbRecipe,initialMealReview,completeMealReview,formatMealReviewText}=await import('data:text/javascript,'+encodeURIComponent(built.outputFiles[0].text));
const draft=()=>normalizeMealDbRecipe({idMeal:'1',strMeal:'Synthetic sample',strArea:'Test',strCategory:'Test',strInstructions:'Pour water.',strIngredient1:'Water',strMeasure1:'1 1/2 cups',strIngredient2:'Salt',strMeasure2:'to taste',strIngredient3:'Oil',strMeasure3:'1/0 cup',strIngredient4:'Lemon',strMeasure4:'',strIngredient5:'Sugar',strMeasure5:'2 large'});
test('provider draft has no invented time, servings, difficulty or missing quantities, and preserves raw wording',()=>{
 const d=draft();for(const field of ['prepTimeMinutes','cookTimeMinutes','baseServings','difficulty'])assert.ok(!Object.hasOwn(d,field));
 assert.deepEqual(d.ingredients.map(x=>[x.amount,x.unit,x.sourceMeasure]),[[1.5,'cup','1 1/2 cups'],['','unit','to taste'],['','unit','1/0 cup'],['','unit',''],['','unit','2 large']]);assert.equal(initialMealReview(d).ingredients[1].unit,'');
 assert.deepEqual(draft(),d);
});
test('review never writes unsupported defaults; user confirms complete positive quantities and all metadata',()=>{
 const d=draft(),r=initialMealReview(d);assert.throws(()=>completeMealReview(d,r),/difficulty/);
 Object.assign(r,{prepTime:0,cookTime:12,servings:3,difficulty:'Easy'});assert.throws(()=>completeMealReview(d,r),/ingredient/);
 r.ingredients=r.ingredients.map((v,i)=>i?{...v,amount:i,unit:'g'}:v);const recipe=completeMealReview(d,r);
 assert.deepEqual([recipe.prepTimeMinutes,recipe.cookTimeMinutes,recipe.baseServings,recipe.difficulty],[0,12,3,'Easy']);
 assert.equal(recipe.ingredients[1].amount,1);assert.ok(recipe.ingredients.every(i=>!Object.hasOwn(i,'sourceMeasure')));assert.equal(d.ingredients[1].amount,'');
 assert.throws(()=>completeMealReview(d,{...r,servings:201}),/range/);assert.throws(()=>completeMealReview(d,{...r,ingredients:r.ingredients.toReversed()}),/ingredient/);
});

test('manual review text preserves original recipe and explicitly unknown fields without completing the draft',()=>{const d=draft(),r=initialMealReview(d);r.prepTime=0;r.ingredients[1].amount=2;r.ingredients[1].unit='g';const t=formatMealReviewText(d,r);assert.match(t,/Prep minutes: 0/);assert.match(t,/Servings: Not specified/);assert.match(t,/Salt — 2 g \(provider: to taste\)/);assert.match(t,/1\. Pour water\./);assert.equal(r.servings,'');});
