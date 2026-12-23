import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateManualRecipeDraft } from '../src/utils/manualRecipeDraft.ts';

const valid = {
 title:'Cold pasta salad', cuisine:'', prepTime:0, cookTime:0, baseServings:2,
 ingredients:[{id:'a', name:'Tomato', amount:0.25, unit:'g', category:'Produce'}],
 instructions:[{text:'Combine and serve.'}], imageUrl:''
};
test('valid zero-duration/no-cook recipe and fractional named quantity',()=> {
 assert.equal(validateManualRecipeDraft(valid),null);
});
for (const amount of [-1, '', NaN, Infinity, 0]) {
 test('rejects unrepresentable or omitted quantity: '+amount,()=> {
  assert.match(validateManualRecipeDraft({...valid,ingredients:[{...valid.ingredients[0],amount}]}), /positive quantity/);
 });
}
test('rejects title-only recipes and empty steps',()=> {
 assert.match(validateManualRecipeDraft({...valid,ingredients:[]}), /Add between/);
 assert.match(validateManualRecipeDraft({...valid,instructions:[]}), /preparation instructions/);
 assert.match(validateManualRecipeDraft({...valid,instructions:[{text:'  '}]}), /Complete every/);
 assert.match(validateManualRecipeDraft({...valid,ingredients:[{...valid.ingredients[0],name:' '}]}), /name for ingredient/);
});
test('rejects malformed timing, serving counts and un-backupable cover images',()=> {
 assert.match(validateManualRecipeDraft({...valid,cookTime:-1}), /non-negative/);
 assert.match(validateManualRecipeDraft({...valid,baseServings:0}), /whole serving/);
 assert.match(validateManualRecipeDraft({...valid,baseServings:1.5}), /whole serving/);
 assert.match(validateManualRecipeDraft({...valid,imageUrl:'x'.repeat(3_000_001)}), /too large/);
});
