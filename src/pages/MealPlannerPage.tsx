import { readView,writeView,validDay } from '../utils/kitchenViewSession';
import { canEditKitchen, flushKitchen } from '../utils/kitchenWriteGuard';
import React, { useRef, useState, useEffect, useLayoutEffect } from 'react';
import { Plus, Trash2, Dices, Recycle, ChevronLeft, ChevronRight, Sunrise, Sun, Moon, ShoppingBasket } from 'lucide-react';
import { Link } from 'react-router-dom';
import './kitchen-workspaces.css';
import { WeeklyPlan, Recipe } from '../types';
import { useAppStore } from '../store/useAppStore';
import { calculateInventoryReuseIndex } from '../utils/planOptimizer';
import { RecipePickerModal } from '../components/planner/RecipePickerModal';
import { PantryRouletteModal } from '../components/planner/PantryRouletteModal';
import { RecipeNutritionBadge } from '../components/recipes/RecipeNutritionBadge';
import { FlavorAnalyticsWidget } from '../components/planner/FlavorAnalyticsWidget';

const DAYS: (keyof WeeklyPlan)[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const MEALS: ('breakfast' | 'lunch' | 'dinner')[] = ['breakfast', 'lunch', 'dinner'];
const DAYS_LONG = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const MEAL_ICON = { breakfast: Sunrise, lunch: Sun, dinner: Moon };

export const MealPlannerPage: React.FC = () => {
  const { weeklyPlan:livePlan, setMealPlanSlot, clearWeeklyPlan } = useAppStore();
  const [holdingPlan,setHoldingPlan]=useState<{plan:WeeklyPlan;failed:boolean}|null>(null);
  const writeInProgress=useRef(false);
  const weeklyPlan=holdingPlan?.plan??livePlan;
  const guardedPlanEdit=async(action:()=>void)=>{
    if(writeInProgress.current||holdingPlan)return false;
    const before={plan:livePlan,failed:false};
    if(!canEditKitchen()){setHoldingPlan({...before,failed:true});return false;}
    writeInProgress.current=true;setHoldingPlan(before);
    try{action();if(!await flushKitchen()){setHoldingPlan({...before,failed:true});return false;}setHoldingPlan(null);return true;}
    catch{setHoldingPlan({...before,failed:true});return false;}
    finally{writeInProgress.current=false;}
  };

  const [activeSlot, setActiveSlot] = useState<{ day: keyof WeeklyPlan; meal: 'breakfast' | 'lunch' | 'dinner' } | null>(null);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [isRouletteOpen, setIsRouletteOpen] = useState(false);
  const [pantrySuggestion, setPantrySuggestion] = useState<Recipe | null>(null);
  const weekRef = useRef<HTMLDivElement>(null);
  const [visibleDay, setVisibleDay] = useState(()=>readView('planner-day',0,validDay));
  const visibleDayRef=useRef(visibleDay);
  const railWidth=useRef(0);
  const layoutAligning=useRef(false);
  useLayoutEffect(()=>{
    const rail=weekRef.current;if(!rail)return;
    let frame=0;
    // A desktop grid has no scroll offset. Re-align the preserved day when
    // returning to a rail or when card widths change; do not reinterpret a
    // browser's layout-induced scroll event as deliberate day navigation.
    const align=()=>{
      const width=rail.clientWidth;if(!width||width===railWidth.current)return;
      railWidth.current=width;layoutAligning.current=true;
      const card=rail.children.item(visibleDayRef.current) as HTMLElement|null;
      if(card&&rail.scrollWidth>width+1)rail.scrollTo({left:rail.scrollLeft+card.getBoundingClientRect().left-rail.getBoundingClientRect().left,behavior:'instant'});
      cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{layoutAligning.current=false;});
    };
    align();const observer=typeof ResizeObserver==='function'?new ResizeObserver(align):null;observer?.observe(rail);window.addEventListener('resize',align);
    return()=>{observer?.disconnect();window.removeEventListener('resize',align);cancelAnimationFrame(frame);};
  },[]);
  useEffect(()=>{
    const rail=weekRef.current;if(!rail)return;
    const wheel=(event:WheelEvent)=>{
      if(event.ctrlKey||event.metaKey||event.altKey||event.shiftKey||Math.abs(event.deltaX)>=Math.abs(event.deltaY)||!event.deltaY)return;
      if(event.target instanceof Element&&event.target.closest('input,textarea,select,[contenteditable=true],dialog'))return;
      const max=rail.scrollWidth-rail.clientWidth;if(max<2)return;
      const amount=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?rail.clientWidth:1);
      const next=Math.max(0,Math.min(max,rail.scrollLeft+amount));
      // At either boundary, return native vertical wheel control to the page.
      if(Math.abs(next-rail.scrollLeft)<1)return;
      event.preventDefault();rail.scrollLeft=next;
    };
    rail.addEventListener('wheel',wheel,{passive:false});return()=>rail.removeEventListener('wheel',wheel);
  },[]);
  const scrollToDay = (index: number) => {
    const rail = weekRef.current;
    const card = rail?.children.item(index) as HTMLElement | null;
    if (!rail || !card) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    rail.scrollTo({ left: rail.scrollLeft + card.getBoundingClientRect().left - rail.getBoundingClientRect().left, behavior: reduce ? 'auto' : 'smooth' });
  };
  const syncDay = () => {
    const rail = weekRef.current;
    if (!rail||layoutAligning.current||rail.clientWidth!==railWidth.current||rail.scrollWidth<=rail.clientWidth+1) return;
    const left = rail.getBoundingClientRect().left;
    const cards = Array.from(rail.children);
    const nearest = cards.reduce((best, card, index) => Math.abs(card.getBoundingClientRect().left - left) < Math.abs(cards[best].getBoundingClientRect().left - left) ? index : best, 0);
    visibleDayRef.current=nearest;setVisibleDay(nearest);writeView('planner-day',nearest);
  };
  const hasOpenSlot = DAYS.some(day => MEALS.some(meal => !weeklyPlan[day]?.[meal]));
  const hasMeals = DAYS.some(day => MEALS.some(meal => Boolean(weeklyPlan[day]?.[meal])));

  const optimization = calculateInventoryReuseIndex(weeklyPlan);
  const dayCounts = DAYS.map(day=>MEALS.filter(meal=>Boolean(weeklyPlan[day]?.[meal])).length);
  const mealsPlanned = dayCounts.reduce((sum,count)=>sum+count,0);

  const handleOpenPicker = async (day: keyof WeeklyPlan, meal: 'breakfast' | 'lunch' | 'dinner') => {
    if(holdingPlan||!canEditKitchen())return;
    if (pantrySuggestion && !weeklyPlan[day]?.[meal]) {
      if(await guardedPlanEdit(()=>setMealPlanSlot(day,meal,pantrySuggestion)))setPantrySuggestion(null);
      return;
    }
    setActiveSlot({ day, meal });
    setIsPickerOpen(true);
  };

  const handleAssignRecipe = async (recipe: Recipe) => {
    if(activeSlot){return await guardedPlanEdit(()=>setMealPlanSlot(activeSlot.day,activeSlot.meal,recipe));}
    return false;
  };

  return (
    <div className="df-workspace df-weekboard mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 pb-24">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-5">
        <div>
          <p className="df-work-kicker">KITCHEN / MENU BOARD</p>
          <h1 className="text-3xl font-display font-bold text-slate-900 dark:text-white">
            7-Day Meal Planner
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Put meals on your board. The shopping list follows your plan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => setIsRouletteOpen(true)}
            className="flex items-center gap-2 min-h-[44px] rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-culinary-500 dark:text-slate-950 dark:hover:bg-culinary-400 transition-colors"
          >
            <Dices className="h-4 w-4" /> Pantry Roulette
          </button>
          <button
            disabled={!hasMeals||!!holdingPlan}
            onClick={() => {if(hasMeals && !holdingPlan && canEditKitchen() && window.confirm('Clear all planned meals? Your saved recipes and favorites will be kept.')) void guardedPlanEdit(clearWeeklyPlan);}}
            className="flex items-center gap-2 min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Trash2 className="h-4 w-4 text-red-400" /> Clear Plan
          </button>
        </div>
      </div>

      {pantrySuggestion && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-culinary-500/40 p-4">
          <p role="status" className="text-sm">
            <strong>{pantrySuggestion.title}</strong> · {hasOpenSlot ? 'Choose an empty meal slot to add this recipe.' : 'Your week is full. Remove a meal to choose a slot.'}
          </p>
          <button type="button" onClick={() => setPantrySuggestion(null)} className="rounded-lg px-3 py-2 text-sm font-semibold">Cancel selection</button>
        </div>
      )}

      {/* Task-first board: pick a day or a meal before looking at insights. */}
      <div className="df-week-summary">
        <div><strong>{mealsPlanned} / 21</strong><span>meals planned</span></div>
        <span className="df-week-meter" aria-hidden="true">{Array.from({length:21},(_,index)=><i key={index} data-filled={index<mealsPlanned||undefined}/>)}</span>
        <Link className="df-work-link" to="/shopping"><ShoppingBasket size={17} aria-hidden="true"/> Shopping</Link>
      </div>
      {holdingPlan&&<p role={holdingPlan.failed?'alert':'status'} className="mb-3 text-sm">{holdingPlan.failed?'This meal-plan change was not confirmed saved. Your last confirmed plan is shown; reload after preserving other open work.':'Saving your meal plan…'}</p>}
      {/* 7-Day Grid */}
      <div className="df-week-pager mb-2 flex flex-wrap items-center justify-between gap-2 xl:hidden">
        <p className="text-sm font-semibold">Swipe your week <span className="df-week-note">or choose a day.</span></p>
        <div className="flex gap-1">
          <button type="button" aria-label="Previous day" disabled={visibleDay === 0} onClick={() => scrollToDay(visibleDay - 1)} className="grid min-h-[44px] min-w-[44px] place-items-center rounded-lg border border-slate-300 disabled:opacity-40 dark:border-slate-700"><ChevronLeft className="h-5 w-5"/></button>
          <button type="button" aria-label="Next day" disabled={visibleDay === DAYS.length - 1} onClick={() => scrollToDay(visibleDay + 1)} className="grid min-h-[44px] min-w-[44px] place-items-center rounded-lg border border-slate-300 disabled:opacity-40 dark:border-slate-700"><ChevronRight className="h-5 w-5"/></button>
        </div>
      </div>
      <div className="df-week-days mb-3 grid grid-cols-7 gap-1 xl:hidden" aria-label="Choose meal plan day">
        {DAYS.map((day,index) => <button type="button" key={day} aria-label={`Show ${day}`} aria-current={index===visibleDay ? 'true' : undefined} onClick={() => scrollToDay(index)} className={`min-h-[44px] rounded-lg border text-xs font-bold uppercase ${index===visibleDay ? 'border-culinary-500 text-culinary-600 dark:text-culinary-400' : 'border-slate-200 dark:border-slate-800'}`}><span>{day}</span><small>{dayCounts[index]}/3</small></button>)}
      </div>
      <div ref={weekRef} onScroll={syncDay} role="region" aria-label="Weekly meals" tabIndex={0} onKeyDown={event=>{if(event.target!==weekRef.current)return;let day=visibleDay;if(event.key==='ArrowLeft')day--;else if(event.key==='ArrowRight')day++;else if(event.key==='Home')day=0;else if(event.key==='End')day=6;else return;event.preventDefault();scrollToDay(Math.max(0,Math.min(6,day)));}} className="df-week-rail relative focus-visible:outline focus-visible:outline-2 focus-visible:outline-culinary-500 flex snap-x snap-proximity gap-4 overflow-x-auto pb-3 after:w-[14%] after:shrink-0 after:content-[''] sm:after:w-[56%] lg:after:w-[70%] xl:grid xl:grid-cols-7 xl:overflow-visible xl:pb-0 xl:after:hidden">
        {DAYS.map((day,index) => (
          <div key={day} className="df-week-card w-[86%] shrink-0 snap-start sm:w-[44%] lg:w-[30%] xl:w-auto xl:min-w-0 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="df-week-card-head"><h3>{DAYS_LONG[index]}</h3><span>{dayCounts[index]}/3</span></div>

            <div className="space-y-3">
              {MEALS.map((meal) => {
                const assigned = weeklyPlan[day][meal];
                const Icon = MEAL_ICON[meal];
                return (
                  <div key={meal} className="df-meal-slot rounded-lg border border-slate-100 bg-slate-50 p-2.5 dark:border-slate-800/80 dark:bg-slate-800/40" data-assigned={Boolean(assigned)||undefined}>
                    <span className="df-meal-kind"><Icon size={15} aria-hidden="true"/>{meal}</span>

                    {assigned ? (
                      <div className="mt-1 flex items-center justify-between">
                        <button type="button" aria-label={`Change ${meal} on ${day}: ${assigned.title}`} onClick={()=>handleOpenPicker(day,meal)} disabled={!!holdingPlan} className="df-meal-assigned text-left text-sm font-bold min-h-[44px] min-w-0 grow" title="Change planned meal">
                          {assigned.title}<span>Change ↗</span>
                        </button>
                        <button
                          aria-label={`Remove ${meal} on ${day}`}
                          onClick={() => void guardedPlanEdit(()=>setMealPlanSlot(day,meal,undefined))} disabled={!!holdingPlan}
                          className="grid min-h-[44px] min-w-[44px] shrink-0 place-items-center text-slate-400 hover:text-red-400 ml-1"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        aria-label={`Add ${meal} on ${day}`}
                        onClick={() => handleOpenPicker(day, meal)} disabled={!!holdingPlan}
                        className="mt-1 flex w-full items-center justify-center gap-1 min-h-[44px] rounded-lg border border-dashed border-slate-300 py-1.5 text-xs font-medium text-slate-500 hover:border-culinary-500 hover:text-culinary-600 dark:border-slate-700 dark:text-slate-400 transition-colors"
                      >
                        <Plus className="h-3 w-3" /> Add
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Insights follow the board so the primary task is never below the fold. */}
      <section className="df-week-insights" aria-labelledby="df-week-insights-title">
        <div className="df-week-insights-head"><p className="df-work-kicker">PLAN / INSIGHTS</p><h2 id="df-week-insights-title">Make the most of your week</h2></div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 text-culinary-600 dark:text-culinary-400 mb-2">
            <Recycle className="h-5 w-5" />
            <h3 className="text-md font-bold text-slate-900 dark:text-white">Inventory Reuse Score</h3>
          </div>
          <div className="text-3xl font-extrabold text-slate-900 dark:text-white">
            {hasMeals ? `${optimization.reuseIndexScore}%` : '—'}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {hasMeals ? `${optimization.reusedIngredientsCount} ingredients recur across ${optimization.totalRecipes} planned meals. This is a planning index, not measured food waste.` : 'Add meals to see the inventory reuse index.'}
          </p>
        </div>

        <div className="md:col-span-2">
          <FlavorAnalyticsWidget plan={weeklyPlan} />
          {hasMeals&&<RecipeNutritionBadge context="planned recipes" ingredients={Object.values(weeklyPlan).flatMap(day=>MEALS.flatMap(meal=>day?.[meal]?.ingredients??[]))}/>}
        </div>
      </div>

      </section>

      {/* Picker Modal */}
      {activeSlot && (
        <RecipePickerModal
          isOpen={isPickerOpen}
          onClose={() => setIsPickerOpen(false)}
          onSelectRecipe={handleAssignRecipe}
          dayLabel={activeSlot.day}
          mealTypeLabel={activeSlot.meal}
        />
      )}

      {/* Pantry Roulette Modal */}
      <PantryRouletteModal
        isOpen={isRouletteOpen}
        onClose={() => setIsRouletteOpen(false)}
        onSelectRecipe={setPantrySuggestion}
      />
    </div>
  );
};