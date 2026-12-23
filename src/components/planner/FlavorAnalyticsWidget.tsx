import { PieChart } from 'lucide-react';
import type { WeeklyPlan } from '../../types';
import { plannedCuisineMix } from '../../utils/mealPlannerState';

export function FlavorAnalyticsWidget({plan}:{plan:WeeklyPlan}) {
  const {total,cuisines}=plannedCuisineMix(plan);
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900" aria-label="Planned cuisine variety">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h3 className="flex items-center gap-2 text-md font-bold text-slate-900 dark:text-white">
          <PieChart aria-hidden="true" className="h-5 w-5 text-culinary-500"/> Planned cuisine variety
        </h3>
        <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">{total} planned {total===1?'meal':'meals'}</span>
      </div>
      {!total ? <p className="text-sm text-slate-600 dark:text-slate-300">Add meals to see your planned cuisine variety.</p> : (
        <div className="space-y-3">
          {cuisines.map(({cuisine,count})=>(
            <div key={cuisine} className="space-y-1">
              <div className="flex justify-between gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <span className="min-w-0 break-words">{cuisine}</span><span className="shrink-0">{count} of {total}</span>
              </div>
              <div aria-hidden="true" className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div className="h-full bg-culinary-500 rounded-full transition-all duration-500" style={{width:`${count/total*100}%`}}/>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
