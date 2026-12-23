import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import fs from 'node:fs';
const src=await build({entryPoints:['src/utils/nutritionCalculator.ts'],bundle:true,write:false,platform:'node',format:'esm'});
const {estimateNutrition,nutritionSource}=await import('data:text/javascript,'+encodeURIComponent(src.outputFiles[0].text));
const data=JSON.parse(fs.readFileSync('src/data/nutritionFdc.json','utf8'));
test('USDA reference source and record IDs exist; actual gram scaling is linear',()=>{
 assert.match(nutritionSource.label,/USDA FoodData Central/);
 assert.equal(data.foods.length,51);
 assert.equal(data.foods.find(r=>r.id===170393).per100.calories,41);
 const one=estimateNutrition([{name:'carrots',amount:100,unit:'g'}]),ten=estimateNutrition([{name:'carrots',amount:1,unit:'kg'}]);
 assert.equal(one.calories,41);assert.equal(ten.calories,410);assert.equal(ten.complete,true);
 assert.equal(ten.protein,one.protein*10);
});
test('known USDA food-specific portions work; missing and ambiguous foods never invent totals',()=>{
 const oil=estimateNutrition([{name:'olive oil',amount:1,unit:'tbsp'}]);
 assert.equal(oil.matched,1);assert.equal(oil.calories,884*13.5/100);
 const salt=estimateNutrition([{name:'salt',amount:1,unit:'tsp'}]);
 assert.equal(salt.complete,true);assert.equal(salt.calories,0);assert.equal(salt.protein,0);
 const partial=estimateNutrition([{name:'carrot',amount:100,unit:'g'},{name:'peanut butter',amount:100,unit:'g'},{name:'egg',amount:2,unit:'pcs'},{name:'milk',amount:1,unit:'cup'}]);
 assert.equal(partial.matched,1);assert.equal(partial.total,4);assert.equal(partial.complete,false);assert.equal(partial.calories,41);
 assert.equal(estimateNutrition([]).matched,0);
 assert.equal(estimateNutrition([{name:'carrot',amount:100,unit:'ml'}]).matched,0);
 assert.equal(estimateNutrition([{name:'carrot',amount:'',unit:'g'}]).matched,0);
});
