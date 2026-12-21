import { readMealMeasure, splitMealInstructions } from './mealMeasure';
import { estimateNutrition } from './nutritionCalculator';
import { Recipe, Ingredient, InstructionStep, IngredientCategory } from '../types';

export function normalizeMealDbRecipe(meal: any): Recipe {
  const rawIngredientStrings: string[] = [];
  const parsedIngredients: Ingredient[] = [];

  for (let i = 1; i <= 20; i++) {
    const ingredientName = meal[`strIngredient${i}`];
    const measure = meal[`strMeasure${i}`];
    
    if (typeof ingredientName === 'string' && ingredientName.trim() !== '') {
      const cleanName = ingredientName.trim();
      const cleanMeasure = typeof measure === 'string' && measure.trim() !== '' ? measure.trim() : '1 unit';
      
      rawIngredientStrings.push(`${cleanMeasure} ${cleanName}`);

      const { amount, unit } = readMealMeasure(cleanMeasure);

      parsedIngredients.push({
        id: `ing-${i}-${Date.now()}`,
        name: cleanName,
        amount,
        unit,
        category: 'Pantry & Oils' as IngredientCategory,
      });
    }
  }

  const finalLines = splitMealInstructions(typeof meal.strInstructions === 'string' ? meal.strInstructions : '');

  const formattedInstructions: InstructionStep[] = finalLines.map((text: string, idx: number) => ({
    id: `step-${idx}-${Date.now()}`,
    stepNumber: idx + 1,
    text,
  }));

  return {
    id: `mealdb-${meal.idMeal}`,
    title: meal.strMeal || 'Untitled Global Recipe',
    cuisine: meal.strArea || 'International',
    originStory: `Imported from Global Culinary Repository (${meal.strArea || 'World'} cuisine).`,
    culturalContext: `Traditional ${meal.strCategory || 'dish'} recipe.`,
    funFact: 'Sourced via Dinerforged Global Explorer.',
    prepTimeMinutes: 20,
    cookTimeMinutes: 35,
    baseServings: 4,
    difficulty: 'Medium',
    ingredients: parsedIngredients,
    instructions: formattedInstructions,
    imageUrl: meal.strMealThumb || 'https://images.unsplash.com/photo-1495521821757-a1efb6729352?auto=format&fit=crop&w=800&q=80',
    tags: [meal.strCategory || 'Global', meal.strArea || 'World'],
    isCustom: true,
  };
}
