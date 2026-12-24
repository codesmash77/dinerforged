import type {Recipe} from '../types';
type Result='saved'|'exists'|'blocked'|'unsupported';
export const hasProviderImportLock=()=>typeof navigator!=='undefined'&&typeof navigator.locks?.request==='function';
type Actions={hasLock:()=>boolean;canEdit:()=>boolean;flush:()=>Promise<boolean>;addIfAbsent:(recipe:Recipe)=>'added'|'exists'|'blocked';readRaw:()=>string|null};
/** Flush queued writes, then let the synchronous store insert check re-read
 * its current array. Cross-tab write serialization/guard remain authoritative.
 * Never clear a review merely because some other recipe shares its ID. */
export async function importReviewedRecipe(recipe:Recipe,actions:Actions):Promise<Result>{
 try{
  if(!actions.hasLock())return 'unsupported';
  if(!actions.canEdit()||!await actions.flush()||!actions.canEdit())return 'blocked';
  if(!actions.hasLock())return 'unsupported';
  const added=actions.addIfAbsent(recipe);
  if(added!=='added')return added;
  if(!await actions.flush()||!actions.canEdit())return 'blocked';
  const raw=actions.readRaw();if(raw===null)return 'blocked';
  const parsed=JSON.parse(raw),records=parsed?.state?.customRecipes;
  if(!Array.isArray(records))return 'blocked';
  const matching=records.filter(item=>item?.id===recipe.id);
  // Canonical property order follows the just-serialized local snapshot. A
  // different same-ID record is a conflict, never success.
  return matching.length===1&&JSON.stringify(matching[0])===JSON.stringify(recipe)?'saved':'blocked';
 }catch{return 'blocked';}
}

export function closeMatchingReview<T extends {token:string}>(current:T|null,token:string):T|null{return current?.token===token?null:current;}
export function matchesSubmittedReview(saved:{version:string;instance?:string;review:unknown}|null,submitted:{version:string;instance:string;review:unknown}):boolean{return saved?.instance===submitted.instance&&saved.version===submitted.version&&JSON.stringify(saved.review)===JSON.stringify(submitted.review);}
