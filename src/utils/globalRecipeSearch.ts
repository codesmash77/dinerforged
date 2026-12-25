import { searchMealRecipes, normalizeMealSearchQuery, type MealSearchResult } from './mealExplorer';
import type { MealRecipeDraft } from './recipeNormalizer';

export const RECIPE_SOURCES=['mealdb','forkue','wikibooks','open-corpus'] as const;
export type RecipeSource=typeof RECIPE_SOURCES[number];
export const SOURCE_LABELS:Record<RecipeSource,string>={mealdb:'TheMealDB',forkue:'Forkue',wikibooks:'Wikibooks Cookbook','open-corpus':'Open Recipe Corpus'};
export type SearchMode='dish'|'ingredients';
export type SourceStatus={source:RecipeSource,status:'complete'|'partial'|'unavailable',count:number,limited:boolean};
type ReferenceSource=Exclude<RecipeSource,'mealdb'>;
export type CorpusCredit={title:string,credit:string,revisionUrl:string|null,historyUrl:string,sourceLicense:string,sourceLicenseUrl:string|null,changes:string,translated:boolean,recordUrl:string,basedOn:string|null};
export type ReferenceResult={id:string,source:ReferenceSource,title:string,url:string,cuisine:string|null,category:string|null,minutes:number|null,matchedIngredients:string[]|null,historyUrl?:string,corpusCredit?:CorpusCredit};
export type DiscoveryResult={recipes:MealRecipeDraft[],references:ReferenceResult[],sources:SourceStatus[]};
type Fetcher=(url:string,init?:RequestInit)=>Promise<Response>;
type Row=Record<string,unknown>;
const row=(v:unknown):v is Row=>typeof v==='object'&&v!==null&&!Array.isArray(v);
const clean=(v:unknown,n=160)=>typeof v==='string'&&v.length<=n?v.trim():'';
const positive=(v:unknown,n:number)=>typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<=n?v:null;
const abortError=()=>new DOMException('Search cancelled','AbortError');
const MAX_BYTES=1024*1024,MAX_RESULTS=24;
function safeSourceLink(v:unknown,kind:'page'|'revision'|'history',site?:string):string|null{
 if(typeof v!=='string'||v.length>1300)return null;
 try{const u=new URL(v);
  if(u.protocol!=='https:'||u.username||u.password||u.port||!['pl.wikibooks.org','en.wikibooks.org','pl.wikisource.org','en.wikisource.org'].includes(u.hostname)||(site&&u.origin!==site))return null;
  if(kind==='page')return u.pathname.startsWith('/wiki/')&&!u.search?u.href:null;
  if(u.pathname!=='/w/index.php'||u.hash)return null;
  if(kind==='revision')return /^\d{1,14}$/.test(u.searchParams.get('oldid')||'')&&Array.from(u.searchParams.keys()).length===1?u.href:null;
  return /^\d{1,14}$/.test(u.searchParams.get('curid')||'')&&u.searchParams.get('action')==='history'&&Array.from(u.searchParams.keys()).length===2?u.href:null;
 }catch{return null}
}
function corpusItem(item:Row):ReferenceResult|null{
 const id=clean(item.id,40),title=clean(item.name,300),a=item.attribution;
 if(!/^(plwb|enwb|plws):\d{1,12}$/.test(id)||!title||!row(a)||item.lang!=='en'||typeof item.machine_translated!=='boolean'||a.machine_translated!==item.machine_translated)return null;
 const url=safeSourceLink(a.url,'page'),originalTitle=clean(a.title,300),credit=clean(a.credit,500),changes=clean(a.changes,800);
 if(!url||!originalTitle||!credit||!changes||a.license!=='CC-BY-SA-4.0'||a.license_url!=='https://creativecommons.org/licenses/by-sa/4.0/')return null;
 const site=new URL(url).origin,revisionUrl=safeSourceLink(a.revision_url,'revision',site),historyUrl=safeSourceLink(a.history_url,'history',site);
 const location=id.split(':');const expectedSite=location[0]==='plwb'?'https://pl.wikibooks.org':location[0]==='enwb'?'https://en.wikibooks.org':'https://pl.wikisource.org';
 const expectedSource=location[0]==='plwb'?'pl-wikibooks':location[0]==='enwb'?'en-wikibooks':'pl-wikisource';
 if(site!==expectedSite||a.source!==expectedSource||!historyUrl||!revisionUrl||new URL(historyUrl).searchParams.get('curid')!==location[1]||String(a.revision)!==new URL(revisionUrl).searchParams.get('oldid'))return null; // Only display records with complete, verifiable credit links.
 const sourceLicense=a.source_license==='CC-BY-SA-4.0'&&a.source_license_url==='https://creativecommons.org/licenses/by-sa/4.0/'?'CC BY-SA 4.0':a.source_license==='public-domain'&&a.source_license_url===null?'Public domain':'';
 if(!sourceLicense)return null;
 let basedOn:string|null=null;
 if(sourceLicense==='Public domain'){
  if(!row(a.based_on))return null;
  const book=clean(a.based_on.book,300),author=clean(a.based_on.author,200),year=clean(a.based_on.year,20);
  if(!book||!author||!year)return null;
  basedOn=book+' — '+author+' ('+year+')';
 }
 const recordUrl='https://recipes.airon.app/v1/recipes/'+id+'?lang=en';
 if(item.url!==recordUrl)return null;
 return {id:'open-corpus-'+id,source:'open-corpus',title,url,cuisine:clean(item.cuisine,100)||null,category:clean(item.category,100)||null,minutes:row(item.time_min)?positive(item.time_min.total,10080):null,
  matchedIngredients:Array.isArray(item.ingredient_names)&&item.ingredient_names.length<=100?item.ingredient_names.map(v=>clean(v,150)).filter(Boolean):null,
  corpusCredit:{title:originalTitle,credit,changes,historyUrl,revisionUrl,sourceLicense,sourceLicenseUrl:sourceLicense==='Public domain'?null:'https://creativecommons.org/licenses/by-sa/4.0/',translated:item.machine_translated,recordUrl,basedOn}};
}
type LinkBatch={references:ReferenceResult[],status:SourceStatus['status'],limited:boolean};
type CacheEntry={until:number,batch:LinkBatch};
// Memory-only short cache / cooldown. No private cookbook or query persistence.
export function createDiscoverySearch(fetcher:Fetcher=fetch){
 const cache=new Map<string,CacheEntry>();
 const cooldown=new Map<string,number>();
 async function getJSON(url:string,signal:AbortSignal,source:ReferenceSource):Promise<unknown>{
  if(signal.aborted)throw abortError();
  const controller=new AbortController();
  let reject!: (reason:Error)=>void;
  const expired=new Promise<never>((_,r)=>{reject=r});
  const cancel=()=>{controller.abort();reject(abortError())};
  signal.addEventListener('abort',cancel,{once:true});
  const timer=setTimeout(()=>{controller.abort();reject(Error('Reference lookup timed out'))},4500);
  try{return await Promise.race([expired,(async()=>{
   const res=await fetcher(url,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',...(source==='wikibooks'?{headers:{'Api-User-Agent':'DinerForged/2.0 (https://dinerforged.netlify.app/)'}}:{})});
   if(controller.signal.aborted){void res.body?.cancel().catch(()=>{});throw abortError()}
   if(!res.ok){void res.body?.cancel().catch(()=>{}); if(res.status===429){const seconds=Number(res.headers.get('Retry-After')||'30');cooldown.set(source,Date.now()+Math.min(3600,Math.max(30,Number.isFinite(seconds)?seconds:30))*1000)}throw Error('Reference provider unavailable')}
   const length=res.headers.get('content-length');
   if(!res.body||(length!==null&&(!/^\d+$/.test(length)||Number(length)>MAX_BYTES))){void res.body?.cancel().catch(()=>{});throw Error('Reference response too large')}
   const reader=res.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let total=0,output='',complete=false;
   const stop=()=>{void reader.cancel().catch(()=>{})};
   controller.signal.addEventListener('abort',stop,{once:true});
   try{
    while(true){
     if(controller.signal.aborted)throw abortError();
     const part=await reader.read();if(part.done)break;
     total+=part.value.byteLength;if(total>MAX_BYTES)throw Error('Reference response too large');
     output+=decoder.decode(part.value,{stream:true});
    }
    if(controller.signal.aborted)throw abortError();
    const parsed:unknown=JSON.parse(output+decoder.decode());complete=true;return parsed;
   }finally{controller.signal.removeEventListener('abort',stop);if(!complete)stop();try{reader.releaseLock()}catch{/* cancelled */}}
  })()])}finally{clearTimeout(timer);signal.removeEventListener('abort',cancel)}
 }
 async function refs(source:ReferenceSource,query:string,mode:SearchMode,signal:AbortSignal):Promise<LinkBatch>{
  const key=JSON.stringify([source,query,mode]),now=Date.now(),cached=cache.get(key);
  if(signal.aborted)throw abortError();
  if(cached&&cached.until>now)return cached.batch;
  if((cooldown.get(source)||0)>now)return {references:[],status:'unavailable',limited:false};
  // Bound fair-use bursts even if a user repeatedly clicks different queries;
  // normal search submission remains explicit, one call per selected source.
  cooldown.set(source,now+1500);
  try{
   const isIngredients=mode==='ingredients';
   const corpusIngredients=query.split(',').map(v=>v.trim()).filter(Boolean);
   if(source==='open-corpus'&&isIngredients&&(!corpusIngredients.length||corpusIngredients.length>10||corpusIngredients.some(v=>v.length>60)))throw Error('Ingredient terms too long');
   const endpoint=source==='forkue'
    ? 'https://forkue.com/api/'+(isIngredients?'find.php?have=':'recipe.php?q=')+encodeURIComponent(query)
    : source==='open-corpus'?'https://recipes.airon.app/v1/recipes?'+new URLSearchParams({lang:'en',limit:'24',...(isIngredients?{ingredients:corpusIngredients.join(',')}:{q:query})})
    : 'https://en.wikibooks.org/w/api.php?'+new URLSearchParams({action:'query',list:'search',srnamespace:'102',srlimit:'24',srprop:'',format:'json',formatversion:'2',origin:'*',srsearch:query});
   const data=await getJSON(endpoint,signal,source);
   if(!row(data))throw Error('Invalid reference result');
   const items=source==='forkue'?data.recipes:source==='open-corpus'?data.results:row(data.query)?data.query.search:undefined;
   if(!Array.isArray(items))throw Error('Invalid reference listing');
   const references:ReferenceResult[]=[],seen=new Set<string>();let malformed=false;
   for(const item of items.slice(0,MAX_RESULTS)){
    if(!row(item)){malformed=true;continue}
    let entry:ReferenceResult|null=null;
    if(source==='forkue'){
      const title=clean(item.name,300),rawUrl=clean(item.url,500);
      // Reject arbitrary URLs, redirects or embedded credentials without following them.
      const match=rawUrl.match(/^https:\/\/forkue\.com\/recipe\/([a-z0-9-]{1,150})\/$/);
      if(title&&match){
       const matched=isIngredients&&Array.isArray(item.you_have)&&item.you_have.length<=60
        ?item.you_have.map(v=>clean(v,100)).filter(Boolean):null;
       entry={id:'forkue-'+match[1],source,title,url:rawUrl,cuisine:clean(item.cuisine,100)||null,category:clean(item.course,100)||null,minutes:positive(item.minutes,10080),matchedIngredients:matched};
      }
    }else if(source==='open-corpus'){
     entry=corpusItem(item);
    }else{
     const title=clean(item.title,300),pageid=positive(item.pageid,1e12);
     if(item.ns===102&&title.startsWith('Cookbook:')&&title.length>9&&pageid!==null&&pageid>0){
       const page='https://en.wikibooks.org/wiki/'+encodeURIComponent(title.replace(/ /g,'_'));
       entry={id:'wikibooks-'+pageid,source,title:title.slice(9),url:page,cuisine:null,category:null,minutes:null,matchedIngredients:null,historyUrl:'https://en.wikibooks.org/w/index.php?curid='+pageid+'&action=history'};
     }
    }
    if(!entry){malformed=true;continue}
    if(seen.has(entry.id))continue;
    seen.add(entry.id);references.push(entry);
   }
   const batch:LinkBatch={references,status:malformed?(references.length?'partial':'unavailable'):'complete',limited:items.length>=MAX_RESULTS||row(data.continue)||(source==='open-corpus'&&typeof data.next_cursor==='string'&&!!data.next_cursor)};
   if(batch.status==='complete'){
    if(cache.size>=24)cache.delete(cache.keys().next().value!);
    cache.set(key,{until:Date.now()+300000,batch});
   }
   return batch;
  }catch(error){if(signal.aborted)throw abortError();return {references:[],status:'unavailable',limited:false}}
 }
 return async function discover(rawQuery:string,selected:RecipeSource[],mode:SearchMode,signal:AbortSignal):Promise<DiscoveryResult>{
  const query=normalizeMealSearchQuery(rawQuery),chosen=RECIPE_SOURCES.filter(s=>selected.includes(s));
  if(signal.aborted)throw abortError();
  if(!query||!chosen.length)return {recipes:[],references:[],sources:[]};
  const tasks=await Promise.all(chosen.map(async source=>{
   if(source==='mealdb'){
    let meal:MealSearchResult;
    try{meal=await searchMealRecipes(query,{signal,fetcher})}catch{if(signal.aborted)throw abortError();meal={recipes:[],status:'unavailable',limited:false}}
    return {recipes:meal.recipes,references:[] as ReferenceResult[],summary:{source,status:meal.status,count:meal.recipes.length,limited:meal.limited} as SourceStatus};
   }
   const result=await refs(source,query,mode,signal);
   return {recipes:[] as MealRecipeDraft[],references:result.references,summary:{source,status:result.status,count:result.references.length,limited:result.limited} as SourceStatus};
  }));
  if(signal.aborted)throw abortError();
  return {recipes:tasks.flatMap(t=>t.recipes),references:tasks.flatMap(t=>t.references),sources:tasks.map(t=>t.summary)};
 }
}
export const discoverRecipes=createDiscoverySearch();
export type DiscoveryItem={kind:'recipe',source:'mealdb',id:string,title:string,cuisine:string|null,category:string|null,minutes:null,ingredients:string[],recipe:MealRecipeDraft}|{kind:'reference',source:ReferenceSource,id:string,title:string,cuisine:string|null,category:string|null,minutes:number|null,ingredients:string[]|null,reference:ReferenceResult};
export function discoveryItems(result:DiscoveryResult|null):DiscoveryItem[]{
 if(!result)return [];
 return [...result.recipes.map(recipe=>({kind:'recipe' as const,source:'mealdb' as const,id:recipe.id,title:recipe.title,cuisine:recipe.cuisine==='Not specified'?null:recipe.cuisine,category:recipe.culturalContext.startsWith('Provider category: ')?recipe.culturalContext.slice(19):null,minutes:null,ingredients:recipe.ingredients.map(i=>i.name),recipe})),...result.references.map(reference=>({kind:'reference' as const,source:reference.source,id:reference.id,title:reference.title,cuisine:reference.cuisine,category:reference.category,minutes:reference.minutes,ingredients:reference.matchedIngredients,reference}))];
}
export type DiscoveryFilters={source:RecipeSource|'all',cuisine:string,category:string,include:string,access:'all'|'review'|'imported'|'reference',maxMinutes:string,sort:'provider'|'title'|'time'};
export const INITIAL_DISCOVERY_FILTERS:DiscoveryFilters={source:'all',cuisine:'',category:'',include:'',access:'all',maxMinutes:'',sort:'provider'};
export const filterOptions=(items:DiscoveryItem[],key:'cuisine'|'category')=>Array.from(new Map(items.map(i=>i[key]).filter((v):v is string=>!!v).reverse().map(v=>[v.toLowerCase(),v])).values()).sort((a,b)=>a.localeCompare(b));
export function filterDiscoveryItems(items:DiscoveryItem[],filters:DiscoveryFilters,imported:ReadonlySet<string>):DiscoveryItem[]{
 const ingredients=filters.include.toLowerCase().split(',').map(t=>t.trim()).filter(Boolean).slice(0,10);
 const results=items.filter(i=>(filters.source==='all'||i.source===filters.source)&&(!filters.cuisine||i.cuisine?.toLowerCase()===filters.cuisine.toLowerCase())&&(!filters.category||i.category?.toLowerCase()===filters.category.toLowerCase())
  &&(!ingredients.length||(i.ingredients!==null&&ingredients.every(w=>i.ingredients!.some(ingredient=>ingredient.toLowerCase().includes(w)))))
  &&(!filters.maxMinutes||(i.minutes!==null&&i.minutes<=Number(filters.maxMinutes)))
  &&(filters.access==='all'||filters.access==='reference'&&i.kind==='reference'||filters.access==='imported'&&i.kind==='recipe'&&imported.has(i.id)||filters.access==='review'&&i.kind==='recipe'&&!imported.has(i.id)));
 if(filters.sort==='title')return results.sort((a,b)=>a.title.localeCompare(b.title));
 if(filters.sort==='time')return results.sort((a,b)=>(a.minutes??Infinity)-(b.minutes??Infinity));
 return results;
}
