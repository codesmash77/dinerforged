import React, { useState, useRef, useId, useLayoutEffect } from 'react';
import { X, Dices, Check, Sparkles } from 'lucide-react';
import { Recipe } from '../../types';
import { recipes as seedRecipes } from '../../data/recipes';
import { availableRecipes, matchPantry } from '../../utils/mealPlannerState';
import { useAppStore } from '../../store/useAppStore';
import { pantryExpired, pantryNames, isPantryItem, type PantryItem } from '../../utils/pantryInventory';
import { flushKitchen } from '../../utils/kitchenWriteGuard';
import { wrapDialogTab } from '../../utils/dialogFocus';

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
  const inventory=useAppStore(state=>state.pantryItems);
  const setInventory=useAppStore(state=>state.setPantryItems);
  const [inventoryDraft,setInventoryDraft]=useState({name:'',amount:'',unit:'',expiresOn:''});
  const [editing,setEditing]=useState<string|null>(null);
  const [inventoryStatus,setInventoryStatus]=useState('');
  const [inventoryBusy,setInventoryBusy]=useState(false);
  const [pantryInput, setPantryInput] = useState('');
  const saveInventory=async(next:PantryItem[])=>{
    if(inventoryBusy)return false;
    setInventoryBusy(true);setInventoryStatus('');
    setInventory(next);
    const ok=await flushKitchen();setInventoryBusy(false);setInventoryStatus(ok?'Pantry saved in this browser.':'Pantry could not be confirmed. Reload before editing again.');
    return ok;
  };
  const addInventory=async()=>{
    const item={id:editing??'pantry-'+crypto.randomUUID(),name:inventoryDraft.name.trim(),amount:inventoryDraft.amount.trim(),unit:inventoryDraft.unit.trim(),expiresOn:inventoryDraft.expiresOn};
    if(!isPantryItem(item)||(!editing&&inventory.length>=300)){setInventoryStatus('Enter a valid item name and optional expiry; the pantry supports up to 300 items.');return;}
    if(await saveInventory(editing?inventory.map(i=>i.id===editing?item:i):[...inventory,item])){
      setInventoryDraft({name:'',amount:'',unit:'',expiresOn:''});setEditing(null);
    }
  };
  const deletedIds = useAppStore((state) => state.deletedRecipeIds);
  const [submittedPantry, setSubmittedPantry] = useState<string | null>(null);

  const dialogRef=useRef<HTMLDialogElement>(null);
  const titleId=useId();
  useLayoutEffect(()=>{
    if(!isOpen)return;
    const dialog=dialogRef.current;
    if(!dialog)return;
    if(!dialog.open)dialog.showModal();
    dialog.querySelector<HTMLElement>('[data-planner-close]')?.focus();
    return()=>{if(dialog.open)dialog.close();};
  },[isOpen]);
  const dismiss=()=>{dialogRef.current?.close();onClose();};
  if (!isOpen) return null;

  const matchedResults = submittedPantry === null
    ? []
    : matchPantry(submittedPantry, availableRecipes(customRecipes, seedRecipes, deletedIds));

  return (
    <dialog ref={dialogRef} aria-labelledby={titleId} onKeyDown={wrapDialogTab} onCancel={event=>{event.preventDefault();dismiss();}} className="df-planner-dialog m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900 dark:text-white">
        <div className="flex items-center justify-between gap-3 border-b pb-4 dark:border-slate-800">
          <div className="flex min-w-0 items-center gap-2">
            <Dices className="h-6 w-6 shrink-0 text-culinary-500" />
            <h2 id={titleId} className="text-xl font-bold text-slate-900 dark:text-white">
              Pantry Roulette — What Can I Cook Right Now?
            </h2>
          </div>
          <button type="button" aria-label="Close Pantry Roulette" data-planner-close onClick={dismiss} className="grid min-h-[44px] min-w-[44px] shrink-0 place-items-center rounded-lg p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <section className="rounded-xl border border-slate-300 p-3 dark:border-slate-700" aria-label="Saved pantry inventory">
            <h3 className="text-sm font-bold">Saved pantry · {inventory.length} items</h3>
            <p className="mt-1 text-xs">Record what you have, optional decimal quantity, unit and expiry. Known compatible quantities can help check groceries; dates are reminders, not food-safety guarantees. Past-expiry items are excluded from recipe matching.</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <label className="text-xs font-semibold">Item name<input aria-label="Pantry item name" maxLength={120} value={inventoryDraft.name} onChange={e=>setInventoryDraft(v=>({...v,name:e.target.value}))} className="mt-1 min-h-11 w-full rounded-lg border bg-transparent p-2"/></label>
              <label className="text-xs font-semibold">Quantity (optional)<input aria-label="Pantry quantity" maxLength={30} value={inventoryDraft.amount} placeholder="e.g. 250" onChange={e=>setInventoryDraft(v=>({...v,amount:e.target.value}))} className="mt-1 min-h-11 w-full rounded-lg border bg-transparent p-2"/></label>
              <label className="text-xs font-semibold">Unit (optional)<input aria-label="Pantry unit" maxLength={30} value={inventoryDraft.unit} placeholder="e.g. g, jars" onChange={e=>setInventoryDraft(v=>({...v,unit:e.target.value}))} className="mt-1 min-h-11 w-full rounded-lg border bg-transparent p-2"/></label>
              <label className="text-xs font-semibold">Expiry (optional)<input aria-label="Pantry expiry" type="date" value={inventoryDraft.expiresOn} onChange={e=>setInventoryDraft(v=>({...v,expiresOn:e.target.value}))} className="mt-1 min-h-11 w-full rounded-lg border bg-transparent p-2"/></label>
            </div>
            <div className="mt-2 flex flex-wrap gap-2"><button type="button" disabled={inventoryBusy||!inventoryDraft.name.trim()} onClick={addInventory} className="min-h-11 rounded-lg bg-culinary-500 px-3 text-xs font-semibold text-slate-950 disabled:opacity-50">{editing?'Save item':'Add pantry item'}</button>{editing&&<button type="button" onClick={()=>{setEditing(null);setInventoryDraft({name:'',amount:'',unit:'',expiresOn:''});}} className="min-h-11 rounded-lg border px-3 text-xs">Cancel edit</button>}<button type="button" disabled={!pantryNames(inventory).length} onClick={()=>{setPantryInput(pantryNames(inventory).join(', '));setSubmittedPantry(pantryNames(inventory).join(', '));}} className="min-h-11 rounded-lg border px-3 text-xs font-semibold disabled:opacity-50">Match saved pantry</button></div>
            {inventoryStatus&&<p role="status" className="mt-2 text-xs">{inventoryStatus}</p>}
            <ul className="mt-3 grid max-h-52 gap-2 overflow-auto">
              {inventory.map(item=><li key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2 text-sm"><div className="min-w-0 flex-1"><strong className="break-words">{item.name}</strong><p className="break-words text-xs">{[item.amount,item.unit].filter(Boolean).join(' ')}{item.expiresOn?' · '+item.expiresOn:''}{pantryExpired(item)?' · Past expiry date':''}</p></div><button type="button" disabled={inventoryBusy} aria-label={'Edit '+item.name} onClick={()=>{setEditing(item.id);setInventoryDraft(item);}} className="min-h-11 px-2 text-xs font-semibold">Edit</button><button type="button" disabled={inventoryBusy} aria-label={'Remove '+item.name} onClick={()=>void saveInventory(inventory.filter(i=>i.id!==item.id))} className="min-h-11 px-2 text-xs font-semibold">Remove</button></li>)}
            </ul>
          </section>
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
            className="w-full flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-culinary-500 py-2.5 text-sm font-semibold text-slate-950 hover:bg-culinary-400 transition-colors"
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
                    dismiss();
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
    </dialog>
  );
};