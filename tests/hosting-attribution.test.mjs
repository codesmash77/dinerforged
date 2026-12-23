import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {webcrypto,createHash} from 'node:crypto';
import vm from 'node:vm';
import {DINER_NETLIFY_NOTE} from '../scripts/netlify-attribution.mjs';

const anchor='<meta charset="UTF-8" />\n';
const html='<!DOCTYPE html>\n<html lang="en"><head>\n'+anchor+'<title>DinerForged</title></head><body>Trusted build</body></html>';
const expected='sha256-'+createHash('sha256').update(html).digest('base64');
const worker=readFileSync(new URL('../scripts/cohort-worker.js',import.meta.url),'utf8')
 .replace('__DINER_BRIDGE_ID__','"0000000000000000"').replace('__DINER_SHELL__','["/index.html"]').replace('__DINER_INTEGRITY__',JSON.stringify({'/index.html':expected})).replace('__DINER_NETLIFY_NOTE__',JSON.stringify(DINER_NETLIFY_NOTE))+'\nexports.verifiedPage=verifiedPage;';
async function verify(body){
 const exports={};
 const FixtureRequest=class extends Request{constructor(path,options){super(new URL(path,'https://fixture.invalid'),options)}};
 vm.runInNewContext(worker,{exports,Request:FixtureRequest,Response,URL,TextEncoder,TextDecoder,btoa,crypto:webcrypto,self:{addEventListener(){},location:{origin:'https://fixture.invalid'}},
  fetch:async request=>{assert.equal(request.url,'https://fixture.invalid/index.html');return new Response(body,{headers:{'Content-Type':'text/html; charset=utf-8'}});}});
 return exports.verifiedPage();
}
test('browser-only pinned hosting comment and unmodified raw document both verify',async()=>{
 for(const body of [html,html.replace(anchor,anchor+DINER_NETLIFY_NOTE)]){
  const response=await verify(body);assert.equal(await response.text(),body);
 }
});
test('only the exact once-at-anchor note is normalized and content remains digest protected',async()=>{
 for(const body of [
  html.replace(anchor,anchor+DINER_NETLIFY_NOTE.replace('free','edited')),
  html.replace(anchor,anchor+DINER_NETLIFY_NOTE+DINER_NETLIFY_NOTE),
  html.replace('</head>',DINER_NETLIFY_NOTE+'</head>'),
  html.replace(anchor,anchor+DINER_NETLIFY_NOTE).replace('Trusted build','Altered build'),
  html.replace('Trusted build','Altered build')
 ])await assert.rejects(verify(body),/HTML integrity check failed/);
});
