import { normalizeMealDbRecipe, type MealRecipeDraft } from './recipeNormalizer';
import { recipeCover } from './recipeCover';

/** Local, bounded search over the existing MealDB endpoints. No retries, no
 * account/cloud state, no automatic query-on-typing. A failed endpoint never
 * masquerades as an authoritative empty search result. */
const BASE='https://www.themealdb.com/api/json/v1/1/';
export const MEAL_SEARCH_LIMITS=Object.freeze({query:120,bytes:2*1024*1024,names:48,details:6,parallel:2,totalMs:10000,requestMs:4500});
const ingredientAliases:Readonly<Record<string,string>>=Object.freeze({palak:'spinach'});
type Row=Record<string,unknown>;
type FetchLike=(input:string,init?:RequestInit)=>Promise<Response>;
type Options={signal?:AbortSignal,fetcher?:FetchLike,requestMs?:number,totalMs?:number};
export type MealSearchResult={recipes:MealRecipeDraft[],status:'complete'|'partial'|'unavailable',limited:boolean};
const object=(value:unknown):value is Row=>typeof value==='object'&&value!==null&&!Array.isArray(value);
const validId=(value:unknown):value is string=>typeof value==='string'&&/^\d{1,12}$/.test(value);
const clean=(value:unknown,max:number)=>typeof value==='string'&&value.length<=max?value.trim():'';
const abortError=()=>new DOMException('Search cancelled','AbortError');
export const normalizeMealSearchQuery=(query:string)=>query.trim().toLowerCase().slice(0,MEAL_SEARCH_LIMITS.query);
function mealRows(value:unknown):unknown[]{
 if(!object(value)||!Object.hasOwn(value,'meals'))throw Error('Invalid MealDB response');
 if(value.meals===null)return [];
 if(!Array.isArray(value.meals))throw Error('Invalid MealDB recipe list');
 return value.meals;
}
function validatedRecipe(value:unknown,expected?:string):MealRecipeDraft|null{
 if(!object(value)||!validId(value.idMeal)||(expected!==undefined&&value.idMeal!==expected))return null;
 const title=clean(value.strMeal,300),instructions=clean(value.strInstructions,20000);
 if(!title||!instructions)return null;
 const meal:Row={idMeal:value.idMeal,strMeal:title,strInstructions:instructions,
  strArea:clean(value.strArea,100),strCategory:clean(value.strCategory,100),strMealThumb:recipeCover(clean(value.strMealThumb,2048))};
 for(let i=1;i<=20;i++){
  const key='strIngredient'+i,measure='strMeasure'+i;
  if(value[key]!=null&&(!['string'].includes(typeof value[key])||(value[key] as string).length>300))return null;
  if(value[measure]!=null&&(!['string'].includes(typeof value[measure])||(value[measure] as string).length>300))return null;
  meal[key]=clean(value[key],300);meal[measure]=clean(value[measure],300);
 }
 try{
  const recipe=normalizeMealDbRecipe(meal);
  if(!recipe.ingredients.length||!recipe.instructions.length||recipe.instructions.length>400||recipe.instructions.some(step=>step.text.length>12000))return null;
  return recipe;
 }catch{return null;}
}
async function responseJSON(response:Response,signal:AbortSignal):Promise<unknown>{
 if(signal.aborted){void response.body?.cancel().catch(()=>{});throw abortError();}
 if(!response.ok){void response.body?.cancel().catch(()=>{});throw Error('MealDB HTTP error');}
 const length=response.headers.get('content-length');
 if(length&&(!/^\d+$/.test(length)||Number(length)>MEAL_SEARCH_LIMITS.bytes)){void response.body?.cancel().catch(()=>{});throw Error('MealDB response too large');}
 if(!response.body)throw Error('Missing MealDB body');
 const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let size=0,value='',complete=false;
 const cancelReader=()=>{void reader.cancel().catch(()=>{});};
 signal.addEventListener('abort',cancelReader,{once:true});
 try{
  while(true){
   if(signal.aborted)throw abortError();
   const {value:chunk,done}=await reader.read();if(done)break;
   size+=chunk.byteLength;if(size>MEAL_SEARCH_LIMITS.bytes)throw Error('MealDB response too large');
   value+=decoder.decode(chunk,{stream:true});
  }
  if(signal.aborted)throw abortError();value+=decoder.decode();const parsed=JSON.parse(value);complete=true;return parsed;
 }finally{
  // Cancel/read abort are best effort; release the stream lock even on malformed content.
  signal.removeEventListener('abort',cancelReader);
  if(!complete)cancelReader();
  try{reader.releaseLock();}catch{/* browser may already have aborted the stream */}
 }
}
async function request(path:string,outer:AbortSignal,fetcher:FetchLike,timeout:number){
 if(outer.aborted)throw abortError();
 const controller=new AbortController();
 let timer:ReturnType<typeof setTimeout>|undefined;
 let reject:((error:Error)=>void)|undefined;
 const expired=new Promise<never>((_,r)=>{reject=r;});
 const cancel=()=>{controller.abort();reject?.(abortError());};
 outer.addEventListener('abort',cancel,{once:true});
 timer=setTimeout(()=>{controller.abort();reject?.(Error('MealDB request timed out'));},timeout);
 try{
  const data=await Promise.race([
   Promise.resolve().then(async()=>{if(controller.signal.aborted)throw abortError();return responseJSON(await fetcher(BASE+path,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store'}),controller.signal);}),
   expired,
  ]);
  return mealRows(data);
 }finally{clearTimeout(timer);outer.removeEventListener('abort',cancel);}
}
export async function searchMealRecipes(query:string,{signal,fetcher=fetch,requestMs=MEAL_SEARCH_LIMITS.requestMs,totalMs=MEAL_SEARCH_LIMITS.totalMs}:Options={}):Promise<MealSearchResult>{
 const term=normalizeMealSearchQuery(query);if(!term)return {recipes:[],status:'complete',limited:false};
 if(signal?.aborted)throw abortError();
 const outer=new AbortController(),cancel=()=>outer.abort();signal?.addEventListener('abort',cancel,{once:true});
 const bounded=(value:number,max:number)=>Number.isFinite(value)?Math.max(1,Math.min(value,max)):max;
 const deadline=setTimeout(cancel,bounded(totalMs,MEAL_SEARCH_LIMITS.totalMs)),perRequest=bounded(requestMs,MEAL_SEARCH_LIMITS.requestMs);
 const recipes:MealRecipeDraft[]=[],seen=new Set<string>();let failed=false,limited=false;
 const add=(raw:unknown,expected?:string)=>{
  const item=validatedRecipe(raw,expected);
  if(!item){failed=true;return;}
  if(seen.has(item.id))return;
  seen.add(item.id);recipes.push(item);
 };
 const get=async(path:string)=>{try{return await request(path,outer.signal,fetcher,perRequest);}catch{failed=true;return null;}};
 try{
  const named=await get('search.php?s='+encodeURIComponent(term));
  if(named){if(named.length>MEAL_SEARCH_LIMITS.names)limited=true;named.slice(0,MEAL_SEARCH_LIMITS.names).forEach(x=>add(x));}
  if(!outer.signal.aborted&&recipes.length<3){
   const ingredient=Object.hasOwn(ingredientAliases,term)?ingredientAliases[term]:term;
   const listed=await get('filter.php?i='+encodeURIComponent(ingredient));
   if(listed){
    const ids:string[]=[],unique=new Set<string>();
    // The body itself is byte-bounded. Scan a bounded number of entries,
    // deduplicate and request only a few unseen details.
    if(listed.length>MEAL_SEARCH_LIMITS.names)limited=true;
    for(const row of listed.slice(0,MEAL_SEARCH_LIMITS.names)){
     if(!object(row)||!validId(row.idMeal)){failed=true;continue;}
     if(unique.has(row.idMeal)||seen.has('mealdb-'+row.idMeal))continue;
     unique.add(row.idMeal);if(ids.length<MEAL_SEARCH_LIMITS.details)ids.push(row.idMeal);else limited=true;
    }
    for(let i=0;i<ids.length&&!outer.signal.aborted;i+=MEAL_SEARCH_LIMITS.parallel){
     const batch=ids.slice(i,i+MEAL_SEARCH_LIMITS.parallel);
     const found=await Promise.all(batch.map(id=>get('lookup.php?i='+id)));
     for(let j=0;j<batch.length;j++){
      const rows=found[j];if(!rows||rows.length!==1){failed=true;continue;}
      add(rows[0],batch[j]);
     }
    }
   }
  }
  // Only the UI's explicit cancellation may suppress a result; a total
  // deadline retains valid partial data and reports an incomplete lookup.
  if(signal?.aborted)throw abortError();
  if(outer.signal.aborted)failed=true;
  return {recipes,status:failed?(recipes.length?'partial':'unavailable'):'complete',limited};
 }finally{clearTimeout(deadline);signal?.removeEventListener('abort',cancel);}
}
