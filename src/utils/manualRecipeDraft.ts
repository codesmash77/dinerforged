import type { Ingredient } from '../types';

type ManualRecipeDraft = {
  title: string;
  cuisine: string;
  prepTime: number | '';
  cookTime: number | '';
  baseServings: number | '';
  ingredients: Ingredient[];
  instructions: { text: string }[];
  imageUrl?: string;
};

/** Reject incomplete or unrepresentable recipes before mutating the local
 * kitchen. A restorable recipe must retain its actual quantities and times. */
export function validateManualRecipeDraft(draft: ManualRecipeDraft): string | null {
  if (!draft.title.trim() || draft.title.trim().length > 300) return 'Enter a recipe title (up to 300 characters).';
  if (draft.cuisine.trim().length > 300) return 'Enter a cuisine up to 300 characters.';
  if (![draft.prepTime, draft.cookTime].every(value => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0)) {
    return 'Prep and cook times must be whole, non-negative minutes.';
  }
  if (typeof draft.baseServings !== 'number' || !Number.isSafeInteger(draft.baseServings) || draft.baseServings < 1) {
    return 'Enter at least one whole serving.';
  }
  if (!draft.ingredients.length || draft.ingredients.length > 400) return 'Add between one and 400 ingredients.';
  for (const [index, ingredient] of draft.ingredients.entries()) {
    if (!ingredient.name.trim() || ingredient.name.trim().length > 300) {
      return `Enter a name for ingredient ${index + 1} (up to 300 characters), or remove that row.`;
    }
    if (typeof ingredient.amount !== 'number' || !Number.isFinite(ingredient.amount) || ingredient.amount <= 0) {
      return `Enter a positive quantity for ingredient ${index + 1} (${ingredient.name.trim()}).`;
    }
  }
  if (!draft.instructions.length || draft.instructions.length > 400) return 'Add between one and 400 preparation instructions.';
  if (draft.instructions.some(step => !step.text.trim() || step.text.trim().length > 12_000)) {
    return 'Complete every preparation step (up to 12,000 characters), or remove any empty step.';
  }
  if (draft.imageUrl && draft.imageUrl.length > 3_000_000) {
    return 'The cover image is too large for a restorable backup. Remove it or select a smaller image.';
  }
  return null;
}
