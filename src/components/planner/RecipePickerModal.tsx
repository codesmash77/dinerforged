import { fallbackRecipeCover, recipeCover, recipeOfflineCover } from '../../utils/recipeCover';
import React, { useState, useRef, useId, useLayoutEffect } from 'react';
import { X, Search, Utensils, Plus } from 'lucide-react';
import { Recipe } from '../../types';
import { recipes as seedRecipes } from '../../data/recipes';
import { availableRecipes } from '../../utils/mealPlannerState';
import { useAppStore } from '../../store/useAppStore';
import { wrapDialogTab } from '../../utils/dialogFocus';

interface RecipePickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectRecipe: (recipe: Recipe) => void | boolean | Promise<void | boolean>;
  dayLabel: string;
  mealTypeLabel: string;
}

export const RecipePickerModal: React.FC<RecipePickerModalProps> = ({
  isOpen,
  onClose,
  onSelectRecipe,
  dayLabel,
  mealTypeLabel,
}) => {
  const customRecipes = useAppStore((state) => state.customRecipes);
  const deletedIds = useAppStore((state) => state.deletedRecipeIds);
  const [search, setSearch] = useState('');
  const [selecting,setSelecting]=useState(false);
  const [selectionError,setSelectionError]=useState(false);
  const selectingRef=useRef(false);

  const dialogRef=useRef<HTMLDialogElement>(null);
  const titleId=useId();
  useLayoutEffect(()=>{
    if(!isOpen)return;
    setSelectionError(false);
    const dialog=dialogRef.current;
    if(!dialog)return;
    if(!dialog.open)dialog.showModal();
    dialog.querySelector<HTMLElement>('[data-planner-close]')?.focus();
    return()=>{if(dialog.open)dialog.close();};
  },[isOpen]);
  const dismiss=()=>{if(selectingRef.current)return;dialogRef.current?.close();onClose();};
  if (!isOpen) return null;

  const allRecipes = availableRecipes(customRecipes, seedRecipes, deletedIds);
  const filtered = allRecipes.filter(
    (r) =>
      r.title.toLowerCase().includes(search.toLowerCase()) ||
      r.cuisine.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <dialog ref={dialogRef} aria-labelledby={titleId} onKeyDown={wrapDialogTab} onCancel={event=>{event.preventDefault();dismiss();}} className="df-planner-dialog m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900 dark:text-white">
        <div className="flex items-center justify-between border-b pb-4 dark:border-slate-800">
          <div>
            <span className="text-xs font-semibold uppercase text-culinary-500">
              Assign to {dayLabel.toUpperCase()} • {mealTypeLabel.toUpperCase()}
            </span>
            <h2 id={titleId} className="text-xl font-bold text-slate-900 dark:text-white">
              Select Recipe
            </h2>
          </div>
          <button
            type="button" aria-label="Close recipe picker" data-planner-close onClick={dismiss} disabled={selecting}
            className="grid min-h-[44px] min-w-[44px] shrink-0 place-items-center rounded-lg p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Search */}
        <div className="relative my-4">
          <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search recipes or cuisines" placeholder="Search recipes or cuisines..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>

        {selecting&&<p role="status" className="mb-2 text-sm">Saving this planned meal…</p>}
        {selectionError&&<p role="alert" className="mb-2 text-sm">This meal was not confirmed saved. Your previous plan is protected.</p>}
        {/* Recipe Selection List */}
        <div className="max-h-80 overflow-y-auto space-y-2 pr-1">
          {!filtered.length && <p role="status" className="p-3 text-sm">No recipes match your search.</p>}
          {filtered.map((recipe) => (
            <button
              type="button"
              key={recipe.id}
              disabled={selecting||selectionError}
              onClick={async () => {
                if(selectingRef.current||selectionError)return;selectingRef.current=true;setSelecting(true);
                let saved=false;try{saved=await onSelectRecipe(recipe)!==false;}catch{/* keep dialog and report failure */}
                finally{selectingRef.current=false;setSelecting(false);}
                if(saved)dismiss();else setSelectionError(true);
              }}
              className="flex w-full items-center justify-between p-3 text-left rounded-xl border border-slate-100 bg-slate-50 hover:bg-culinary-50 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:bg-slate-800 cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-lg bg-slate-200 dark:bg-slate-700 overflow-hidden shrink-0">
                  <img
                    key={recipeCover(recipe.imageUrl)} src={recipeCover(recipe.imageUrl)} data-offline-cover={recipeOfflineCover(recipe.id,recipe.imageUrl,recipe.isCustom)} onError={fallbackRecipeCover} referrerPolicy="no-referrer"
                    alt=""
                    className="h-full w-full object-cover"
                  />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    {recipe.title}
                  </h4>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {recipe.cuisine} • {recipe.prepTimeMinutes + recipe.cookTimeMinutes}m
                  </span>
                </div>
              </div>
              <Plus className="h-4 w-4 text-culinary-600 dark:text-culinary-400" aria-hidden="true" />
            </button>
          ))}
        </div>
    </dialog>
  );
};