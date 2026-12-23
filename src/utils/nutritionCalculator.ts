import reference from '../data/nutritionFdc.json';
import { measure } from './pantryCoverage.ts';
export interface NutritionInfo { calories:number;protein:number;carbs:number;fat:number;matched:number;total:number;complete:boolean; }
type NutritionIngredient={name:string;amount:number|string;unit:string};
const normalize=(v:string)=>v.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}%]+/gu,' ').trim().replace(/\s+/g,' ');
const lookup=new Map(reference.foods.flatMap(food=>food.aliases.map(alias=>[normalize(alias),food] as const)));
const empty=()=>({calories:0,protein:0,carbs:0,fat:0,matched:0,total:0,complete:false});
export const nutritionSource={label:reference.source,url:reference.url,foodCount:reference.foods.length};
export function estimateNutrition(ingredients:readonly NutritionIngredient[]):NutritionInfo{
 const out: NutritionInfo=empty();out.total=ingredients?.length??0;
 for(const ingredient of ingredients??[]){
  const food=lookup.get(normalize(ingredient.name??''));
  if(!food)continue;
  const amount=measure(ingredient.amount,ingredient.unit);
  if(!amount)continue;
  const unit=normalize(ingredient.unit);
  let grams=amount.kind==='mass'?amount.base:0;
  if(!grams){
    const portions=food.portions as Record<string,number|undefined>;
    // Only a precise common measure explicitly recorded for that food.
    // No assumed spoon volume, unit size, water-density approximation or
    // default ingredient weight is allowed.
    const known=Object.hasOwn(portions,unit)?portions[unit]:undefined;
    if(typeof known==='number')grams=Number(ingredient.amount)*known;
  }
  if(!Number.isFinite(grams)||grams<=0)continue;
  const factor=grams/100;
  out.calories+=food.per100.calories*factor;out.protein+=food.per100.protein*factor;
  out.carbs+=food.per100.carbs*factor;out.fat+=food.per100.fat*factor;out.matched++;
 }
 out.complete=out.total>0&&out.matched===out.total;
 return out;
}
