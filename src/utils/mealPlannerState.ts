import type { Recipe, WeeklyPlan } from '../types';

const meals = ['breakfast', 'lunch', 'dinner'] as const;

export function availableRecipes(custom: Recipe[], builtIn: Recipe[], deletedIds: string[]) {
  const seen = new Set(deletedIds);
  return [...custom, ...builtIn].filter(({ id }) => {
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

const preparationWords = new Set(['fresh', 'chopped', 'diced', 'grated', 'sliced', 'minced']);
const ingredientKey = (name: string) => name.toLowerCase().match(/[\p{L}\p{N}]+/gu)
  ?.filter(word => !preparationWords.has(word))
  .map(word => {
    if (word.endsWith('tomatoes') || word.endsWith('potatoes')) return word.slice(0, -2);
    if (word.length > 3 && word.endsWith('s') && !/(ss|us|is|ous)$/.test(word)) return word.slice(0, -1);
    return word;
  }).join(' ') ?? '';

export function matchPantry(input: string, recipes: Recipe[]) {
  const available = new Set(input.split(/[,\n]+/).map(ingredientKey).filter(Boolean));
  return recipes.flatMap(recipe => {
    const unique = new Map(recipe.ingredients.map(({ name }) => [ingredientKey(name), name.trim()] as const));
    unique.delete('');
    const matchedItems = [...unique].filter(([key]) => available.has(key)).map(([, name]) => name);
    if (!matchedItems.length) return [];
    const matchPct = Math.round(100 * matchedItems.length / unique.size);
    return [{ recipe, matchPct, matchedItems }];
  }).sort((a, b) => b.matchPct - a.matchPct || b.matchedItems.length - a.matchedItems.length || a.recipe.title.localeCompare(b.recipe.title));
}

/** Refresh only matching copies in the current week, leaving all other meals untouched. */
export function refreshPlannedRecipe(plan: WeeklyPlan, id: string, update: Partial<Recipe>): WeeklyPlan {
  let result = plan;
  for (const day of Object.keys(plan) as (keyof WeeklyPlan)[]) {
    const slots = plan[day];
    for (const meal of meals) {
      if (slots?.[meal]?.id !== id) continue;
      if (result === plan) result = { ...plan };
      if (result[day] === slots) result[day] = { ...slots };
      result[day][meal] = { ...slots[meal]!, ...update, id };
    }
  }
  return result;
}

/** Counts actual scheduled dishes, not invented nutrition or flavor scores. */
export function plannedCuisineMix(plan: WeeklyPlan) {
  const groups=new Map<string,{cuisine:string,count:number}>();
  let total=0;
  for(const day of Object.values(plan || {})) {
    for(const meal of meals) {
      const recipe=day?.[meal];
      if(!recipe)continue;
      const cuisine=typeof recipe.cuisine==='string'&&recipe.cuisine.trim()?recipe.cuisine.trim():'Unspecified';
      const key=cuisine.toLowerCase();
      const existing=groups.get(key);
      if(existing)existing.count++;else groups.set(key,{cuisine,count:1});
      total++;
    }
  }
  return {total,cuisines:[...groups.values()].sort((a,b)=>b.count-a.count||a.cuisine.localeCompare(b.cuisine))};
}
