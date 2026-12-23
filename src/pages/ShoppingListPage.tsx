import { canEditKitchen, flushKitchen } from '../utils/kitchenWriteGuard';
import React, { useState, useEffect, useRef } from 'react';
import { ShoppingCart, CheckSquare, Square, Trash2, Printer, Copy, Check, Plus, SlidersHorizontal, ChevronDown } from 'lucide-react';
import { Link } from 'react-router-dom';
import './kitchen-workspaces.css';
import { useAppStore } from '../store/useAppStore';
import { aggregateRecipeIngredients } from '../utils/aggregator';
import { Recipe } from '../types';

import { createPantryCoverage } from '../utils/pantryCoverage';
import { combineShoppingItems, shoppingListText, type CustomShoppingItem } from '../utils/shoppingList';

export const ShoppingListPage: React.FC = () => {
  const { weeklyPlan, checkedShoppingItems: liveChecks, toggleShoppingItem, clearCheckedShoppingItems, customShoppingItems: liveItems, addCustomShoppingItem, removeCustomShoppingItem } = useAppStore();
  const pantry=useAppStore(s=>s.pantryItems);
  const [copyState, setCopyState] = useState<'idle' | 'copying' | 'copied' | 'failed'>('idle');
  const copyReset = useRef<number>();
  const quickName = useRef<HTMLInputElement>(null);
  const aisleRefs = useRef(new Map<string, HTMLDivElement>());
  useEffect(() => () => window.clearTimeout(copyReset.current), []);

  const [holding,setHolding]=useState<{checks:Record<string,boolean>;items:CustomShoppingItem[];failed:boolean}|null>(null);
  const writeInProgress=useRef(false);
  const checkedShoppingItems=holding?.checks??liveChecks;
  const customItems=holding?.items??liveItems;
  const guardedEdit=async(action:()=>void)=>{
    if(writeInProgress.current||holding)return false;
    const before={checks:liveChecks,items:liveItems,failed:false};
    if(!canEditKitchen()){setHolding({...before,failed:true});return false;}
    writeInProgress.current=true;setHolding(before);
    try{action();const saved=await flushKitchen();if(!saved){setHolding({...before,failed:true});return false;}setHolding(null);return true;}
    catch{setHolding({...before,failed:true});return false;}
    finally{writeInProgress.current=false;}
  };
  const [newItemName, setNewItemName] = useState('');
  const [newItemCategory, setNewItemCategory] = useState('Pantry & Household');
  const [newItemAmount, setNewItemAmount] = useState('1');
  const [newItemUnit, setNewItemUnit] = useState('');

  const handleAddCustomItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (holding||!newItemName.trim() || customItems.length >= 2000) return;

    const newItem: CustomShoppingItem = {
      id: `custom-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`,
      name: newItemName.trim(),
      category: newItemCategory.trim() || 'Pantry & Household',
      amount: newItemAmount.trim() || '1',
      unit: newItemUnit.trim() || '',
    };

    const submitted=newItemName;
    if(await guardedEdit(()=>addCustomShoppingItem(newItem))){setNewItemName(value=>value===submitted?'':value);quickName.current?.focus({preventScroll:true});}
  };

  const handleRemoveCustomItem = (id: string) => {
    void guardedEdit(()=>removeCustomShoppingItem(id));
  };

  // Safely extract all recipes assigned across the weekly plan
  const allWeeklyRecipes: Recipe[] = [];
  if (weeklyPlan) {
    Object.values(weeklyPlan).forEach((dayMeals) => {
      if (dayMeals) {
        if (dayMeals.breakfast) allWeeklyRecipes.push(dayMeals.breakfast);
        if (dayMeals.lunch) allWeeklyRecipes.push(dayMeals.lunch);
        if (dayMeals.dinner) allWeeklyRecipes.push(dayMeals.dinner);
      }
    });
  }

  const combinedCategories = combineShoppingItems(aggregateRecipeIngredients(allWeeklyRecipes), customItems);
  const coverageFor=createPantryCoverage([...combinedCategories.values()].flat(),pantry);
  let totalItemsCount = 0;
  let checkedCount = 0;
  for (const items of combinedCategories.values()) {
    totalItemsCount += items.length;
    checkedCount += items.filter(({ id }) => checkedShoppingItems[id]).length;
  }

  const remainingCount = totalItemsCount - checkedCount;
  const aisles = Array.from(combinedCategories).filter(([, items]) => items.length > 0);
  const jumpAisle = (category: string) => aisleRefs.current.get(category)?.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  const progressPercentage = totalItemsCount > 0 ? Math.round((checkedCount / totalItemsCount) * 100) : 0;

  const handleCopyTextList = async () => {
    window.clearTimeout(copyReset.current);
    setCopyState('copying');
    try {
      await navigator.clipboard.writeText(shoppingListText(combinedCategories, checkedShoppingItems));
      setCopyState('copied');
      copyReset.current = window.setTimeout(() => setCopyState('idle'), 2000);
    } catch {
      setCopyState('failed');
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="df-workspace df-basket mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-8 pb-24 print:p-0">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-5 print:mb-4">
        <div>
          <p className="df-work-kicker print:hidden">MARKET / YOUR BASKET</p>
          <h1 className="text-3xl font-display font-bold text-slate-900 dark:text-white print:text-black">
            Smart Grocery List
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 print:hidden">
            Check off the week’s ingredients, aisle by aisle. Add anything missing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 print:hidden">
          {totalItemsCount > 0 && (
            <>
              <button
                onClick={handleCopyTextList}
                disabled={copyState === 'copying'||!!holding}
                className="flex items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors"
              >
                {copyState === 'copied' ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                <span>{copyState === 'copied' ? 'Copied' : copyState === 'copying' ? 'Copying…' : 'Copy List'}</span>
              </button>

              <button
                onClick={handlePrint} disabled={!!holding}
                className="flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-culinary-500 dark:text-slate-950 dark:hover:bg-culinary-400 transition-colors"
              >
                <Printer className="h-4 w-4" /> Print List
              </button>
            </>
          )}

          {checkedCount > 0 && (
            <button
              onClick={()=>void guardedEdit(clearCheckedShoppingItems)} disabled={!!holding}
              className="flex items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors"
            >
              <Trash2 className="h-4 w-4 text-red-400" /> Reset Checks
            </button>
          )}
        </div>
      </div>

      {holding&&<p role={holding.failed?'alert':'status'} className="mb-4 text-sm print:hidden">{holding.failed?'This grocery change was not confirmed saved. Your last confirmed list is shown; reload after preserving other open work.':'Saving your grocery list…'}</p>}

      {copyState === 'failed' && <p role="status" className="mb-4 text-sm text-slate-700 dark:text-slate-300 print:hidden">Could not copy the list. Check your browser’s clipboard permission or use Print List.</p>}

      {totalItemsCount > 0 && (
        <section className="df-basket-progress print:hidden" aria-label="Checklist Progress">
          <div><strong>{remainingCount} to get</strong><span>{checkedCount} of {totalItemsCount} checked · {percentageString(checkedCount,totalItemsCount)}%</span></div>
          <progress value={checkedCount} max={totalItemsCount} aria-label="Shopping checklist progress"/>
        </section>
      )}

      {/* Quick add keeps the list visible; expand only when quantity or aisle is needed. */}
      <form onSubmit={handleAddCustomItem} className="df-basket-quick print:hidden" aria-label="Add Shopping Item">
        <div className="df-basket-compose">
          <input ref={quickName} type="text" required aria-label="Item name" maxLength={160} value={newItemName}
            onChange={(e)=>setNewItemName(e.target.value)} placeholder="Add milk, eggs, coffee…" className="df-work-input"/>
          <button type="submit" className="df-work-primary" disabled={!!holding||!newItemName.trim() || customItems.length>=2000}>
            <Plus className="h-4 w-4" aria-hidden="true"/> Add Item
          </button>
        </div>
        <details className="df-basket-advanced">
          <summary><SlidersHorizontal size={16} aria-hidden="true"/> Aisle & quantity <span>{newItemCategory || 'Pantry & Household'} · {newItemAmount || '1'} {newItemUnit}</span><ChevronDown size={16} aria-hidden="true"/></summary>
          <div className="df-basket-fields">
            <label>Aisle<input type="text" aria-label="Category" maxLength={80} value={newItemCategory} onChange={(e)=>setNewItemCategory(e.target.value)} placeholder="Dairy" className="df-work-input"/></label>
            <label>Quantity<input type="text" aria-label="Quantity" maxLength={40} value={newItemAmount} onChange={(e)=>setNewItemAmount(e.target.value)} placeholder="1" className="df-work-input"/></label>
            <label>Unit<input type="text" aria-label="Unit (optional)" maxLength={40} value={newItemUnit} onChange={(e)=>setNewItemUnit(e.target.value)} placeholder="g, ml…" className="df-work-input"/></label>
          </div>
        </details>
      </form>

      {aisles.length > 1 && (
        <nav className="df-aisle-rail print:hidden" aria-label="Jump to grocery aisle">
          <span>Aisles</span>{aisles.map(([category,items])=><button type="button" key={category} onClick={()=>jumpAisle(category)}>{category}<small>{items.filter(i=>!checkedShoppingItems[i.id]).length}</small></button>)}
        </nav>
      )}

      {/* Empty State */}
      {totalItemsCount === 0 && (
        <div className="df-basket-empty rounded-2xl border border-dashed border-slate-300 p-6 text-center dark:border-slate-800 my-4">
          <ShoppingCart className="mx-auto h-12 w-12 text-slate-400 mb-3" />
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">Your Shopping List is Empty</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Add a grocery above or plan a meal to fill your basket automatically.
          </p>
          <Link to="/planner" className="df-work-link mt-3 inline-flex">Open meal planner →</Link>
        </div>
      )}

      {/* Categorized List */}
      <div className="space-y-4">
        {Array.from(combinedCategories).map(([category, items]) => {
          if (!items || items.length === 0) return null;

          return (
            <div
              key={category}
              ref={el => {if(el)aisleRefs.current.set(category,el);else aisleRefs.current.delete(category)}}
              className="df-basket-aisle rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 print:shadow-none print:border-b print:rounded-none"
            >
              <h3 className="text-md font-bold uppercase tracking-wider text-culinary-600 dark:text-culinary-400 mb-4 print:text-black">
                {category} <span className="df-basket-aisle-count">{items.filter(item=>!checkedShoppingItems[item.id]).length} left</span>
              </h3>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((item) => {
                  const isChecked = !!checkedShoppingItems[item.id];
                  const isCustom = item.id.startsWith('custom-');
                  const coverage=coverageFor(item);

                  return (
                    <div
                      key={item.id}
                      className={`flex items-center justify-between py-2 transition-colors gap-2 ${
                        isChecked ? 'df-basket-checked line-through' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => void guardedEdit(()=>toggleShoppingItem(item.id))}
                        disabled={!!holding}
                        aria-busy={!!holding&&!holding.failed}
                        aria-pressed={isChecked}
                        className="flex min-h-11 min-w-0 grow items-center gap-3 rounded-lg text-left print:min-h-0"
                      >
                        {isChecked ? <CheckSquare className="h-5 w-5 shrink-0 text-culinary-500 print:hidden" aria-hidden="true" /> : <Square className="h-5 w-5 shrink-0 text-slate-400 print:hidden" aria-hidden="true" />}
                        <span className="text-sm font-semibold text-slate-900 dark:text-white print:text-black break-words min-w-0">
                          {item.name}
                          {coverage.known&&<small className="block text-xs font-medium text-emerald-700 dark:text-emerald-300 print:hidden">{coverage.covered?'Saved pantry amount covers matching groceries · tap to check':'In saved pantry · check quantity'}</small>}
                        </span>
                      </button>

                      <div className="flex items-center gap-3">
                        <span className="text-sm font-bold text-culinary-600 dark:text-culinary-400 print:text-black">
                          {item.amount} {item.unit}
                        </span>

                        {isCustom && (
                          <button
                            type="button" onClick={() => handleRemoveCustomItem(item.id)} disabled={!!holding}
                            aria-label={`Delete ${item.name}`}
                            title="Delete custom item"
                            className="text-slate-400 hover:text-red-400 transition-colors print:hidden min-h-11 min-w-11 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

function percentageString(checked: number, total: number) {
  return total > 0 ? Math.round((checked / total) * 100) : 0;
}
