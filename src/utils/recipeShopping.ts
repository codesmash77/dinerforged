import type { Ingredient, Recipe, WeeklyPlan } from '../types';
import { aggregateRecipeIngredients } from './aggregator.ts';
import type { CustomShoppingItem } from './shoppingList';
const normalize=(name:string)=>name.trim().toLowerCase();
export function missingRecipeGroceries(recipe:Recipe,unchecked:Ingredient[],plan:WeeklyPlan,custom:CustomShoppingItem[]){
  const scheduled=Object.values(plan).flatMap(day=>[day.breakfast,day.lunch,day.dinner]).filter((item):item is Recipe=>Boolean(item));
  const planned=Object.values(aggregateRecipeIngredients(scheduled)).flat();
  // Do not double-add ingredients that the weekly plan or a prior custom item already lists.
  // Different units or required quantities stay visible in Shopping for the cook to review.
  const existing=new Set([...planned,...custom].map(item=>normalize(item.name)));
  const candidates=Object.values(aggregateRecipeIngredients([{...recipe,ingredients:unchecked}])).flat().filter(item=>item.amount>0);
  const missing=candidates.filter(item=>!existing.has(normalize(item.name)));
  return {
    items:missing.map(item=>({name:item.name,category:item.category,amount:String(item.amount),unit:item.unit})),
    alreadyListed:candidates.length-missing.length
  };
}
