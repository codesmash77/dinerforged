import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
const built=await build({entryPoints:[fileURLToPath(new URL('../src/utils/globalRecipeSearch.ts',import.meta.url))],bundle:true,write:false,format:'esm',platform:'node'});
const {createDiscoverySearch,discoveryItems,filterDiscoveryItems,filterOptions,INITIAL_DISCOVERY_FILTERS}=await import('data:text/javascript,'+encodeURIComponent(built.outputFiles[0].text));
const json=x=>new Response(JSON.stringify(x),{headers:{'Content-Type':'application/json'}});
const meal=(id,title='Fixture dish')=>({idMeal:String(id),strMeal:title,strArea:'Indian',strCategory:'Dinner',strInstructions:'Stir water.',strIngredient1:'Garlic',strMeasure1:'1 clove'});
const fork=(slug='sample',name='Sample reference')=>({name,url:'https://forkue.com/recipe/'+slug+'/',minutes:30,cuisine:'Indian',course:'Dinner',you_have:['Garlic','Rice']});
const wiki={ns:102,pageid:1234,title:'Cookbook:Reference dish',snippet:'<img onerror=alert(1)>'};
function fixtures({mealRows=[meal(1),meal(2),meal(3)],forkRows=[fork()],wikiRows=[wiki]}={}){
 const calls=[];
 const fetcher=async (url,init)=>{calls.push({url,init});
  const u=new URL(url);
  if(u.hostname==='www.themealdb.com')return json({meals:mealRows});
  if(u.hostname==='forkue.com')return json({recipes:forkRows});
  if(u.hostname==='en.wikibooks.org')return json({query:{search:wikiRows}});
  throw Error('Unexpected host');
 };
 return {calls,fetcher};
}
const signal=()=>new AbortController().signal;
test('selected external sources use documented bounded endpoints, privacy opts and no HTML or external image imports',async()=>{
 const mock=fixtures(),discover=createDiscoverySearch(mock.fetcher);
 const result=await discover(' Garlic & Rice ',['mealdb','forkue','wikibooks'],'ingredients',signal());
 assert.deepEqual(result.sources.map(s=>[s.source,s.status,s.count]),[['mealdb','complete',3],['forkue','complete',1],['wikibooks','complete',1]]);
 for(const call of mock.calls){assert.equal(call.init.credentials,'omit');assert.equal(call.init.referrerPolicy,'no-referrer');assert.equal(call.init.redirect,'error')}
 const forkCall=new URL(mock.calls.find(c=>c.url.includes('forkue.com')).url);assert.equal(forkCall.pathname,'/api/find.php');assert.equal(forkCall.searchParams.get('have'),'garlic & rice');
 const wikiCall=mock.calls.find(c=>c.url.includes('wikibooks.org'));assert.equal(new URL(wikiCall.url).searchParams.get('srnamespace'),'102');assert.equal(new URL(wikiCall.url).searchParams.get('origin'),'*');assert.match(wikiCall.init.headers['Api-User-Agent'],/DinerForged/);
 assert.equal(result.references[1].url,'https://en.wikibooks.org/wiki/Cookbook%3AReference_dish');assert.equal(result.references[1].historyUrl,'https://en.wikibooks.org/w/index.php?curid=1234&action=history');
 assert.ok(!JSON.stringify(result.references).includes('onerror'));
});
test('reference URLs allow only fixed provider recipe paths and namespace; unknown values remain absent',async()=>{
 const mock=fixtures({forkRows:[fork(),{...fork('bad'),url:'https://forkue.com.evil.test/recipe/sample/'},{...fork('bad2'),url:'https://forkue.com@evil.test/recipe/sample/'},{...fork('bad3'),url:'https://forkue.com/recipe/sample/?private=yes'},{...fork('unknown'),minutes:'30',cuisine:null,course:''},fork()],wikiRows:[wiki,{...wiki,pageid:12,ns:0},{...wiki,pageid:123,title:'Other:Page'}]});
 const result=await createDiscoverySearch(mock.fetcher)('rice',['forkue','wikibooks'],'dish',signal());
 assert.deepEqual(result.sources.map(s=>[s.status,s.count]),[['partial',2],['partial',1]]);
 const unknown=result.references.find(r=>r.id==='forkue-unknown');assert.deepEqual([unknown.minutes,unknown.cuisine,unknown.category,unknown.matchedIngredients],[null,null,null,null]);
 assert.equal(mock.calls.length,2);
});
test('reference provider failure remains independent from successful source and complete empty results',async()=>{
 const discover=createDiscoverySearch(async url=>url.includes('forkue.com')?new Response('',{status:503}):json({query:{search:[]}}));
 const r=await discover('rice',['forkue','wikibooks'],'dish',signal());
 assert.deepEqual(r.sources.map(s=>s.status),['unavailable','complete']);assert.equal(r.references.length,0);
});
test('successful searches are cached in memory; new queries respect fair-use cooldown and 429 retry',async()=>{
 const mock=fixtures(),discover=createDiscoverySearch(mock.fetcher);
 await discover('sample',['forkue'],'dish',signal());await discover('sample',['forkue'],'dish',signal());
 assert.equal(mock.calls.length,1);
 assert.equal((await discover('other',['forkue'],'dish',signal())).sources[0].status,'unavailable');
 assert.equal(mock.calls.length,1);
 let requests=0;const d=createDiscoverySearch(async()=>{requests++;return new Response('',{status:429,headers:{'Retry-After':'30'}})});
 await d('sample',['forkue'],'dish',signal());await d('different',['forkue'],'dish',signal());assert.equal(requests,1);
});
test('only selected source calls; no query means no request; cancellation does not allow stale results',async()=>{
 const mock=fixtures(),discover=createDiscoverySearch(mock.fetcher);
 assert.deepEqual(await discover(' ',['forkue'],'dish',signal()),{recipes:[],references:[],sources:[]});
 assert.deepEqual(await discover('sample',[],'dish',signal()),{recipes:[],references:[],sources:[]});
 await discover('sample',['forkue'],'dish',signal());assert.equal(mock.calls.length,1);assert.ok(mock.calls[0].url.includes('recipe.php?q=sample'));
 const ctl=new AbortController(),d=createDiscoverySearch(()=>new Promise(()=>{}));
 const pending=d('sample',['forkue'],'dish',ctl.signal);ctl.abort();await assert.rejects(pending,e=>e.name==='AbortError');
});
test('bounded body, rejected content, malformed lists and capped result sets do not invent data',async()=>{
 const oversize=createDiscoverySearch(async()=>new Response('{"recipes":[]}',{headers:{'content-length':String(1024*1024+1)}}));
 assert.equal((await oversize('rice',['forkue'],'dish',signal())).sources[0].status,'unavailable');
 const huge=fixtures({forkRows:Array.from({length:40},(_,i)=>fork('f-'+i))});let r=await createDiscoverySearch(huge.fetcher)('rice',['forkue'],'dish',signal());
 assert.equal(r.references.length,24);assert.equal(r.sources[0].limited,true);
 const invalid=createDiscoverySearch(async()=>json({unexpected:[]}));r=await invalid('rice',['forkue'],'dish',signal());assert.equal(r.sources[0].status,'unavailable');
});
test('source-aware filters combine known fields, time, local imported status, references, ingredients and sort',async()=>{
 const mock=fixtures({mealRows:[meal(1,'Z fixture'),meal(2,'A fixture'),meal(3,'B fixture')],forkRows:[fork('sample','C link')],wikiRows:[wiki]});
 const result=await createDiscoverySearch(mock.fetcher)('rice',['mealdb','forkue','wikibooks'],'ingredients',signal()),items=discoveryItems(result),imported=new Set(['mealdb-1']);
 assert.deepEqual(filterOptions(items,'category'),['Dinner']);assert.deepEqual(filterOptions(items,'cuisine'),['Indian']);
 const get=(f)=>filterDiscoveryItems(items,{...INITIAL_DISCOVERY_FILTERS,...f},imported).map(i=>i.id);
 assert.deepEqual(get({access:'imported'}),['mealdb-1']);assert.deepEqual(get({access:'review'}),['mealdb-2','mealdb-3']);
 assert.deepEqual(get({source:'forkue',maxMinutes:'30',include:'garlic, rice'}),['forkue-sample']);
 assert.deepEqual(get({maxMinutes:'15'}),[]);assert.deepEqual(get({cuisine:'Indian',category:'Dinner'}),['mealdb-1','mealdb-2','mealdb-3','forkue-sample']);
 assert.deepEqual(get({include:'rice'}),['forkue-sample']);assert.deepEqual(get({sort:'title'}).slice(0,3),['mealdb-2','mealdb-3','forkue-sample']);
 assert.equal(get({access:'reference',sort:'time'})[0],'forkue-sample');
});
const corpus={
 id:'plwb:1234',url:'https://recipes.airon.app/v1/recipes/plwb:1234?lang=en',lang:'en',name:'Synthetic Corpus reference',machine_translated:true,cuisine:'indian',category:'dinner',time_min:{total:35},
 ingredient_names:['Garlic','Rice'],attribution:{title:'Original fixture',source:'pl-wikibooks',url:'https://pl.wikibooks.org/wiki/Original_fixture',revision:44,revision_url:'https://pl.wikibooks.org/w/index.php?oldid=44',history_url:'https://pl.wikibooks.org/w/index.php?curid=1234&action=history',credit:'Synthetic author credit',source_license:'CC-BY-SA-4.0',source_license_url:'https://creativecommons.org/licenses/by-sa/4.0/',license:'CC-BY-SA-4.0',license_url:'https://creativecommons.org/licenses/by-sa/4.0/',changes:'Edited for clarity; machine-translated from pl',machine_translated:true}
};
test('Open Recipe Corpus exact source contract, verified attribution, no copied method or image and known ingredients',async()=>{
 const calls=[];const d=createDiscoverySearch(async(url,init)=>{calls.push(url);assert.equal(init.credentials,'omit');return json({results:[{...corpus,photo:{url:'https://unrelated.invalid/photo'},steps:['do not copy']}],next_cursor:'next'})});
 const r=await d('garlic,rice',['open-corpus'],'ingredients',signal());
 assert.equal(r.sources[0].status,'complete');assert.equal(r.sources[0].limited,true);assert.equal(r.references.length,1);
 const u=new URL(calls[0]);assert.equal(u.origin,'https://recipes.airon.app');assert.equal(u.pathname,'/v1/recipes');assert.equal(u.searchParams.get('ingredients'),'garlic,rice');assert.equal(u.searchParams.get('limit'),'24');assert.equal(u.searchParams.get('lang'),'en');
 const item=r.references[0];assert.deepEqual(item.matchedIngredients,['Garlic','Rice']);assert.equal(item.corpusCredit.credit,'Synthetic author credit');assert.equal(item.corpusCredit.translated,true);assert.equal(item.corpusCredit.historyUrl,corpus.attribution.history_url);assert.equal(item.corpusCredit.revisionUrl,corpus.attribution.revision_url);assert.equal(item.corpusCredit.recordUrl,corpus.url);
 assert.ok(!JSON.stringify(item).includes('do not copy'));assert.ok(!JSON.stringify(item).includes('unrelated.invalid'));
 const list=discoveryItems(r);assert.equal(filterDiscoveryItems(list,{...INITIAL_DISCOVERY_FILTERS,cuisine:'Indian',category:'Dinner',maxMinutes:'45',include:'garlic,rice'},new Set()).length,1);
});
test('Corpus rejects wrong origin, incomplete attribution, unsafe revisions/history, wrong ID and missing translation disclosure',async()=>{
 const variants=[
  {...corpus,attribution:{...corpus.attribution,history_url:'https://evil.invalid/w/index.php?curid=1234&action=history'}},
  {...corpus,attribution:{...corpus.attribution,history_url:'https://pl.wikibooks.org/w/index.php?curid=999&action=history'}},
  {...corpus,attribution:{...corpus.attribution,revision_url:'https://pl.wikibooks.org/w/index.php?oldid=999'}},
  {...corpus,attribution:{...corpus.attribution,credit:''}},
  {...corpus,attribution:{...corpus.attribution,license:'other'}},
  {...corpus,machine_translated:false},
  {...corpus,id:'x:1234'},
  {...corpus,url:'https://evil.invalid/api'}
 ];
 const r=await createDiscoverySearch(async()=>json({results:[corpus,...variants],next_cursor:null}))('rice',['open-corpus'],'dish',signal());
 assert.equal(r.sources[0].status,'partial');assert.equal(r.references.length,1);
});
test('Public-domain Corpus record carries book/author/year and share-alike structured version attribution',async()=>{
 const entry={...corpus,id:'plws:1234',url:'https://recipes.airon.app/v1/recipes/plws:1234?lang=en',attribution:{...corpus.attribution,source:'pl-wikisource',url:'https://pl.wikisource.org/wiki/Original_fixture',revision_url:'https://pl.wikisource.org/w/index.php?oldid=44',history_url:'https://pl.wikisource.org/w/index.php?curid=1234&action=history',source_license:'public-domain',source_license_url:null,based_on:{book:'Fixture book',author:'Fixture author',year:'1900'}}};
 const r=await createDiscoverySearch(async()=>json({results:[entry],next_cursor:null}))('dish',['open-corpus'],'dish',signal());
 assert.equal(r.references[0].corpusCredit.basedOn,'Fixture book — Fixture author (1900)');assert.equal(r.references[0].corpusCredit.sourceLicenseUrl,null);
});
test('four sources can run in one explicitly submitted search with separate completion summaries',async()=>{
 const mock=fixtures(),calls=[];
 const d=createDiscoverySearch(async(url,init)=>{calls.push(url);if(url.includes('recipes.airon.app'))return json({results:[corpus],next_cursor:null});return mock.fetcher(url,init)});
 const result=await d('garlic',['mealdb','forkue','wikibooks','open-corpus'],'dish',signal());
 assert.deepEqual(result.sources.map(s=>[s.source,s.status,s.count]),[['mealdb','complete',3],['forkue','complete',1],['wikibooks','complete',1],['open-corpus','complete',1]]);
 assert.equal(calls.length,4);
 assert.equal(result.references.length,3);
 assert.deepEqual(filterOptions(discoveryItems(result),'cuisine'),['Indian']);
});
