import type { Ingredient } from '../types';
const STORAGE = 'dinerforged-cooking-prep-v1';
const MAX_SESSIONS=12;
type PrepEntry={key:string;checked:string[]};
export function prepKey(recipeId:string,servings:number,ingredients:Ingredient[]) {
  // Include actual ingredient values, so an edited recipe or different portions
  // do not accidentally inherit checked-off quantities from an earlier session.
  return JSON.stringify([recipeId,servings,ingredients.map(({id,name,amount,unit})=>[id,name,amount,unit])]);
}
function read(storage:Pick<Storage,'getItem'>):PrepEntry[]{
 try{
  const raw=storage.getItem(STORAGE);
  if(!raw||raw.length>512_000)return [];
  const values=JSON.parse(raw);
  if(!Array.isArray(values))return [];
  return values.filter((v):v is PrepEntry=>!!v&&typeof v.key==='string'&&v.key.length<40_000&&Array.isArray(v.checked)&&v.checked.length<=400&&v.checked.every((id:unknown)=>typeof id==='string'&&id.length<=512)).slice(-MAX_SESSIONS);
 }catch{return [];}
}
export function readCookingPrep(storage:Pick<Storage,'getItem'>,key:string,ids:string[]) {
 const entry=read(storage).find(v=>v.key===key);
 return ids.filter(id=>entry?.checked.includes(id));
}
export function saveCookingPrep(storage:Pick<Storage,'getItem'|'setItem'>,key:string,checked:string[]) {
 try{
  if(key.length>=40_000)return false;
  const entries=read(storage).filter(v=>v.key!==key);
  if(checked.length)entries.push({key,checked:[...new Set(checked)].slice(0,400)});
  storage.setItem(STORAGE,JSON.stringify(entries.slice(-MAX_SESSIONS)));return true;
 }catch{return false;}
}
const STEP_STORAGE='dinerforged-cooking-step-v1';
export function readCookingStep(key:string,count:number,storage?:Pick<Storage,'getItem'>):number{
 try{const raw=(storage??sessionStorage).getItem(STEP_STORAGE);if(!raw||raw.length>12000)return 0;const data=JSON.parse(raw);if(!Array.isArray(data))return 0;const entry=data.find(v=>Array.isArray(v)&&v[0]===key);return Number.isInteger(entry?.[1])&&entry[1]>=0&&entry[1]<count?entry[1]:0;}catch{return 0;}
}
export function saveCookingStep(key:string,step:number,storage?:Pick<Storage,'getItem'|'setItem'>){
 try{const target=storage??sessionStorage;let entries:unknown[]=JSON.parse(target.getItem(STEP_STORAGE)||'[]');if(!Array.isArray(entries))entries=[];entries=entries.filter(v=>Array.isArray(v)&&v[0]!==key&&typeof v[0]==='string'&&Number.isInteger(v[1])).slice(-11);entries.push([key,step]);target.setItem(STEP_STORAGE,JSON.stringify(entries));}catch{/* tab memory fallback */}
}
