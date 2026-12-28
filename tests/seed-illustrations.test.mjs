import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {recipeCover,recipeOfflineCover,fallbackRecipeCover} from '../src/utils/recipeCover.ts';
const source=readFileSync(new URL('../src/data/recipes.ts',import.meta.url),'utf8');
const seeds=[...source.matchAll(/id: '(recipe-\d+)',[\s\S]*?imageUrl: '([^']+)'/g)];
test('seven seed image pairs remain exact and have seven distinct original bounded fallback illustrations',()=>{
 assert.equal(seeds.length,7);const hashes=new Set();
 for (const [,id,url] of seeds) {
  const local=recipeOfflineCover(id,url);assert.equal(recipeCover(url),url);assert.equal(local,'/seed-illustrations/'+id+'.svg');
  const svg=readFileSync(new URL('../public'+local,import.meta.url),'utf8');assert(svg.startsWith('<svg'));assert(svg.length<10000);assert(!/<(?:image|script|foreignObject)|https:\/\/(?!www\.w3\.org)/i.test(svg));
  hashes.add(createHash('sha256').update(svg).digest('hex'));
  assert.equal(recipeOfflineCover(id,url,true),'/recipe-cover-fallback.svg');
  assert.equal(recipeOfflineCover(id,'data:image/png;base64,AAAA'),'/recipe-cover-fallback.svg');
  assert.equal(recipeOfflineCover(id+'x',url),'/recipe-cover-fallback.svg');
 }
 assert.equal(hashes.size,7);
});
test('fallback changes only image DOM and cannot load arbitrary URLs from DOM',()=>{
 const [,id,url]=seeds[0];const make=(path)=>({src:url,dataset:{offlineCover:path},getAttribute(){return this.src}});
 const img=make(recipeOfflineCover(id,url));fallbackRecipeCover({currentTarget:img});assert.equal(img.src,'/seed-illustrations/'+id+'.svg');assert.equal(img.dataset.fallbackRendered,'true');
 fallbackRecipeCover({currentTarget:img});assert.equal(img.src,'/recipe-cover-fallback.svg');assert.equal(img.dataset.fallbackRendered,undefined);
 fallbackRecipeCover({currentTarget:img});assert.equal(img.src,'/recipe-cover-fallback.svg');
 const arbitrary=make('https://example.invalid/private');fallbackRecipeCover({currentTarget:arbitrary});assert.equal(arbitrary.src,'/recipe-cover-fallback.svg');
});
