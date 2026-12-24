import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const built=await build({entryPoints:['src/utils/contextNavigation.ts'],bundle:true,write:false,format:'esm',platform:'node'});
const {chooseNavigationSide,chooseCompactNavigationSide,intersects}=await import('data:text/javascript,'+encodeURIComponent(built.outputFiles[0].text));
const left={left:12,right:56,top:550,bottom:646},right={left:334,right:378,top:550,bottom:646};
test('safe floating controls default left, move from dragged timer, hide when both occupied',()=>{
 assert.equal(chooseNavigationSide(left,right,[]),'left');
 assert.equal(chooseNavigationSide(left,right,[{left:10,right:60,top:580,bottom:624}]),'right');
 assert.equal(chooseNavigationSide(left,right,[{left:2,right:386,top:530,bottom:680}]),'hidden');
 assert.equal(chooseNavigationSide(left,right,[{left:320,right:380,top:550,bottom:646}]),'left');
});
test('timer spacing includes an 8px safety gap but ignores fully separate obstacles',()=>{
 assert.equal(intersects(left,{left:64,right:108,top:560,bottom:600}),false);
 assert.equal(intersects(left,{left:63,right:108,top:560,bottom:600}),true);
 assert.equal(chooseNavigationSide(left,right,[{left:0,right:390,top:100,bottom:500}]),'left');
});

test('collapsed default mobile timer gets an adjacent page-position cluster; desktop and moved/expanded timer use safe fallbacks',()=>{
 const left={left:12,right:56,top:550,bottom:646},right={left:334,right:378,top:550,bottom:646},cluster={left:280,right:324,top:550,bottom:646};
 const timer={left:334,right:378,top:602,bottom:646};
 assert.equal(chooseCompactNavigationSide(left,right,cluster,timer,true),'cluster-right');
 assert.equal(chooseCompactNavigationSide(left,right,cluster,timer,false),'left');
 assert.equal(chooseCompactNavigationSide(left,right,cluster,{left:10,right:54,top:602,bottom:646},true),'right');
 assert.equal(chooseCompactNavigationSide(left,right,cluster,{left:100,right:378,top:500,bottom:646},true),'left');
 assert.equal(chooseCompactNavigationSide(left,right,cluster,{left:326,right:370,top:602,bottom:646},true),'left');
 assert.equal(chooseCompactNavigationSide(left,right,{left:4,right:48,top:550,bottom:646},timer,true),'left');
});
