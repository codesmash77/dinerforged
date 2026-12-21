import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

async function handler(name) {
  const entry = fileURLToPath(new URL('../netlify/functions/' + name + '.ts', import.meta.url));
  const compiler = await build({ entryPoints:[entry], bundle:true, write:false, format:'esm', platform:'node' });
  return (await import('data:text/javascript,' + encodeURIComponent(compiler.outputFiles[0].text))).handler;
}
const parse = await handler('parse-recipe');
const chef = await handler('ai-chef');
const event = (body, httpMethod = 'POST') => ({ body:JSON.stringify(body), httpMethod });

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
  assert.equal((await parse({httpMethod:'POST',body:'not-json'})).statusCode,400);
  assert.equal((await parse(event({imageBase64:'data:image/png;base64,YWJj',rawText:'demo'}))).statusCode,400);
  assert.equal((await parse(event({imageBase64:'https://example.com/image.png'}))).statusCode,400);
  assert.equal((await parse(event({rawText:'a'.repeat(12_001)}))).statusCode,413);
  assert.equal((await parse(event({},'GET'))).statusCode,405);
  assert.equal(f.mock.callCount(),0);
});

test('recipe service returns a validated draft for normal fenced JSON', async t => {
  const draft={title:'Demo lentils',ingredients:[{name:'lentils',amount:1,unit:'cup'}],instructions:['Rinse the lentils.']};
  const response=Response.json({choices:[{message:{content:'```json\n'+JSON.stringify(draft)+'\n```'}}]});
  const out=await mocked(t,parse,{rawText:'demo recipe'},response);
  assert.equal(out.statusCode,200);
  assert.deepEqual(JSON.parse(out.body),{recipe:draft});
});

test('upstream throttling is explicit and does not expose provider errors', async t => {
  const response=Response.json({error:{message:'untrusted provider detail'}},{status:429});
  const out=await mocked(t,parse,{rawText:'rice'},response);
  assert.equal(out.statusCode,429);
  assert.doesNotMatch(out.body,/provider detail/);
});

test('AI Chef returns 502 for an empty reply so the UI can switch to local guidance', async t => {
  const out=await mocked(t,chef,{prompt:'How do I store rice?'},Response.json({choices:[{message:{content:''}}]}));
  assert.equal(out.statusCode,502);
  assert.equal((await chef(event({prompt:'  '}))).statusCode,400);
});
