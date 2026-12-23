import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
const compiler = await build({entryPoints:[fileURLToPath(new URL('../netlify/functions/parse-recipe.ts',import.meta.url))],bundle:true,write:false,format:'esm',platform:'node'});
const parse=(await import('data:text/javascript,'+encodeURIComponent(compiler.outputFiles[0].text))).default;
const event=payload=>new Request('http://local/recipe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
const jpeg='data:image/jpeg;base64,/9j/2Q==';
async function mock(t, callback, fn) {
 const prior=process.env.OPENROUTER_API_KEY;
 process.env.OPENROUTER_API_KEY='fixture';
 t.mock.method(globalThis,'fetch',callback);
 try { await fn() } finally { if(prior===undefined) delete process.env.OPENROUTER_API_KEY; else process.env.OPENROUTER_API_KEY=prior; }
}
const response=recipe=>Response.json({choices:[{message:{content:JSON.stringify(recipe)}}]});
test('dish uses image inference, bounded notes, explicit free routing and estimated source',async t=>{
 const draft={title:'Lentil bowl',cuisine:'International',prepTimeMinutes:10,cookTimeMinutes:20,baseServings:2,difficulty:'Easy',ingredients:[{name:'lentils',amount:1,unit:'cup',category:'Other'}],instructions:['Cook lentils.']};
 await mock(t,async(url,request)=>{
   assert.equal(url,'https://openrouter.ai/api/v1/chat/completions');
   const b=JSON.parse(request.body);assert.equal(b.model,'openrouter/free');assert.deepEqual(b.provider,{data_collection:'deny',max_price:{prompt:0,completion:0,request:0}});
   assert.match(b.messages[0].content,/cannot know hidden ingredients/);assert.match(b.messages[1].content[0].text,/Optional user observations: tomatoes/);assert.equal(b.messages[1].content[1].image_url.url,jpeg);
   return response(draft);
 },async()=>{const r=await parse(event({intent:'plated-dish',imageBase64:jpeg,dishHint:'tomatoes'}));assert.equal(r.status,200);assert.deepEqual(await r.json(),{recipe:draft,source:'estimated-dish'});});
});
test('rejects fake image types, conflicting intent, large notes, or unrelated payload before provider',async t=>{
 const call=t.mock.method(globalThis,'fetch',()=>{throw Error('no provider')});
 for(const payload of [{intent:'plated-dish',rawText:'text'},{intent:'plated-dish',imageBase64:'data:image/png;base64,YWJj'},{intent:'plated-dish',imageBase64:jpeg,dishHint:'a'.repeat(401)},{intent:'unknown',imageBase64:jpeg},{imageBase64:jpeg,dishHint:'unwanted'},{rawText:'foo',imageBase64:jpeg}]){
 assert.ok([400,413].includes((await parse(event(payload))).status));}
 assert.equal(call.mock.callCount(),0);
});
test('spoken transcript returns partial fields unchanged rather than invented amounts and timings',async t=>{
 const draft={title:'Egg breakfast',ingredients:[{name:'eggs',amount:2,unit:'unit',category:'Other'},{name:'milk',amount:null,unit:null,category:'Other'}],instructions:['Whisk eggs and milk.'],prepTimeMinutes:null,cookTimeMinutes:null,baseServings:null};
 await mock(t,async(_,request)=>{const b=JSON.parse(request.body);assert.match(b.messages[0].content,/speech transcript/);assert.match(b.messages[0].content,/never invent missing facts/);assert.match(b.messages[1].content,/two eggs and some milk/);return response(draft);},async()=>{const r=await parse(event({rawText:'I use two eggs and some milk. Whisk eggs and milk.'}));assert.equal(r.status,200);assert.deepEqual((await r.json()).recipe,draft);});
});
test('recognizable partial recipe accepted but empty inference rejected',async t=>{
 let n=0;await mock(t,async()=>response(n++===0?{ingredients:[{name:'rice',amount:2,unit:'cup'}]}:{}),async()=>{const a=await parse(event({rawText:'two cups of rice'}));assert.equal(a.status,200);const b=await parse(event({intent:'plated-dish',imageBase64:jpeg}));assert.equal(b.status,422);});
});
