import { canEditKitchen, flushKitchen } from '../utils/kitchenWriteGuard';
import { importReviewedRecipe,closeMatchingReview,hasProviderImportLock } from '../utils/reviewedRecipeImport';
import { fallbackRecipeCover, recipeCover } from '../utils/recipeCover';
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Search, Globe, Plus, CheckCircle2, Loader2, Utensils } from 'lucide-react';
import { searchMealRecipes,normalizeMealSearchQuery,MEAL_SEARCH_LIMITS,type MealSearchResult } from '../utils/mealExplorer';
import { RecipeNutritionBadge } from '../components/recipes/RecipeNutritionBadge';
import { ProviderRecipeReview } from '../components/recipes/ProviderRecipeReview';
import type { MealRecipeDraft } from '../utils/recipeNormalizer';
import { useAppStore } from '../store/useAppStore';
import { Recipe } from '../types';

export const GlobalSearchPage: React.FC = () => {
  const [query, setQuery] = useState('');
  const [recipes, setRecipes] = useState<MealRecipeDraft[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [result,setResult] = useState<MealSearchResult|null>(null);
  const [submittedQuery,setSubmittedQuery] = useState('');
  const request = useRef<{term:string,controller:AbortController}|null>(null);
  useEffect(()=>()=>{request.current?.controller.abort();request.current=null;},[]);
  function cancelSearch(){
    const pending=request.current;if(!pending)return;
    request.current=null;pending.controller.abort();setIsLoading(false);setResult(null);setSubmittedQuery('');
  }
  function changeQuery(value:string){
    setQuery(value);
    if(request.current&&normalizeMealSearchQuery(value)!==request.current.term)cancelSearch();
  }
  const [review,setReview]=useState<{id:string;token:string}|null>(null);
  const savingRef=useRef<string|null>(null),[saving,setSaving]=useState(false);
  const customRecipes = useAppStore((state) => state.customRecipes || []);
  // A persist failure may leave an optimistic local record visible. Do not
  // label it imported until the actual local snapshot confirms the identity.
  const durableIds=useMemo(()=>{
    if(!recipes.length)return new Set<string>();
    try{const records=JSON.parse(localStorage.getItem('dinerforged-v2-storage')??'null')?.state?.customRecipes;return new Set<string>(Array.isArray(records)?records.filter(r=>typeof r?.id==='string').map(r=>r.id):[]);}catch{return new Set<string>();}
  },[customRecipes,saving,recipes]);


  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();if(savingRef.current)return;
    const term=normalizeMealSearchQuery(query);if(!term||request.current?.term===term)return;
    cancelSearch();const pending={term,controller:new AbortController()};request.current=pending;
    setReview(null);setSubmittedQuery(term);setResult(null);setRecipes([]);setIsLoading(true);
    try {
      const next=await searchMealRecipes(term,{signal:pending.controller.signal});
      if(request.current!==pending)return;
      setRecipes(next.recipes);setResult(next);
    } catch {
      if(request.current!==pending||pending.controller.signal.aborted)return;
      setRecipes([]);setResult({recipes:[],status:'unavailable',limited:false});
    } finally {
      if(request.current===pending){request.current=null;setIsLoading(false);}
    }
  };

  const handleImportRecipe=async(recipe:Recipe,token:string):Promise<boolean>=>{
   if(savingRef.current)return false;
   savingRef.current=token;setSaving(true);
   try{
    const outcome=await importReviewedRecipe(recipe,{hasLock:hasProviderImportLock,canEdit:canEditKitchen,flush:flushKitchen,addIfAbsent:r=>useAppStore.getState().importCustomRecipeIfAbsent(r),readRaw:()=>localStorage.getItem('dinerforged-v2-storage')});
    if(outcome==='unsupported')throw Error('This browser cannot safely coordinate recipe imports across tabs. Your review is kept; download it for manual entry.');
    if(outcome==='exists')throw Error('A recipe with this identity is already in the cookbook. It was not replaced. Your review remains here.');
    return outcome==='saved';
   }finally{if(savingRef.current===token){savingRef.current=null;setSaving(false);}}
  };
  const openReview=(id:string)=>{if(!savingRef.current)setReview({id,token:crypto.randomUUID()});};
  const closeReview=(token:string)=>setReview(current=>closeMatchingReview(current,token));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-6">
        <div className="flex items-center gap-2.5 text-culinary-500 font-bold text-sm tracking-wide uppercase">
          <Globe className="h-5 w-5" />
          <span>Global Culinary Explorer</span>
        </div>
        <h1 className="text-3xl font-display font-bold text-slate-900 dark:text-white mt-1">
          Global Recipe Search
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Search world recipes by name, ingredient (e.g. "palak", "chicken", "paneer"), or keyword.
        </p>
      </div>

      <form onSubmit={handleSearch} className="flex gap-3 max-w-2xl">
        <div className="relative flex-1">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
          <input
            type="text"
            value={query}
            disabled={saving} onChange={(e) => changeQuery(e.target.value)}
            aria-label="Search recipes or ingredients worldwide" maxLength={MEAL_SEARCH_LIMITS.query}
            placeholder="Search recipes or ingredients (e.g., palak, lasagna, curry)..."
            className="w-full rounded-2xl border border-slate-200 bg-white pl-12 pr-4 py-3.5 text-sm text-slate-900 shadow-sm focus:border-culinary-500 focus:outline-none focus:ring-2 focus:ring-culinary-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
          />
        </div>
        <button
          type="submit"
          disabled={saving||!query.trim()||isLoading&&normalizeMealSearchQuery(query)===submittedQuery}
          className="flex items-center justify-center gap-2 rounded-2xl bg-culinary-500 px-6 py-3.5 text-sm font-bold text-slate-950 hover:bg-culinary-400 transition-colors disabled:opacity-50 shadow-lg shadow-culinary-500/20"
        >
          {isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Search className="h-5 w-5" />}
          <span>Search</span>
        </button>
      </form>
      {isLoading&&<button type="button" onClick={cancelSearch} className="min-h-[44px] rounded-xl border border-slate-300 px-4 text-sm dark:border-slate-600">Cancel search</button>}
      {result&&recipes.length>0&&<div role="status" className="rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700">
        {recipes.length} {recipes.length===1?'recipe':'recipes'} for “{submittedQuery}”.
        {result.status==='partial'?' Some provider results could not be retrieved. Available recipes are shown.':''}
        {result.limited?' Showing a bounded selection from this provider. Refine your search for other matches.':''}
      </div>}

      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-20 text-slate-400 gap-3">
          <Loader2 className="h-10 w-10 animate-spin text-culinary-500" />
          <p className="text-sm font-medium">Searching TheMealDB…</p>
        </div>
      ) : recipes.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {recipes.map((recipe) => {
            const localExists=customRecipes.some(r=>r.id===recipe.id);
            const isImported=localExists&&durableIds.has(recipe.id);

            return (
              <div
                key={recipe.id}
                className="flex flex-col rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm hover:shadow-xl dark:border-slate-800 dark:bg-slate-900 transition-all duration-300"
              >
                <div className="relative h-48 w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                  <img
                    src={recipeCover(recipe.imageUrl)} onError={fallbackRecipeCover} referrerPolicy="no-referrer"
                    alt={recipe.title} loading="lazy" decoding="async"
                    className="h-full w-full object-cover transition-transform duration-500 hover:scale-105"
                  />
                  <span className="absolute top-3 right-3 rounded-full bg-slate-950/70 backdrop-blur-md px-3 py-1 text-xs font-bold text-culinary-400 border border-slate-700/50">
                    {recipe.cuisine}
                  </span>
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div>
                    <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white line-clamp-1">
                      {recipe.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 line-clamp-2">
                      {recipe.originStory}
                    </p>
                  </div>

                  <RecipeNutritionBadge ingredients={recipe.ingredients} />
                  <p className="text-xs">Time, servings and difficulty: not provided.</p>

                  <button
                    onClick={() => openReview(recipe.id)}
                    disabled={localExists||saving}
                    className={`w-full flex items-center justify-center gap-2 rounded-xl py-3 text-xs font-bold transition-all shadow-sm ${
                      isImported
                        ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 cursor-default'
                        : 'bg-culinary-500 text-slate-950 hover:bg-culinary-400'
                    }`}
                  >
                    {localExists&&review?.id===recipe.id ? <span>Review in progress</span> : localExists&&!isImported ? <span>Local change not yet verified</span> : isImported ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Imported to Cookbook</span>
                      </>
                    ) : (
                      <>
                        <Plus className="h-4 w-4" />
                        <span>Review and import</span>
                      </>
                    )}
                  </button>
                  {review?.id===recipe.id&&<ProviderRecipeReview key={review.token} draft={recipe} onSave={r=>handleImportRecipe(r,review.token)} onClose={()=>closeReview(review.token)}/>}
                </div>
              </div>
            );
          })}
        </div>
      ) : result ? (
        <div className="text-center py-20 text-slate-400 space-y-2">
          <Utensils className="h-10 w-10 mx-auto opacity-40" />
          {result.status==='unavailable'?<p role="status" className="text-sm font-medium">Could not complete the recipe search. The provider is unavailable or returned an invalid response. Your cookbook is unchanged; try again online.</p>:<p role="status" className="text-sm font-medium">No recipes found for “{submittedQuery}”. Try another term.</p>}
        </div>
      ) : (
        <div className="text-center py-20 text-slate-400 space-y-2">
          <Globe className="h-12 w-12 mx-auto text-culinary-500/40" />
          <p className="text-sm font-medium">Type any ingredient or dish name to explore world recipes instantly.</p>
        </div>
      )}
    </div>
  );
};
