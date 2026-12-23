import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Play, X } from 'lucide-react';
import type { Recipe } from '../../types';
import { smartScaleIngredients } from '../../utils/smartScaler';
import { findSmartSubstitute } from '../../utils/vectorSearch';
import { ServingScaler } from './ServingScaler';
import { HandsFreeCookingMode } from './HandsFreeCookingMode';
import './recipe-archive.css';

export function RecipeDetails({ recipe, onClose }: { recipe: Recipe; onClose: () => void }) {
  const recipeDialog = useRef<HTMLDialogElement>(null);
  const recipeTitleId = useId();
  const [cooking, setCooking] = useState(false);
  const [currentServings, setCurrentServings] = useState(() => recipe.baseServings || 4);
  const scaledIngredients = smartScaleIngredients(recipe.ingredients || [], recipe.baseServings, currentServings);
  const hasSteps=(recipe.instructions || []).some(step => (typeof step === 'string' ? step : step.text)?.trim());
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
          className="df-recipe-details m-auto overflow-y-auto"
        >
            <div className="df-recipe-detail-head flex items-start justify-between gap-3">
              <div>
                <span className="df-recipe-detail-kicker">{recipe.cuisine}</span>
                <h2 id={recipeTitleId} className="df-recipe-detail-title">{recipe.title}</h2>
              </div>
              <button type="button" aria-label="Close recipe" data-recipe-close onClick={dismissRecipe} className="df-recipe-close">
                <X className="h-6 w-6" />
              </button>
            </div>

            <div className="mt-5 space-y-6">
              <ServingScaler
                baseServings={recipe.baseServings || 4}
                currentServings={currentServings}
                onServingsChange={setCurrentServings}
              />

              <div>
                <h3 className="df-recipe-detail-section mb-3">Ingredients</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {scaledIngredients.map((ing) => {
                    const sub = findSmartSubstitute(ing.name);
                    return (
                      <div key={ing.id} className="df-recipe-detail-ingredient">
                        <div className="df-recipe-detail-ingredient-line">
                          <span>{ing.name}</span>
                          <span className="df-recipe-detail-quantity">{ing.amount} {ing.unit}</span>
                        </div>
                        {sub && (
                          <div className="df-recipe-detail-sub">
                            Possible substitute: <strong>{sub.substitute}</strong>  — {sub.reasoning}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3 className="df-recipe-detail-section mb-3">Instructions</h3>
                <ol className="space-y-3">
                  {(recipe.instructions || []).map((step, idx) => (
                    <li key={idx} className="df-recipe-detail-step flex items-start gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-culinary-500/20 text-xs font-bold df-recipe-detail-quantity">
                        {idx + 1}
                      </span>
                      <span>{typeof step === 'string' ? step : step.text}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            <div className="df-recipe-detail-footer mt-6 flex justify-end gap-3 border-t pt-4">
              {!hasSteps && <p className="self-center text-sm">Add cooking instructions to start cooking mode.</p>}
              <button
                onClick={() => setCooking(true)}
                disabled={!hasSteps}
                className="df-archive-add disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Play className="h-4 w-4" /> Start Cooking Mode
              </button>
            </div>
        </dialog>

      {cooking && <HandsFreeCookingMode recipe={recipe} servings={currentServings} ingredients={scaledIngredients} onClose={() => setCooking(false)} />}
    </>
  );
}
