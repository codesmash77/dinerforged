import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

async function handler(name) {
  const entry = fileURLToPath(new URL('../netlify/functions/' + name + '.ts', import.meta.url));
  const compiler = await build({ entryPoints:[entry], bundle:true, write:false, format:'esm', platform:'node' });
  return (await import('data:text/javascript,' + encodeURIComponent(compiler.outputFiles[0].text))).default;
}
const parse = await handler('parse-recipe');
const chef = await handler('ai-chef');
const event = (body, method = 'POST', headers = {}) => new Request('http://local/recipe', {
  method,
  ...(method === 'POST' ? { body:typeof body === 'string' ? body : JSON.stringify(body) } : {}),
  headers: { 'Content-Type':'application/json', ...headers },
});

async function mocked(testContext, handlerUnderTest, payload, response) {
  testContext.mock.method(globalThis,'fetch', async (url, request) => {
    assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions');
    assert.equal(JSON.parse(request.body).model,'openrouter/free');
    assert.equal(request.headers.Authorization,'Bearer fixture');
    assert.ok(request.signal);
    return response;
  });
  const prior = process.env.OPENROUTER_API_KEY;
  process.env.OPENROUTER_API_KEY = 'fixture';
  try { return await handlerUnderTest(event(payload)); }
  finally { if (prior===undefined) delete process.env.OPENROUTER_API_KEY; else process.env.OPENROUTER_API_KEY=prior; }
}

test('recipe service rejects malformed, double, oversized or unsafe input without calling provider', async t => {
  const f=t.mock.method(globalThis,'fetch',()=>{throw Error('no provider call expected')});
  assert.equal((await parse(event('not-json'))).status,400);
  assert.equal((await parse(event({imageBase64:'data:image/png;base64,YWJj',rawText:'demo'}))).status,400);
  assert.equal((await parse(event({imageBase64:'https://example.com/image.png'}))).status,400);
  assert.equal((await parse(event({rawText:'a'.repeat(12_001)}))).status,413);
  assert.equal((await parse(event({},'GET'))).status,405);
  assert.equal(f.mock.callCount(),0);
});

test('recipe service returns a validated draft for normal fenced JSON', async t => {
  const draft={title:'Demo lentils',ingredients:[{name:'lentils',amount:1,unit:'cup'}],instructions:['Rinse the lentils.']};
  const response=Response.json({choices:[{message:{content:'```json\n'+JSON.stringify(draft)+'\n```'}}]});
  const out=await mocked(t,parse,{rawText:'demo recipe'},response);
  assert.equal(out.status,200);
  assert.deepEqual(await out.json(),{recipe:draft});
});

test('upstream throttling is explicit and does not expose provider errors', async t => {
  const response=Response.json({error:{message:'untrusted provider detail'}},{status:429});
  const out=await mocked(t,parse,{rawText:'rice'},response);
  assert.equal(out.status,429);
  assert.doesNotMatch(await out.text(),/provider detail/);
});

test('AI Chef returns 502 for an empty reply so the UI can switch to local guidance', async t => {
  const out=await mocked(t,chef,{prompt:'How do I store rice?'},Response.json({choices:[{message:{content:''}}]}));
  assert.equal(out.status,502);
  assert.equal((await chef(event({prompt:'  '}))).status,400);
});

test('strict JSON boundaries reject unrelated browser requests without an upstream call', async t => {
  const f=t.mock.method(globalThis,'fetch',()=>{throw Error('no provider call expected')});
  assert.equal((await chef(event({prompt:'A sample question'},'POST',{'Sec-Fetch-Site':'cross-site'}))).status,403);
  assert.equal((await chef(event({prompt:'A sample question'},'POST',{'Content-Type':'text/plain'}))).status,415);
  assert.equal((await chef(event({prompt:'a'.repeat(24_001)}))).status,413);
  assert.equal(f.mock.callCount(),0);
});

test('structured recipes do not depend on the AI provider',async t=>{
  const f=t.mock.method(globalThis,'fetch',()=>{throw Error('no provider call expected')});
  const out=await parse(event({rawText:'Demo lentils\nIngredients:\n- 1½ cups lentils\n- 2 cloves garlic\nDirections:\n1. Rinse the lentils.\n2. Cook with the garlic.'}));
  assert.equal(out.status,200);
  const data=await out.json();
  assert.equal(data.source,'structured-text');
  assert.deepEqual(data.recipe.ingredients.map(ingredient=>[ingredient.name,ingredient.amount,ingredient.unit]),[['lentils',1.5,'cup'],['garlic',2,'clove']]);
  assert.deepEqual(data.recipe.instructions,['Rinse the lentils.','Cook with the garlic.']);
  assert.equal(f.mock.callCount(),0);
});
test('Chef safety reference bypasses upstream entirely',async t=>{
  const f=t.mock.method(globalThis,'fetch',()=>{throw Error('no upstream')});
  for (const prompt of ['Is mayo left out overnight safe?', 'What can I use with a peanut allergy?']) {
    const out=await chef(event({prompt})); assert.equal(out.status,200);
    const body=await out.json();assert.equal(body.source,'safety-reference');
    assert.match(body.reply,/cannot assess food safety/);
  }
  assert.equal(f.mock.callCount(),0);
});
test('Chef routes only explicit free models and sends structured, context-sensitive prompt',async t=>{
  const oldModel=process.env.DINER_CHEF_MODEL,oldKey=process.env.OPENROUTER_API_KEY;
  process.env.OPENROUTER_API_KEY='fixture';
  const models=['google/gemma-4-31b-it:free','openai/gpt-oss-120b:free'];
  const f=t.mock.method(globalThis,'fetch',async(url,request)=>{
    assert.equal(url,'https://openrouter.ai/api/v1/chat/completions');
    const body=JSON.parse(request.body);
    assert.equal(body.model,process.env.DINER_CHEF_MODEL);
    assert.deepEqual(body.provider,{data_collection:'deny',max_price:{prompt:0,completion:0,request:0}});
    assert.match(body.messages[0].content,/valid GFM table/);
    assert.match(body.messages[0].content,/¾ cup whole milk \+ ¼ cup melted unsalted butter/);
    assert.equal(body.messages[1].content,'Heavy cream substitute');
    return Response.json({choices:[{message:{content:'**Cooking only:** use the approximation.'}}]});
  });
  try {
    for(const model of models){process.env.DINER_CHEF_MODEL=model;assert.equal((await chef(event({prompt:'Heavy cream substitute'}))).status,200)}
    process.env.DINER_CHEF_MODEL='openai/gpt-oss-120b';
    assert.equal((await chef(event({prompt:'Heavy cream substitute'}))).status,503);
    assert.equal(f.mock.callCount(),2);
  } finally {
    if(oldModel===undefined) delete process.env.DINER_CHEF_MODEL;else process.env.DINER_CHEF_MODEL=oldModel;
    if(oldKey===undefined) delete process.env.OPENROUTER_API_KEY;else process.env.OPENROUTER_API_KEY=oldKey;
  }
});
