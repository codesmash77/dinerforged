import type { Ingredient } from '../types';

export function smartScaleIngredients(
  ingredients: Ingredient[],
  baseServings: number,
  targetServings: number
): Ingredient[] {
  if (!Number.isFinite(baseServings) || baseServings <= 0 || !Number.isFinite(targetServings) || targetServings <= 0) return ingredients;

  const linearFactor = targetServings / baseServings;

  return ingredients.map((ing) => {
    const numericAmount = typeof ing.amount === 'number' ? ing.amount : parseFloat(ing.amount as string) || 0;
    const cat = ing.category?.toLowerCase() || '';
    const name = ing.name?.toLowerCase() || '';

    let scalingFactor = linearFactor;

    const seasoningName = /^(?:[a-z]+ )?salt(?: to taste)?$|^(?:ground )?(?:(?:black|white|cayenne|sichuan) )?pepper(?:corns?| to taste)?$/i.test(name.trim());
    const leavenerName = /\b(?:yeast|baking powder|baking soda)\b/.test(name);

    if (ing.scalingType === 'fixed_binders') {
      scalingFactor = 1;
    } else if (ing.scalingType === 'sublinear_leavening' || (!ing.scalingType && (cat === 'leavening' || leavenerName))) {
      scalingFactor = Math.pow(linearFactor, 0.65);
    } else if (ing.scalingType === 'sublinear_spices' || (!ing.scalingType && (cat.includes('spice') || cat.includes('seasoning') || seasoningName))) {
      scalingFactor = Math.pow(linearFactor, 0.75);
    }

    const scaledAmount = Number((numericAmount * scalingFactor).toFixed(2));

    return {
      ...ing,
      amount: scaledAmount,
    };
  });
}