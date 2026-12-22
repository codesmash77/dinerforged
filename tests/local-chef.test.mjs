import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const built=await build({entryPoints:['src/utils/vectorSearch.ts'],bundle:true,write:false,format:'esm',platform:'node'});
const {localChefReply,findSmartSubstitute}=await import('data:text/javascript,'+encodeURIComponent(built.outputFiles[0].text));
test('natural-language substitute is not the same ingredient and includes limits',()=>{
 assert.equal(findSmartSubstitute('Can I substitute heavy cream?')?.substitute,'unsweetened coconut cream');
 assert.match(localChefReply('What can I use instead of pecorino romano?'),/Parmesan/);
 assert.match(localChefReply('A substitute for butter?'),/gently sautéing/);
 assert.doesNotMatch(localChefReply('A substitute for butter?'),/100%|1:1|chemical flavor/);
 assert.equal(findSmartSubstitute('buttermilk'),null);
});
test('local tips admit boundaries and do not provide safety or allergy assurances',()=>{
 assert.match(localChefReply('How to deglaze a pan?'),/water or stock/);
 assert.match(localChefReply('Why did my vegetables steam?'),/crowded pan/);
 assert.match(localChefReply('Is old cream safe?'),/cannot assess food safety/);
 assert.doesNotMatch(localChefReply('I have an allergy, can I replace heavy cream?'),/coconut cream/);
 assert.match(localChefReply('Tell a joke'),/built-in cooking tips/);
});
