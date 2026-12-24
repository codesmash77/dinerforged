import { readVerifiedMealMeasure, splitMealInstructions } from './mealMeasure';
import type { Recipe, Ingredient, InstructionStep, MeasurementUnit } from '../types';
import { validateManualRecipeDraft } from './manualRecipeDraft';

export type ProviderIngredient=Ingredient & {sourceMeasure:string};
export type MealRecipeDraft=Omit<Recipe,'prepTimeMinutes'|'cookTimeMinutes'|'baseServings'|'difficulty'|'ingredients'> & {
  ingredients:ProviderIngredient[];
};
export type MealReview={prepTime:number|'';cookTime:number|'';servings:number|'';difficulty:Recipe['difficulty']|'';ingredients:{id:string;amount:number|'';unit:MeasurementUnit|''}[]};
export const mealUnits:MeasurementUnit[]=['unit','g','kg','oz','lb','ml','l','tsp','tbsp','cup','fl oz','pt','qt','gal','pcs','pinch','dash','clove','slice','piece','can','package'];
export function normalizeMealDbRecipe(meal: Record<string,unknown>): MealRecipeDraft {
  const parsedIngredients: ProviderIngredient[]=[];
  for(let i=1;i<=20;i++){
    const name=meal['strIngredient'+i],measure=meal['strMeasure'+i];
    if(typeof name!=='string'||!name.trim())continue;
    const sourceMeasure=typeof measure==='string'?measure.trim():'';
    const parsed=readVerifiedMealMeasure(sourceMeasure);
    parsedIngredients.push({id:'ing-'+meal.idMeal+'-'+i,name:name.trim(),amount:parsed?.amount??'',unit:parsed?.unit??'unit',category:'Other',sourceMeasure});
  }
  const instructions:InstructionStep[]=splitMealInstructions(String(meal.strInstructions??'')).map((text,i)=>({id:'step-'+meal.idMeal+'-'+i,stepNumber:i+1,text}));
  const area=typeof meal.strArea==='string'?meal.strArea.trim():'',category=typeof meal.strCategory==='string'?meal.strCategory.trim():'';
  return {
    id:'mealdb-'+meal.idMeal,title:String(meal.strMeal),cuisine:area||'Not specified',
    originStory:'Recipe source: TheMealDB. Provider does not supply verified timings, yield or difficulty.',
    culturalContext:category?'Provider category: '+category:'',
    funFact:'',ingredients:parsedIngredients,instructions,
    imageUrl:String(meal.strMealThumb??''),tags:[area,category].filter(Boolean),isCustom:true,
  };
}
export function initialMealReview(draft:MealRecipeDraft):MealReview{return {prepTime:'',cookTime:'',servings:'',difficulty:'',ingredients:draft.ingredients.map(({id,amount,unit})=>({id,amount,unit:amount===''?'':unit}))};}
/** A saved Recipe must remain compatible with the existing local backup and
 * scaling schema. Unknown metadata never reaches that schema as fake defaults. */
export function completeMealReview(draft:MealRecipeDraft,review:MealReview):Recipe{
  if(!['Easy','Medium','Hard'].includes(review.difficulty))throw Error('Choose the recipe difficulty based on your review.');
  if(review.ingredients.length!==draft.ingredients.length||review.ingredients.some((item,i)=>item.id!==draft.ingredients[i].id||!mealUnits.includes(item.unit as MeasurementUnit)))throw Error('Review all recipe ingredient quantities.');
  const ingredients= draft.ingredients.map(({sourceMeasure,...item},i)=>({...item,amount:review.ingredients[i].amount,unit:review.ingredients[i].unit as MeasurementUnit}));
  const error=validateManualRecipeDraft({title:draft.title,cuisine:draft.cuisine,prepTime:review.prepTime,cookTime:review.cookTime,baseServings:review.servings,ingredients,instructions:draft.instructions,imageUrl:draft.imageUrl});
  if(error)throw Error(error);
  if(Number(review.prepTime)>2880||Number(review.cookTime)>2880||Number(review.servings)>200||[review.prepTime,review.cookTime,review.servings,...ingredients.map(i=>i.amount)].some(v=>typeof v!=='number'||v>1e8))throw Error('Review numeric values within the supported range.');
  return {...draft,ingredients,prepTimeMinutes:Number(review.prepTime),cookTimeMinutes:Number(review.cookTime),baseServings:Number(review.servings),difficulty:review.difficulty as Recipe['difficulty']};
}

/** A partial text review is an explicit manual-copy aid, not a saved recipe. */
export function formatMealReviewText(draft:MealRecipeDraft,review:MealReview):string{
 const shown=(v:number|string)=>v===''?'Not specified':String(v);
 return [draft.title,'Source: TheMealDB','Cuisine: '+draft.cuisine,'Review only — confirm all unspecified or estimated values before cooking.','Prep minutes: '+shown(review.prepTime),'Cook minutes: '+shown(review.cookTime),'Servings: '+shown(review.servings),'Difficulty: '+shown(review.difficulty),'','Ingredients',...draft.ingredients.map((item,i)=>item.name+' — '+shown(review.ingredients[i].amount)+' '+shown(review.ingredients[i].unit)+' (provider: '+(item.sourceMeasure||'Not specified')+')'),'','Instructions',...draft.instructions.map(step=>step.stepNumber+'. '+step.text)].join('\n');
}
