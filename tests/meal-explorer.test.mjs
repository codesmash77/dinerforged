import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';import {fileURLToPath} from 'node:url';
const built=await build({entryPoints:[fileURLToPath(new URL('../src/utils/mealExplorer.ts',import.meta.url))],bundle:true,write:false,format:'esm',platform:'node'});const {searchMealRecipes,MEAL_SEARCH_LIMITS,normalizeMealSearchQuery}=await import('data:text/javascript,'+encodeURIComponent(built.outputFiles[0].text));
const valid=(id,name='Synthetic meal')=>({idMeal:String(id),strMeal:name,strArea:'Test',strCategory:'Test',strInstructions:'Step 1: Stir water.\nStep 2: Serve.',strIngredient1:'Water',strMeasure1:'1 cup',strMealThumb:'https://www.themealdb.com/images/media/meals/example.jpg'});
const reply=meals=>new Response(JSON.stringify({meals}),{status:200,headers:{'Content-Type':'application/json'}});
const status=n=>new Response('',{status:n});
function mocked(handlers){let urls=[],opts=[];return {urls,opts,fetcher:async(url,init)=>{urls.push(url);opts.push(init);let u=new URL(url);assert.equal(u.origin,'https://www.themealdb.com');let key=u.pathname.split('/').at(-1);let action=handlers[key];if(!action)throw Error('Unexpected endpoint '+key);return typeof action==='function'?action(u,init):action;}};}
test('name search with sufficient valid results makes one bounded provider request only',async()=>{
 let m=mocked({'search.php':reply([valid(1),valid(2),valid(3),valid(3)])});
 let r=await searchMealRecipes('  Curry  ',m);assert.equal(r.status,'complete');assert.equal(r.recipes.length,3);assert.equal(m.urls.length,1);assert.match(m.urls[0],/s=curry$/);assert.deepEqual(m.opts.map(o=>[o.credentials,o.referrerPolicy,o.redirect]),[['omit','no-referrer','error']]);assert.equal(r.recipes[0].imageUrl,'https://www.themealdb.com/images/media/meals/example.jpg');
});
test('two valid empty endpoints distinguish genuine empty from malformed/offline unavailable',async()=>{
 let empty=await searchMealRecipes('none',mocked({'search.php':reply(null),'filter.php':reply([])}));assert.deepEqual(empty,{recipes:[],status:'complete',limited:false});
 let failed=await searchMealRecipes('none',mocked({'search.php':status(503),'filter.php':reply([])}));assert.equal(failed.status,'unavailable');assert.equal(failed.recipes.length,0);
 let malformed=await searchMealRecipes('none',mocked({'search.php':new Response('{"wrong":[]}' ),'filter.php':new Response('bad')}));assert.equal(malformed.status,'unavailable');
});
test('ingredient fallback survives name outage and partial detail failure, retains valid exact order',async()=>{
 let m=mocked({'search.php':status(503),'filter.php':reply([{idMeal:'1'},{idMeal:'2'},{idMeal:'3'}]),'lookup.php':u=>u.searchParams.get('i')==='2'?status(502):reply([valid(u.searchParams.get('i'))])});
 let r=await searchMealRecipes('palak',m);assert.equal(r.status,'partial');assert.deepEqual(r.recipes.map(x=>x.id),['mealdb-1','mealdb-3']);assert.ok(m.urls.some(x=>x.endsWith('i=spinach')));assert.equal(m.urls.length,5);
});
test('valid named recipes survive ingredient lookup outage and malformed entries; no wrong-ID or unsafe redirect details',async()=>{
 let names=[valid(1),{...valid(2),strMeal:[]},{idMeal:'bad'}];let m=mocked({'search.php':reply(names),'filter.php':reply([{idMeal:'1'},{idMeal:'//evil.test/?'},{idMeal:'3'}]),'lookup.php':()=>reply([valid(99)])});
 let r=await searchMealRecipes('x',m);assert.equal(r.status,'partial');assert.deepEqual(r.recipes.map(x=>x.id),['mealdb-1']);assert.equal(m.urls.filter(x=>x.includes('lookup')).length,1);assert.ok(m.urls.every(x=>!x.includes('evil')));
});
test('duplicates, large list and request budget: at most six details, two concurrently, no uncontrolled retry',async()=>{
 let active=0,high=0,m=mocked({'search.php':reply([valid(1)]),'filter.php':reply(Array.from({length:100},(_,i)=>({idMeal:String(i%20+1)}))),'lookup.php':async u=>{active++;high=Math.max(high,active);await new Promise(r=>setTimeout(r,5));active--;return reply([valid(u.searchParams.get('i'))]);}});
 let r=await searchMealRecipes('x',m);assert.equal(r.status,'complete');assert.equal(r.limited,true);assert.equal(m.urls.length,2+MEAL_SEARCH_LIMITS.details);assert.equal(high,2);assert.equal(new Set(r.recipes.map(x=>x.id)).size,7);
});
test('per-request and total timeout settle even if mocked fetch ignores AbortSignal; preserve named partial',async()=>{
 let m=mocked({'search.php':reply([valid(1)]),'filter.php':()=>new Promise(()=>{})});let start=Date.now(),r=await searchMealRecipes('x',{...m,requestMs:40,totalMs:70});assert.equal(r.status,'partial');assert.equal(r.recipes.length,1);assert.ok(Date.now()-start<500);assert.equal(m.opts[1].signal.aborted,true);
 let n=mocked({'search.php':()=>new Promise(()=>{}),'filter.php':()=>{throw Error('Total deadline must not start another fetch');}});r=await searchMealRecipes('x',{...n,totalMs:35,requestMs:300});assert.equal(r.status,'unavailable');assert.equal(n.urls.length,1);
});
test('explicit query cancellation propagates and starts no stale fallback; no real external calls',async()=>{
 let m=mocked({'search.php':()=>new Promise(()=>{}),'filter.php':()=>{throw Error('Cancelled fallback forbidden');}}),controller=new AbortController();
 let pending=searchMealRecipes('x',{...m,signal:controller.signal});controller.abort();await assert.rejects(pending,e=>e.name==='AbortError');assert.ok(m.urls.length<=1);
});
test('bounded bytes, malformed or unsafe recipe records never auto-import a fake recipe',async()=>{
 const big=new Response('{"meals":[]}',{headers:{'content-length':String(MEAL_SEARCH_LIMITS.bytes+1)}});
 let m=mocked({'search.php':big,'filter.php':reply([{}])});let r=await searchMealRecipes('x',m);assert.equal(r.status,'unavailable');assert.equal(r.recipes.length,0);
 let m2=mocked({'search.php':reply([{...valid(1),strIngredient1:null},{...valid(2),strInstructions:'Step 1:'},{...valid(3),strMealThumb:'https://untrusted.example/private.jpg'}]),'filter.php':reply(null)});
 r=await searchMealRecipes('x',m2);assert.equal(r.status,'partial');assert.deepEqual(r.recipes.map(x=>[x.id,x.imageUrl]),[['mealdb-3','/recipe-cover-fallback.svg']]);assert.equal(normalizeMealSearchQuery('   '),'');
});

test('all unsuccessful streams are cancelled without retry, including invalid UTF8 and HTTP/length rejection',async()=>{
 for(const kind of ['utf8','status','length']){
  let cancelled=0;
  const stream=new ReadableStream({start(c){c.enqueue(new Uint8Array([0xc0,0xaf]));},cancel(){cancelled++;}});
  const bad=new Response(stream,{status:kind==='status'?503:200,headers:kind==='length'?{'content-length':String(MEAL_SEARCH_LIMITS.bytes+1)}:{}});
  const m=mocked({'search.php':bad,'filter.php':reply(null)});
  const r=await searchMealRecipes('sample',m);assert.equal(r.status,'unavailable');assert.equal(cancelled,1,kind);assert.equal(m.urls.length,2);
 }
});

test('timeout cancels an open body, and late response after abort cannot retain an unread stream',async()=>{
 let live=0,late=0;
 const open=new Response(new ReadableStream({start(c){c.enqueue(new TextEncoder().encode('{'));},cancel(){live++;}}));
 let m=mocked({'search.php':open,'filter.php':reply(null)});
 assert.equal((await searchMealRecipes('x',{...m,requestMs:20,totalMs:100})).status,'unavailable');assert.equal(live,1);
 let n=mocked({'search.php':()=>new Promise(resolve=>setTimeout(()=>resolve(new Response(new ReadableStream({cancel(){late++;}}))),60)),'filter.php':reply(null)});
 assert.equal((await searchMealRecipes('x',{...n,requestMs:20,totalMs:100})).status,'unavailable');
 await new Promise(r=>setTimeout(r,80));assert.equal(late,1);
});
