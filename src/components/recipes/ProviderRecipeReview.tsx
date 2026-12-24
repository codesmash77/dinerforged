import React,{useEffect,useId,useState,useRef} from 'react';
import { completeMealReview,formatMealReviewText,initialMealReview,mealUnits,type MealRecipeDraft,type MealReview } from '../../utils/recipeNormalizer';
import { draftSourceVersion,readSessionDraft,writeSessionDraft,clearSessionDraft } from '../../utils/recipeDraftSession';
import { matchesSubmittedReview,hasProviderImportLock } from '../../utils/reviewedRecipeImport';
import type { Recipe } from '../../types';

type SavedReview={version:string;review:MealReview;instance?:string};
export function ProviderRecipeReview({draft,onSave,onClose}:{draft:MealRecipeDraft;onSave:(recipe:Recipe)=>Promise<boolean>;onClose:()=>void}){
 const instance=useRef(crypto.randomUUID()).current,submitting=useRef(false);
 const id=useId(),key='provider:'+draft.id,version=draftSourceVersion(draft);
 const valid=(v:unknown):v is SavedReview=>{
  if(!v||typeof v!=='object')return false;const s=v as SavedReview,r=s.review;
  const num=(a:unknown)=>a===''||typeof a==='number'&&Number.isFinite(a)&&Math.abs(a)<=1e8;
  return s.version===version&&!!r&&num(r.prepTime)&&num(r.cookTime)&&num(r.servings)&&['','Easy','Medium','Hard'].includes(r.difficulty)&&Array.isArray(r.ingredients)&&r.ingredients.length===draft.ingredients.length&&r.ingredients.every((i,n)=>i&&i.id===draft.ingredients[n].id&&num(i.amount)&&(i.unit===''||mealUnits.includes(i.unit)));
 };
 const [review,setReview]=useState(()=>readSessionDraft(key,valid)?.review??initialMealReview(draft));
 const lockAvailable=hasProviderImportLock();
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),[storageWarning,setStorageWarning]=useState(false);
 useEffect(()=>{if(!writeSessionDraft(key,{version,review,instance}))setStorageWarning(true);else setStorageWarning(false);},[key,version,review,instance]);
 const number=(value:string)=>value===''?'':Number(value);
 const field='w-full min-h-[44px] rounded-lg border border-slate-400 bg-white px-2 py-1 dark:border-slate-500 dark:bg-slate-900';
 async function save(e:React.FormEvent){e.preventDefault();if(submitting.current)return;if(!hasProviderImportLock()){setError('This browser cannot safely coordinate recipe imports across tabs. Download your review for manual entry.');return;}setError('');let recipe:Recipe;
  try{recipe=completeMealReview(draft,review);}catch(err){setError(err instanceof Error?err.message:'Complete the review before import.');return;}
  submitting.current=true;setBusy(true);try{if(await onSave(recipe)){const saved=readSessionDraft(key,valid);if(matchesSubmittedReview(saved,{version,instance,review}))clearSessionDraft(key);onClose();}else setError('Could not verify the cookbook save. Your review remains here.');}catch(error){setError(error instanceof Error?error.message:'Could not save this recipe. Your review remains here.');}finally{submitting.current=false;setBusy(false);}
 }
 function downloadReview(){const url=URL.createObjectURL(new Blob([formatMealReviewText(draft,review)],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='diner-recipe-review.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 return <form onSubmit={save} data-diner-update-blocker aria-labelledby={id} className="space-y-3 rounded-xl border border-slate-400 p-3 text-sm dark:border-slate-500">
  <h4 id={id} className="font-bold">Review recipe before import</h4>
  <p>Timing, servings and difficulty are not supplied by TheMealDB. Enter your own confirmed values. Unknown or ambiguous quantities are blank; original provider wording is shown.</p>
  <fieldset disabled={busy} className="grid grid-cols-2 gap-3">
   <label>Prep minutes<input className={field} type="number" min="0" max="2880" step="1" value={review.prepTime} onChange={e=>setReview({...review,prepTime:number(e.target.value)})}/></label>
   <label>Cook minutes<input className={field} type="number" min="0" max="2880" step="1" value={review.cookTime} onChange={e=>setReview({...review,cookTime:number(e.target.value)})}/></label>
   <label>Servings<input className={field} type="number" min="1" max="200" step="1" value={review.servings} onChange={e=>setReview({...review,servings:number(e.target.value)})}/></label>
   <label>Difficulty<select className={field} value={review.difficulty} onChange={e=>setReview({...review,difficulty:e.target.value as MealReview['difficulty']})}><option value="">Choose...</option>{['Easy','Medium','Hard'].map(v=><option key={v}>{v}</option>)}</select></label>
  </fieldset>
  <fieldset disabled={busy} className="space-y-3"><legend className="font-semibold">Confirm quantities</legend>
   {draft.ingredients.map((item,i)=><div key={item.id} className="space-y-1"><p className="font-medium break-words">{item.name}</p><p className="text-xs break-words">Source: {item.sourceMeasure||'Not specified'}</p><div className="grid grid-cols-2 gap-2"><label>Amount<input aria-label={'Amount for '+item.name} className={field} type="number" min="0.000000001" max="100000000" step="any" value={review.ingredients[i].amount} onChange={e=>setReview({...review,ingredients:review.ingredients.map((v,n)=>n===i?{...v,amount:number(e.target.value)}:v)})}/></label><label>Unit<select aria-label={'Unit for '+item.name} className={field} value={review.ingredients[i].unit} onChange={e=>setReview({...review,ingredients:review.ingredients.map((v,n)=>n===i?{...v,unit:e.target.value as MealReview['ingredients'][number]['unit']}:v)})}><option value="">Choose...</option>{mealUnits.map(u=><option key={u} value={u}>{u}</option>)}</select></label></div></div>)}
  </fieldset>
  {!lockAvailable&&<p role="status">Safe cookbook import is unavailable because this browser does not support the required cross-tab lock. Download the review text to copy into a manual recipe; no existing recipe will be changed.</p>}
  {error&&<p role="alert">{error}</p>}{storageWarning&&<p role="status">This review could not be retained locally. Keep this page open until saved.</p>}
  <div className="flex flex-wrap gap-2"><button disabled={busy||!lockAvailable} type="submit" className="min-h-[44px] rounded-lg bg-culinary-500 px-3 text-slate-950 font-bold">Save reviewed recipe</button><button disabled={busy} type="button" onClick={onClose} className="min-h-[44px] rounded-lg border border-slate-400 px-3">Close review</button><button disabled={busy} type="button" onClick={downloadReview} className="min-h-[44px] rounded-lg border border-slate-400 px-3">Download review text</button></div>
 </form>
}
