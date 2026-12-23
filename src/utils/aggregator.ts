import type { Recipe, IngredientCategory } from '../types';

export interface AggregatedShoppingItem {
  name: string;
  amount: number;
  unit: string;
  category: IngredientCategory | string;
}

export function aggregateRecipeIngredients(recipes: Recipe[]): Record<string, AggregatedShoppingItem[]> {
  const map = new Map<string, AggregatedShoppingItem>();

  // Safeguard against non-array or null input
  if (!Array.isArray(recipes)) {
    recipes = [];
  }

  recipes.forEach((recipe) => {
    // Safeguard if recipe or recipe.ingredients is missing
    if (!recipe || !Array.isArray(recipe.ingredients)) return;

    recipe.ingredients.forEach((ing) => {
      if (!ing || typeof ing.name !== 'string' || !ing.name.trim()) return;

      const name = ing.name.toLowerCase().trim();
      const displayUnit=typeof ing.unit==='string' && ing.unit.trim()?ing.unit.trim():'unit';
      const unit=displayUnit.toLowerCase();
      const key=JSON.stringify([name,unit]);
      
      const numericAmount=typeof ing.amount==='number'?ing.amount:typeof ing.amount==='string'&&ing.amount.trim()?Number(ing.amount):NaN;
      if(!Number.isFinite(numericAmount)||numericAmount<0)return;

      const existing=map.get(key);
      if (existing) {
        const sum=existing.amount+numericAmount;
        if(Number.isFinite(sum))existing.amount=sum;
      } else {
        map.set(key,{
          name: ing.name,
          amount: numericAmount,
          unit: displayUnit,
          category: typeof ing.category==='string'?ing.category:'Other',
        });
      }
    });
  });

  const categories: Record<string, AggregatedShoppingItem[]> = {
    'Produce': [],
    'Meat & Poultry': [],
    'Meat': [],
    'Seafood': [],
    'Dairy & Eggs': [],
    'Dairy': [],
    'Pantry & Oils': [],
    'Pantry': [],
    'Oil & Fat': [],
    'Spices & Seasonings': [],
    'Spices': [],
    'Baking': [],
    'Grains & Pasta': [],
    'Canned & Jarred': [],
    'Frozen': [],
    'Beverages': [],
    'Condiments & Sauces': [],
    'Leavening': [],
    'Other': [],
  };

  map.forEach((item) => {
    const cat = Object.hasOwn(categories,item.category) ? item.category : 'Other';
    // Drop floating-point addition noise while preserving 12 significant digits.
    categories[cat].push({...item,amount:Number(item.amount.toPrecision(12))});
  });

  return categories;
}