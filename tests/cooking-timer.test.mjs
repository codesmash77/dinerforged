import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const code=(await build({entryPoints:['src/utils/cookingTimer.ts'],bundle:true,write:false,format:'esm',platform:'node'})).outputFiles[0].text;
const {beginCookingTimer,cookingSeconds,toggleCookingTimer,saveCookingTimer,readCookingTimer}=await import('data:text/javascript,'+encodeURIComponent(code));
test('cooking timer uses a stable deadline across hidden time, pause, resume and clear',()=>{
 const start=beginCookingTimer(3,1000);
 saveCookingTimer('recipe-a',start);
 assert.equal(cookingSeconds(readCookingTimer('recipe-a'),3000),178);
 assert.equal(readCookingTimer('recipe-b'),null);
 const paused=toggleCookingTimer(start,1456);
 saveCookingTimer('recipe-a',paused);
 assert.equal(cookingSeconds(readCookingTimer('recipe-a'),7000),180);
 const resumed=toggleCookingTimer(paused,7000);
 assert.equal(cookingSeconds(resumed,8500),179);
 assert.equal(cookingSeconds(resumed,999999),0);
 saveCookingTimer('recipe-a',null);
 assert.equal(readCookingTimer('recipe-a'),null);
});
test('keeps only a bounded set of independent recipe timers in this tab',()=>{
 for(let i=0;i<14;i++)saveCookingTimer('recipe'+i,beginCookingTimer(3,0));
 assert.equal(readCookingTimer('recipe0'),null);
 assert.equal(cookingSeconds(readCookingTimer('recipe13'),0),180);
});
