import test from 'node:test';import assert from 'node:assert/strict';import {recipePage,RECIPE_PAGE_SIZE,isRecipePageIndex} from '../src/utils/recipePagination.ts';
test('2500 synthetic recipe IDs available across fixed bounded pages, no truncation or mutation',()=>{
 const a=Array.from({length:2500},(_,i)=>({id:'synthetic-'+i,title:'Recipe '+i}));const initial=structuredClone(a),seen=[];let last;
 for(let p=0;p<Math.ceil(a.length/RECIPE_PAGE_SIZE);p++){last=recipePage(a,p);assert.ok(last.items.length<=36);assert.equal(last.page,p);seen.push(...last.items);}
 assert.deepEqual(seen,a);assert.deepEqual(a,initial);assert.deepEqual([last.start,last.end,last.total,last.count],[2485,2500,2500,70]);
});
test('filter and delete last-page clamping retain all existing records and identity',()=>{
 const a=Array.from({length:74},(_,i)=>({id:i}));
 let last=recipePage(a,2);assert.deepEqual(last.items.map(t=>t.id),[72,73]);let removed=a.filter(t=>t.id<72);last=recipePage(removed,2);assert.equal(last.page,1);assert.equal(last.items.at(-1).id,71);assert.deepEqual(recipePage(a.filter(t=>t.id===73),99).items,[a[73]]);
 assert.deepEqual(recipePage([],3),{items:[],page:0,count:1,total:0,start:0,end:0});
 for(let q of [null,NaN,-1,1.5,'2',1000001]){assert.equal(isRecipePageIndex(q),false);assert.equal(recipePage(a,q).page,0);}
});
