import { canEditKitchen, flushKitchen } from '../utils/kitchenWriteGuard';
import React, { useRef, useState } from 'react';
import { Plus, Trash2, Dices, Recycle, ChevronLeft, ChevronRight } from 'lucide-react';
import { WeeklyPlan, Recipe } from '../types';
import { useAppStore } from '../store/useAppStore';
import { calculateInventoryReuseIndex } from '../utils/planOptimizer';
import { RecipePickerModal } from '../components/planner/RecipePickerModal';
import { PantryRouletteModal } from '../components/planner/PantryRouletteModal';
import { FlavorAnalyticsWidget } from '../components/planner/FlavorAnalyticsWidget';

const DAYS: (keyof WeeklyPlan)[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const MEALS: ('breakfast' | 'lunch' | 'dinner')[] = ['breakfast', 'lunch', 'dinner'];

export const MealPlannerPage: React.FC = () => {
  const { weeklyPlan, setMealPlanSlot, clearWeeklyPlan } = useAppStore();

  const [activeSlot, setActiveSlot] = useState<{ day: keyof WeeklyPlan; meal: 'breakfast' | 'lunch' | 'dinner' } | null>(null);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [isRouletteOpen, setIsRouletteOpen] = useState(false);
  const [pantrySuggestion, setPantrySuggestion] = useState<Recipe | null>(null);
  const weekRef = useRef<HTMLDivElement>(null);
  const [visibleDay, setVisibleDay] = useState(0);
  const scrollToDay = (index: number) => {
    const rail = weekRef.current;
    const card = rail?.children.item(index) as HTMLElement | null;
    if (!rail || !card) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    rail.scrollTo({ left: rail.scrollLeft + card.getBoundingClientRect().left - rail.getBoundingClientRect().left, behavior: reduce ? 'auto' : 'smooth' });
  };
  const syncDay = () => {
    const rail = weekRef.current;
    if (!rail) return;
    const left = rail.getBoundingClientRect().left;
    const cards = Array.from(rail.children);
    const nearest = cards.reduce((best, card, index) => Math.abs(card.getBoundingClientRect().left - left) < Math.abs(cards[best].getBoundingClientRect().left - left) ? index : best, 0);
    setVisibleDay(nearest);
  };
  const hasOpenSlot = DAYS.some(day => MEALS.some(meal => !weeklyPlan[day]?.[meal]));
  const hasMeals = DAYS.some(day => MEALS.some(meal => Boolean(weeklyPlan[day]?.[meal])));

  const optimization = calculateInventoryReuseIndex(weeklyPlan);

  const handleOpenPicker = async (day: keyof WeeklyPlan, meal: 'breakfast' | 'lunch' | 'dinner') => {
    if(!canEditKitchen())return;
    if (pantrySuggestion && !weeklyPlan[day]?.[meal]) {
      setMealPlanSlot(day, meal, pantrySuggestion);
      if(await flushKitchen())setPantrySuggestion(null);
      return;
    }
    setActiveSlot({ day, meal });
    setIsPickerOpen(true);
  };

  const handleAssignRecipe = async (recipe: Recipe) => {
    if(!canEditKitchen())return false;
    if(activeSlot){setMealPlanSlot(activeSlot.day,activeSlot.meal,recipe);return await flushKitchen();}
    return false;
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 pb-24">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-display font-bold text-slate-900 dark:text-white">
            7-Day Meal Planner & Optimization
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Organize weekly meals and minimize food waste with our Inventory Reuse Index.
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
            disabled={!hasMeals}
            onClick={() => {if(hasMeals && canEditKitchen() && window.confirm('Clear all planned meals? Your saved recipes and favorites will be kept.')) clearWeeklyPlan();}}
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

      {/* Analytics & Reuse Index Bar */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 text-culinary-600 dark:text-culinary-400 mb-2">
            <Recycle className="h-5 w-5" />
            <h3 className="text-md font-bold text-slate-900 dark:text-white">Inventory Reuse Score</h3>
          </div>
          <div className="text-3xl font-extrabold text-slate-900 dark:text-white">
            {optimization.reuseIndexScore}%
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {optimization.reusedIngredientsCount} overlapping ingredients reused across {optimization.totalRecipes} planned dishes.
          </p>
        </div>

        <div className="md:col-span-2">
          <FlavorAnalyticsWidget plan={weeklyPlan} />
        </div>
      </div>

      {/* 7-Day Grid */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 xl:hidden">
        <p className="text-xs text-slate-600 dark:text-slate-400">Swipe through your week or pick a day.</p>
        <div className="flex gap-1">
          <button type="button" aria-label="Previous day" disabled={visibleDay === 0} onClick={() => scrollToDay(visibleDay - 1)} className="grid min-h-[44px] min-w-[44px] place-items-center rounded-lg border border-slate-300 disabled:opacity-40 dark:border-slate-700"><ChevronLeft className="h-5 w-5"/></button>
          <button type="button" aria-label="Next day" disabled={visibleDay === DAYS.length - 1} onClick={() => scrollToDay(visibleDay + 1)} className="grid min-h-[44px] min-w-[44px] place-items-center rounded-lg border border-slate-300 disabled:opacity-40 dark:border-slate-700"><ChevronRight className="h-5 w-5"/></button>
        </div>
      </div>
      <div className="mb-3 grid grid-cols-7 gap-1 xl:hidden" aria-label="Choose meal plan day">
        {DAYS.map((day,index) => <button type="button" key={day} aria-label={`Show ${day}`} aria-current={index===visibleDay ? 'true' : undefined} onClick={() => scrollToDay(index)} className={`min-h-[44px] rounded-lg border text-xs font-bold uppercase ${index===visibleDay ? 'border-culinary-500 text-culinary-600 dark:text-culinary-400' : 'border-slate-200 dark:border-slate-800'}`}>{day}</button>)}
      </div>
      <div ref={weekRef} onScroll={syncDay} role="region" aria-label="Weekly meals" tabIndex={0} className="relative focus-visible:outline focus-visible:outline-2 focus-visible:outline-culinary-500 flex snap-x snap-proximity gap-4 overflow-x-auto pb-3 after:w-[14%] after:shrink-0 after:content-[''] sm:after:w-[56%] lg:after:w-[70%] xl:grid xl:grid-cols-7 xl:overflow-visible xl:pb-0 xl:after:hidden">
        {DAYS.map((day) => (
          <div key={day} className="w-[86%] shrink-0 snap-start sm:w-[44%] lg:w-[30%] xl:w-auto xl:min-w-0 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-bold uppercase tracking-wider text-culinary-600 dark:text-culinary-400 border-b pb-2 mb-3 dark:border-slate-800">
              {day}
            </h3>

            <div className="space-y-3">
              {MEALS.map((meal) => {
                const assigned = weeklyPlan[day][meal];
                return (
                  <div key={meal} className="rounded-xl border border-slate-100 bg-slate-50 p-2.5 dark:border-slate-800/80 dark:bg-slate-800/40">
                    <span className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">
                      {meal}
                    </span>

                    {assigned ? (
                      <div className="mt-1 flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1">
                          {assigned.title}
                        </span>
                        <button
                          aria-label={`Remove ${meal} on ${day}`}
                          onClick={() => setMealPlanSlot(day, meal, undefined)}
                          className="grid min-h-[44px] min-w-[44px] shrink-0 place-items-center text-slate-400 hover:text-red-400 ml-1"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        aria-label={`Add ${meal} on ${day}`}
                        onClick={() => handleOpenPicker(day, meal)}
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