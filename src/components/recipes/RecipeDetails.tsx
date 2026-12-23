import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Play, X, Clock3, ShoppingBasket, ChevronDown } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { canEditKitchen, flushKitchen } from '../../utils/kitchenWriteGuard';
import { readView,writeView,validServings } from '../../utils/kitchenViewSession';
import { missingRecipeGroceries } from '../../utils/recipeShopping.ts';
import type { Recipe } from '../../types';
import { smartScaleIngredients } from '../../utils/smartScaler';
import { createPantryCoverage } from '../../utils/pantryCoverage';
import { pantryName,pantryExpired } from '../../utils/pantryInventory';
import { findSmartSubstitute } from '../../utils/vectorSearch';
import { RecipeNutritionBadge } from './RecipeNutritionBadge';
import { ServingScaler } from './ServingScaler';
import { HandsFreeCookingMode } from './HandsFreeCookingMode';
import './recipe-archive.css';

export function RecipeDetails({ recipe, onClose }: { recipe: Recipe; onClose: () => void }) {
  const recipeDialog = useRef<HTMLDialogElement>(null);
  const recipeTitleId = useId();
  const [cooking, setCooking] = useState(false);
  const pantry=useAppStore(s=>s.pantryItems);
  const [currentServings, setCurrentServings] = useState(() => readView('servings:'+recipe.id,recipe.baseServings || 4,validServings));
  const [available,setAvailable]=useState<Set<string>>(()=>new Set());
  const [shoppingStatus,setShoppingStatus]=useState('');
  const [busy,setBusy]=useState(false);
  const writing=useRef(false);
  const scaledIngredients = smartScaleIngredients(recipe.ingredients || [], recipe.baseServings, currentServings);
  const coverageFor=createPantryCoverage(scaledIngredients,pantry);
  const availableCount=scaledIngredients.filter(ing=>available.has(ing.id)).length;
  const changeServings=(count:number)=>{setCurrentServings(count);writeView('servings:'+recipe.id,count);setAvailable(new Set());setShoppingStatus('');};
  const addMissing=async()=>{
    if(writing.current||!canEditKitchen())return;
    const state=useAppStore.getState();
    const {items,alreadyListed}=missingRecipeGroceries(recipe,scaledIngredients.filter(ing=>!available.has(ing.id)),state.weeklyPlan,state.customShoppingItems);
    if(!items.length){setShoppingStatus(alreadyListed?'Unchecked ingredients are already on your shopping list.':'No unchecked ingredients with valid quantities to add.');return;}
    if(state.customShoppingItems.length+items.length>2000){setShoppingStatus('Your list cannot fit these items. Remove old custom items in Shopping first.');return;}
    writing.current=true;setBusy(true);
    try{
      state.addCustomShoppingItems(items.map(item=>({...item,id:`custom-${globalThis.crypto?.randomUUID?.()??`${Date.now()}-${Math.random().toString(36).slice(2)}`}`})));
      if(await flushKitchen())setShoppingStatus(`${items.length} added to Shopping.${alreadyListed?` ${alreadyListed} already listed by ingredient name.`:''}`);
      else setShoppingStatus('Unable to save safely. Follow the kitchen notice before trying again.');
    }finally{writing.current=false;setBusy(false);}
  };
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
          className="df-recipe-details df-recipe-workbench m-auto"
        >
            <div className="df-recipe-detail-head flex items-start justify-between gap-3">
              <div>
                <span className="df-recipe-detail-kicker">{recipe.cuisine}</span>
                <h2 id={recipeTitleId} className="df-recipe-detail-title">{recipe.title}</h2>
                {recipe.id.startsWith('reference-')&&!recipe.isCustom&&<p className="mt-2 text-xs">Offline reference recipe · standard starting quantities, not information inferred from a photo. Check ingredients for your needs and allergens.</p>}
                <div className="df-recipe-detail-meta"><span><Clock3 size={16} aria-hidden="true"/>{Math.max(0,recipe.prepTimeMinutes||0)+Math.max(0,recipe.cookTimeMinutes||0)} min</span><span>{recipe.difficulty}</span><span>{recipe.ingredients?.length||0} ingredients</span></div>
              </div>
              <button type="button" aria-label="Close recipe" data-recipe-close onClick={dismissRecipe} className="df-recipe-close">
                <X className="h-6 w-6" />
              </button>
            </div>

            <div className="df-recipe-detail-scroll space-y-5">
              <ServingScaler
                baseServings={recipe.baseServings || 4}
                currentServings={currentServings}
                onServingsChange={changeServings}
              />

              <div>
                <div className="df-ingredient-head"><h3 className="df-recipe-detail-section">Ingredients</h3><span>{availableCount}/{scaledIngredients.length} available</span></div>
                <p className="df-recipe-detail-sub mb-2">Check what you already have. Changing servings resets this preparation checklist.</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {scaledIngredients.map((ing) => {
                    const sub = findSmartSubstitute(ing.name);
                    const coverage=coverageFor(ing);
                    const substituteInPantry=!!sub&&pantry.some(p=>!pantryExpired(p)&&pantryName(p.name)===pantryName(sub.substitute));
                    return (
                      <div key={ing.id} className="df-recipe-detail-ingredient">
                        <label className="df-recipe-detail-ingredient-line df-ingredient-check" data-available={available.has(ing.id)||undefined}>
                          <input type="checkbox" checked={available.has(ing.id)} aria-label={`Available: ${ing.name}`} onChange={event=>setAvailable(previous=>{const next=new Set(previous);if(event.target.checked)next.add(ing.id);else next.delete(ing.id);return next;})}/>
                          <span>{ing.name}{coverage.known&&<small className="block text-xs text-emerald-700 dark:text-emerald-300">{coverage.covered?'Pantry lists enough · verify and check':'Listed in pantry · verify amount'}</small>}</span>
                          <span className="df-recipe-detail-quantity">{ing.amount} {ing.unit}</span>
                        </label>
                        {sub && (
                          <details className="df-recipe-detail-sub df-recipe-swap">
                            <summary>Possible substitute <ChevronDown size={14} aria-hidden="true"/></summary>
                            <p><strong>{sub.substitute}</strong> — {sub.reasoning}{substituteInPantry&&<small className="block mt-1 text-emerald-700 dark:text-emerald-300">This alternative is listed in your pantry. Check quantity, suitability and allergens yourself.</small>}</p>
                          </details>
                        )}
                      </div>
                    );
                  })}
                </div>
                {scaledIngredients.length>0&&<button type="button" className="df-recipe-shopping" onClick={()=>void addMissing()} disabled={busy||availableCount===scaledIngredients.length}><ShoppingBasket size={17} aria-hidden="true"/> {busy?'Adding…':'Add unchecked to shopping'}</button>}
                <p className="df-recipe-detail-sub" role="status">{shoppingStatus}</p>
              </div>

              <RecipeNutritionBadge ingredients={scaledIngredients}/>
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

            <div className="df-recipe-detail-footer df-recipe-cook-dock">
              {!hasSteps ? <p className="self-center text-sm">Add cooking instructions to start cooking mode.</p> : <span className="df-recipe-cook-note">{currentServings} servings · {recipe.instructions.filter(step=>(typeof step==='string'?step:step.text)?.trim()).length} steps</span>}
              <button
                onClick={() => setCooking(true)}
                disabled={!hasSteps}
                className="df-archive-add disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Play className="h-4 w-4" aria-hidden="true"/> Start Cooking Mode
              </button>
            </div>
        </dialog>

      {cooking && <HandsFreeCookingMode recipe={recipe} servings={currentServings} ingredients={scaledIngredients} onClose={() => setCooking(false)} />}
    </>
  );
}
