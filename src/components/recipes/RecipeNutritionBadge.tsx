import React from 'react';
import { Flame, Dumbbell, Wheat, Droplets } from 'lucide-react';
import { estimateNutrition, nutritionSource } from '../../utils/nutritionCalculator';
import { Ingredient } from '../../types';

interface RecipeNutritionBadgeProps { ingredients: Ingredient[]; context?:string; }
export const RecipeNutritionBadge: React.FC<RecipeNutritionBadgeProps> = ({ ingredients,context='recipe' }) => {
  const nutrition=estimateNutrition(ingredients);
  const metrics=[{label:'kcal',value:Math.round(nutrition.calories),icon:Flame},{label:'Protein',value:Math.round(nutrition.protein*10)/10+'g',icon:Dumbbell},{label:'Carbs',value:Math.round(nutrition.carbs*10)/10+'g',icon:Wheat},{label:'Fat',value:Math.round(nutrition.fat*10)/10+'g',icon:Droplets}];
  return <section className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-2.5 border border-slate-100 dark:border-slate-800" aria-label="Nutrition estimate">
    <p className="text-xs font-semibold">{nutrition.complete?'Estimated whole '+context+' total':nutrition.matched?'Matched ingredients subtotal (not complete)':'Nutrition estimate unavailable'}</p>
    {nutrition.matched>0&&<div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 mt-2 text-center">{metrics.map(({label,value,icon:Icon})=><div key={label}><Icon className="mx-auto h-3.5 w-3.5 text-culinary-500" aria-hidden="true"/><div className="text-sm font-bold">{value}</div><div className="text-xs">{label}</div></div>)}</div>}
    <p className="mt-2 text-xs leading-relaxed">{nutrition.matched}/{nutrition.total} ingredient entries matched. Approximate values from <a href={nutritionSource.url} target="_blank" rel="noopener noreferrer" className="underline">{nutritionSource.label}</a>. Plain produce uses raw reference foods; unmatched foods or unknown quantities are not counted. Not dietary intake or medical guidance.</p>
  </section>;
};
