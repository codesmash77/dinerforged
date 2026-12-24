import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const b=await build({entryPoints:['src/utils/footerResize.ts'],bundle:true,write:false,format:'esm',platform:'node'});
const {sameFooterViewport,atScrollableEnd}=await import('data:text/javascript,'+encodeURIComponent(b.outputFiles[0].text));
test('only a scrollable page within 6 px of the true end is pinned',()=>{
 assert.equal(atScrollableEnd(400,1200,800),true);assert.equal(atScrollableEnd(394,1200,800),true);assert.equal(atScrollableEnd(393,1200,800),false);assert.equal(atScrollableEnd(0,800,800),false);assert.equal(atScrollableEnd(NaN,1200,800),false);
});
test('both viewport dimensions and embedded footer width trigger precise resize comparison',()=>{
 const r={width:662,height:1120,containerWidth:662};assert.equal(sameFooterViewport(r,{...r}),true);assert.equal(sameFooterViewport(r,{...r,width:660}),false);assert.equal(sameFooterViewport(r,{...r,height:900}),false);assert.equal(sameFooterViewport(r,{...r,containerWidth:500}),false);
});
