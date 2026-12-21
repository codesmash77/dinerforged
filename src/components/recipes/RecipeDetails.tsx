import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Play, X } from 'lucide-react';
import type { Recipe } from '../../types';
import { smartScaleIngredients } from '../../utils/smartScaler';
import { findSmartSubstitute } from '../../utils/vectorSearch';
import { ServingScaler } from './ServingScaler';
import { HandsFreeCookingMode } from './HandsFreeCookingMode';

export function RecipeDetails({ recipe, onClose }: { recipe: Recipe; onClose: () => void }) {
  const recipeDialog = useRef<HTMLDialogElement>(null);
  const recipeTitleId = useId();
  const [cooking, setCooking] = useState(false);
  const [currentServings, setCurrentServings] = useState(() => recipe.baseServings || 4);
  const scaledIngredients = smartScaleIngredients(recipe.ingredients, recipe.baseServings, currentServings);
  useLayoutEffect(() => {
    const dialog = recipeDialog.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    dialog.querySelector<HTMLElement>('[data-recipe-close]')?.focus();
    return () => { if (dialog.open) dialog.close(); };
  }, []);
  const dismissRecipe = () => { recipeDialog.current?.close(); onClose(); };

  return (
    <>
        <dialog
          ref={recipeDialog}
          aria-labelledby={recipeTitleId}
          onCancel={(event) => { event.preventDefault(); dismissRecipe(); }}
          className="m-auto w-[calc(100%-2rem)] max-w-3xl max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl backdrop:bg-slate-950/60 dark:border-slate-800 dark:bg-slate-900 sm:p-6"
        >
            <div className="flex items-start justify-between border-b pb-4 dark:border-slate-800">
              <div>
                <span className="text-xs font-semibold uppercase text-culinary-500">{recipe.cuisine}</span>
                <h2 id={recipeTitleId} className="text-2xl font-bold text-slate-900 dark:text-white">{recipe.title}</h2>
              </div>
              <button type="button" aria-label="Close recipe" data-recipe-close onClick={dismissRecipe} className="rounded-lg p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                <X className="h-6 w-6" />
              </button>
            </div>

            <div className="mt-4 space-y-6 max-h-[70vh] overflow-y-auto pr-2">
              <ServingScaler
                baseServings={recipe.baseServings || 4}
                currentServings={currentServings}
                onServingsChange={setCurrentServings}
              />

              <div>
                <h3 className="text-md font-bold text-slate-900 dark:text-white mb-3">Ingredients</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {scaledIngredients.map((ing) => {
                    const sub = findSmartSubstitute(ing.name);
                    return (
                      <div key={ing.id} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-800/50">
                        <div className="flex justify-between text-sm font-semibold text-slate-900 dark:text-slate-100">
                          <span>{ing.name}</span>
                          <span className="text-culinary-600 dark:text-culinary-400">{ing.amount} {ing.unit}</span>
                        </div>
                        {sub && (
                          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            Possible substitute: <strong>{sub.substitute}</strong> (estimated flavor similarity)
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3 className="text-md font-bold text-slate-900 dark:text-white mb-3">Instructions</h3>
                <ol className="space-y-3">
                  {(recipe.instructions || []).map((step, idx) => (
                    <li key={idx} className="flex items-start gap-3 text-sm text-slate-700 dark:text-slate-300">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-culinary-500/20 text-xs font-bold text-culinary-600 dark:text-culinary-400">
                        {idx + 1}
                      </span>
                      <span>{typeof step === 'string' ? step : step.text}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-3 border-t pt-4 dark:border-slate-800">
              <button
                onClick={() => setCooking(true)}
                className="flex items-center gap-2 rounded-xl bg-culinary-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-culinary-400 transition-colors"
              >
                <Play className="h-4 w-4" /> Start Cooking Mode
              </button>
            </div>
        </dialog>

      {cooking && <HandsFreeCookingMode recipe={recipe} onClose={() => setCooking(false)} />}
    </>
  );
}
