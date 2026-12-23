import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
async function load(path){const result=await build({entryPoints:[path],bundle:true,write:false,format:'esm',platform:'node'});return import('data:text/javascript,'+encodeURIComponent(result.outputFiles[0].text));}
const {pantryCoverage,measure}=await load('src/utils/pantryCoverage.ts');
const {findSmartSubstitute}=await load('src/utils/vectorSearch.ts');
const i={id:'pantry-rice',name:'Rice',amount:'1',unit:'kg',expiresOn:'2026-12-30'};
test('exact known quantity covers all competing same-name compatible tasks, never partial totals',()=>{
 const a={name:'Rice',amount:'400',unit:'g'},b={name:'rice',amount:'500',unit:'g'};
 assert.deepEqual(pantryCoverage(a,[a,b],[i],'2026-12-23'),{known:true,covered:true});
 assert.deepEqual(pantryCoverage(a,[a,{...b,amount:'700'}],[i],'2026-12-23'),{known:true,covered:false});
 assert.deepEqual(pantryCoverage(a,[a,{...b,amount:'a bit'}],[i],'2026-12-23'),{known:true,covered:false});
 assert.deepEqual(pantryCoverage(a,[a],[{...i,expiresOn:'2026-12-22'}],'2026-12-23'),{known:false,covered:false});
 assert.equal(pantryCoverage(a,[a],[{...i,unit:'l'}],'2026-12-23').covered,false);
 assert.equal(pantryCoverage(a,[a],[{...i,name:'rice flour'}],'2026-12-23').known,false);
 assert.equal(measure('0','g'),null);
 assert.equal(measure('a handful','g'),null);
 assert.equal(measure('1e3','g'),null);
});
test('compound ingredients do not receive misleading substitute matches',()=>{
 assert.equal(findSmartSubstitute('peanut butter'),null);
 assert.equal(findSmartSubstitute('cocoa butter substitute'),null);
 assert.equal(findSmartSubstitute('butter beans'),null);
 assert.equal(findSmartSubstitute('unsalted butter')?.substitute,'olive oil');
 assert.equal(findSmartSubstitute('Can I substitute heavy cream?')?.substitute,'unsweetened coconut cream');
});
