import React, { useState } from 'react';
import { X, Dices, Check, Sparkles } from 'lucide-react';
import { Recipe } from '../../types';
import { recipes as seedRecipes } from '../../data/recipes';
import { availableRecipes, matchPantry } from '../../utils/mealPlannerState';
import { useAppStore } from '../../store/useAppStore';

interface PantryRouletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectRecipe: (recipe: Recipe) => void;
}

export const PantryRouletteModal: React.FC<PantryRouletteModalProps> = ({
  isOpen,
  onClose,
  onSelectRecipe,
}) => {
  const customRecipes = useAppStore((state) => state.customRecipes);
  const [pantryInput, setPantryInput] = useState('');
  const deletedIds = useAppStore((state) => state.deletedRecipeIds);
  const [submittedPantry, setSubmittedPantry] = useState<string | null>(null);

  if (!isOpen) return null;

  const matchedResults = submittedPantry === null
    ? []
    : matchPantry(submittedPantry, availableRecipes(customRecipes, seedRecipes, deletedIds));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900 my-8">
        <div className="flex items-center justify-between border-b pb-4 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Dices className="h-6 w-6 text-culinary-500" />
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              Pantry Roulette — What Can I Cook Right Now?
            </h2>
          </div>
          <button type="button" aria-label="Close Pantry Roulette" onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Enter Available Fridge & Pantry Items (comma separated)
            </label>
            <textarea
              aria-label="Available pantry ingredients"
              rows={2}
              value={pantryInput}
              onChange={(e) => setPantryInput(e.target.value)}
              placeholder="e.g. chicken, yogurt, butter, tomatoes, garlic"
              className="w-full rounded-xl border border-slate-300 p-3 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <button
            type="button"
            onClick={() => setSubmittedPantry(pantryInput)}
            disabled={!pantryInput.trim()}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-culinary-500 py-2.5 text-sm font-semibold text-slate-950 hover:bg-culinary-400 transition-colors"
          >
            <Sparkles className="h-4 w-4" /> Calculate Recipe Matches
          </button>

          {submittedPantry !== null && !matchedResults.length && (
            <p role="status" className="text-sm text-slate-600 dark:text-slate-300">No ingredient matches yet. Try full ingredient names separated by commas.</p>
          )}
          {/* Results List */}
          {matchedResults.length > 0 && (
            <div className="max-h-64 overflow-y-auto space-y-2 pt-2 border-t dark:border-slate-800">
              {matchedResults.map(({ recipe, matchPct, matchedItems }) => (
                <button
                  type="button"
                  key={recipe.id}
                  onClick={() => {
                    onSelectRecipe(recipe);
                    onClose();
                  }}
                  className="flex w-full items-center justify-between p-3 text-left rounded-xl border border-slate-100 bg-slate-50 hover:bg-culinary-50 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">{recipe.title}</h4>
                      <span className="rounded-full bg-culinary-500/20 px-2 py-0.5 text-xs font-bold text-culinary-600 dark:text-culinary-400">
                        {matchPct}% Match
                      </span>
                    </div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Matched: {matchedItems.join(', ') || 'None'}
                    </span>
                  </div>
                  <Check className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};