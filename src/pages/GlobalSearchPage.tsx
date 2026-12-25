import { canEditKitchen, flushKitchen } from '../utils/kitchenWriteGuard';
import { importReviewedRecipe,closeMatchingReview,hasProviderImportLock } from '../utils/reviewedRecipeImport';
import { fallbackRecipeCover, recipeCover } from '../utils/recipeCover';
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Search, Globe, Plus, CheckCircle2, Loader2, Utensils } from 'lucide-react';
import { normalizeMealSearchQuery,MEAL_SEARCH_LIMITS } from '../utils/mealExplorer';
import { RECIPE_SOURCES,SOURCE_LABELS,discoverRecipes,discoveryItems,filterDiscoveryItems,filterOptions,INITIAL_DISCOVERY_FILTERS,type DiscoveryResult,type DiscoveryFilters,type RecipeSource,type SearchMode } from '../utils/globalRecipeSearch';
import { RecipeNutritionBadge } from '../components/recipes/RecipeNutritionBadge';
import { ProviderRecipeReview } from '../components/recipes/ProviderRecipeReview';
import { useAppStore } from '../store/useAppStore';
import { Recipe } from '../types';

export const GlobalSearchPage: React.FC = () => {
  const [query, setQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [result,setResult] = useState<DiscoveryResult|null>(null);
  const [sources,setSources]=useState<RecipeSource[]>([...RECIPE_SOURCES]);
  const [mode,setMode]=useState<SearchMode>('dish');
  const [filters,setFilters]=useState<DiscoveryFilters>(INITIAL_DISCOVERY_FILTERS);
  const [page,setPage]=useState(1);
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
  function changeSource(source:RecipeSource){cancelSearch();setResult(null);setSubmittedQuery('');setSources(current=>current.includes(source)?current.filter(x=>x!==source):[...current,source]);setFilters(INITIAL_DISCOVERY_FILTERS);setPage(1);}
  function changeMode(next:SearchMode){cancelSearch();setResult(null);setSubmittedQuery('');setMode(next);setFilters(INITIAL_DISCOVERY_FILTERS);setPage(1);}
  const [review,setReview]=useState<{id:string;token:string}|null>(null);
  const savingRef=useRef<string|null>(null),[saving,setSaving]=useState(false);
  const customRecipes = useAppStore((state) => state.customRecipes || []);
  // A persist failure may leave an optimistic local record visible. Do not
  // label it imported until the actual local snapshot confirms the identity.
  const durableIds=useMemo(()=>{
    if(!result?.recipes.length)return new Set<string>();
    try{const records=JSON.parse(localStorage.getItem('dinerforged-v2-storage')??'null')?.state?.customRecipes;return new Set<string>(Array.isArray(records)?records.filter(r=>typeof r?.id==='string').map(r=>r.id):[]);}catch{return new Set<string>();}
  },[customRecipes,saving,result]);
  const items=useMemo(()=>discoveryItems(result),[result]);
  const visible=useMemo(()=>filterDiscoveryItems(items,filters,durableIds),[items,filters,durableIds]);
  const pages=Math.max(1,Math.ceil(visible.length/24));
  const currentPage=Math.min(page,pages);
  const shown=visible.slice((currentPage-1)*24,currentPage*24);
  const filteredOut=items.length-visible.length;
  const filterCount=Object.keys(INITIAL_DISCOVERY_FILTERS).filter(key=>key!=='sort'&&filters[key as keyof DiscoveryFilters]!==INITIAL_DISCOVERY_FILTERS[key as keyof DiscoveryFilters]).length;
  const field='min-h-[44px] w-full rounded-xl border border-slate-400 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-500 dark:bg-slate-900 dark:text-white';
  function setFilter<K extends keyof DiscoveryFilters>(key:K,value:DiscoveryFilters[K]){setFilters(current=>({...current,[key]:value}));setPage(1);}


  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();if(savingRef.current||review)return;
    const term=normalizeMealSearchQuery(query);if(!term||!sources.length||request.current?.term===term)return;
    cancelSearch();const pending={term,controller:new AbortController()};request.current=pending;
    setReview(null);setSubmittedQuery(term);setResult(null);setFilters(INITIAL_DISCOVERY_FILTERS);setPage(1);setIsLoading(true);
    try {
      const next=await discoverRecipes(term,sources,mode,pending.controller.signal);
      if(request.current!==pending)return;
      setResult(next);
    } catch {
      if(request.current!==pending||pending.controller.signal.aborted)return;
      setResult({recipes:[],references:[],sources:sources.map(source=>({source,status:'unavailable',count:0,limited:false}))});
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
          Discover recipes and community cookbook references. Review supported recipes before importing; other sources link to their published methods.
        </p>
      </div>

      <section aria-label="Search settings" className="space-y-4 rounded-2xl border border-slate-400 bg-white p-4 dark:border-slate-600 dark:bg-slate-900">
        <fieldset disabled={saving||!!review}>
          <legend className="text-sm font-bold mb-2">Search sources</legend>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {RECIPE_SOURCES.map(source=><label key={source} className="flex min-h-[44px] items-start gap-2 rounded-xl border border-slate-400 p-3 text-sm dark:border-slate-500">
              <input type="checkbox" className="mt-1 h-4 w-4 accent-emerald-700" checked={sources.includes(source)} onChange={()=>changeSource(source)}/>
              <span><strong className="block">{SOURCE_LABELS[source]}</strong><span className="text-xs text-slate-600 dark:text-slate-300">{source==='mealdb'?'Personal/educational lookup · review import':source==='forkue'?'Free CC BY 4.0 cards · source links':source==='open-corpus'?'Free CC BY-SA · attributed source links':'Free community references · source links'}</span></span>
            </label>)}
          </div>
        </fieldset>
        <div className="max-w-sm">
          <label className="block text-sm font-semibold" htmlFor="global-search-mode">Search type</label>
          <select id="global-search-mode" className={field} value={mode} disabled={saving||!!review} onChange={e=>changeMode(e.target.value as SearchMode)}>
            <option value="dish">Dish or keyword</option><option value="ingredients">Ingredients (comma-separated)</option>
          </select>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-300">Only the text you submit is sent to the selected providers. Your pantry and saved recipes stay local. TheMealDB supports single-ingredient lookup; Forkue and Open Recipe Corpus accept multiple ingredients; Wikibooks searches page titles and text.</p>
      <form onSubmit={handleSearch} className="flex flex-wrap sm:flex-nowrap gap-3 max-w-2xl">
        <div className="relative min-w-0 flex-1 basis-[200px]">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
          <input
            type="text"
            value={query}
            disabled={saving||!!review} onChange={(e) => changeQuery(e.target.value)}
            aria-label="Search recipes or ingredients worldwide" maxLength={MEAL_SEARCH_LIMITS.query}
            placeholder="Search recipes or ingredients (e.g., palak, lasagna, curry)..."
            className="w-full rounded-2xl border border-slate-200 bg-white pl-12 pr-4 py-3.5 text-sm text-slate-900 shadow-sm focus:border-culinary-500 focus:outline-none focus:ring-2 focus:ring-culinary-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
          />
        </div>
        <button
          type="submit"
          disabled={saving||!!review||!sources.length||!query.trim()||isLoading&&normalizeMealSearchQuery(query)===submittedQuery}
          className="flex items-center justify-center gap-2 rounded-2xl bg-culinary-500 px-6 py-3.5 text-sm font-bold text-slate-950 hover:bg-culinary-400 transition-colors disabled:opacity-50 shadow-lg shadow-culinary-500/20"
        >
          {isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Search className="h-5 w-5" />}
          <span>Search</span>
        </button>
      </form>
      {!sources.length&&<p role="status" className="text-sm">Select at least one source to search.</p>}
      {!!review&&<p className="text-sm">Close the open recipe review before beginning a new search or changing filters.</p>}
      </section>
      {isLoading&&<button type="button" onClick={cancelSearch} className="min-h-[44px] rounded-xl border border-slate-300 px-4 text-sm dark:border-slate-600">Cancel search</button>}
      {result&&<section className="space-y-4" aria-label="Search results and filters">
        <div className="flex flex-wrap gap-2 text-sm" aria-label="Provider result status">
          {result.sources.map(item=><span key={item.source} className="rounded-full border border-slate-400 px-3 py-1.5 dark:border-slate-500">{SOURCE_LABELS[item.source]} · {item.status==='unavailable'?'Unavailable':item.count+' '+(item.source==='mealdb'?'recipes':'references')}{item.status==='partial'?' · partial':''}{item.limited?' · limited':''}</span>)}
        </div>
        <fieldset disabled={saving||!!review} className="rounded-2xl border border-slate-400 bg-white p-4 dark:border-slate-600 dark:bg-slate-900">
          <legend className="font-display font-bold px-1">Refine retrieved results {filterCount>0?'('+filterCount+')':''}</legend>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <label className="text-sm font-semibold">Source<select value={filters.source} onChange={e=>setFilter('source',e.target.value as DiscoveryFilters['source'])} className={field}><option value="all">All searched sources</option>{result.sources.map(s=><option key={s.source} value={s.source}>{SOURCE_LABELS[s.source]}</option>)}</select></label>
            <label className="text-sm font-semibold">Cuisine<select value={filters.cuisine} onChange={e=>setFilter('cuisine',e.target.value)} className={field}><option value="">Any cuisine</option>{filterOptions(items,'cuisine').map(v=><option key={v}>{v}</option>)}</select></label>
            <label className="text-sm font-semibold">Category / course<select value={filters.category} onChange={e=>setFilter('category',e.target.value)} className={field}><option value="">Any category</option>{filterOptions(items,'category').map(v=><option key={v}>{v}</option>)}</select></label>
            <label className="text-sm font-semibold">Known ingredient matches<input value={filters.include} onChange={e=>setFilter('include',e.target.value)} placeholder="e.g. garlic, onion" maxLength={120} className={field}/></label>
            <label className="text-sm font-semibold">Known total time<select value={filters.maxMinutes} onChange={e=>setFilter('maxMinutes',e.target.value)} className={field}><option value="">Any / not reported</option>{[15,30,45,60,90,120].map(v=><option key={v} value={v}>{v} minutes or less</option>)}</select></label>
            <label className="text-sm font-semibold">Access / import status<select value={filters.access} onChange={e=>setFilter('access',e.target.value as DiscoveryFilters['access'])} className={field}><option value="all">All</option><option value="review">Review &amp; import</option><option value="imported">Imported</option><option value="reference">Source link only</option></select></label>
            <label className="text-sm font-semibold">Sort<select value={filters.sort} onChange={e=>setFilter('sort',e.target.value as DiscoveryFilters['sort'])} className={field}><option value="provider">Provider order</option><option value="title">Title A–Z</option><option value="time">Shortest known time first</option></select></label>
            <div className="flex items-end"><button type="button" onClick={()=>{setFilters(INITIAL_DISCOVERY_FILTERS);setPage(1)}} className="min-h-[44px] px-4 rounded-xl border border-slate-400 dark:border-slate-500">Clear filters</button></div>
          </div>
          <p className="mt-3 text-xs text-slate-600 dark:text-slate-300">Filters apply to retrieved results only. Unknown data is excluded when a specific value is requested; diet and allergen safety are not inferred.</p>
        </fieldset>
        <div role="status" className="rounded-xl border border-slate-400 p-3 text-sm [overflow-wrap:anywhere] dark:border-slate-500">
          Showing {visible.length} of {items.length} results for “{submittedQuery}”. {filteredOut>0?filteredOut+' filtered out. ':''}
          {result.sources.some(s=>s.status!=='complete')?'Some provider results could not be retrieved. Available results are shown. ':''}
          {result.sources.some(s=>s.limited)?'Showing bounded selections; refine your search for other matches.':''}
          {visible.length>24?' Page '+currentPage+' of '+pages+'.':''}
        </div>
      </section>}

      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-20 text-slate-400 gap-3">
          <Loader2 className="h-10 w-10 animate-spin text-culinary-500" />
          <p className="text-sm font-medium">Searching selected recipe sources…</p>
        </div>
      ) : visible.length > 0 ? (
        <>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {shown.map((item) => {
            if(item.kind==='reference'){
              const reference=item.reference;
              return <article key={item.id} className="flex flex-col justify-between min-w-0 [overflow-wrap:anywhere] gap-4 rounded-2xl border border-slate-400 bg-white p-5 dark:border-slate-500 dark:bg-slate-900">
                <div>
                  <p className="mb-2 font-mono text-xs font-bold text-slate-600 dark:text-slate-300">{SOURCE_LABELS[item.source]} · Source reference</p>
                  <h3 className="font-display break-words text-xl font-bold text-slate-900 dark:text-white">{item.title}</h3>
                  <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
                    <div><dt className="text-xs text-slate-600 dark:text-slate-300">Cuisine</dt><dd>{item.cuisine||'Not reported'}</dd></div>
                    <div><dt className="text-xs text-slate-600 dark:text-slate-300">Category</dt><dd>{item.category||'Not reported'}</dd></div>
                    <div><dt className="text-xs text-slate-600 dark:text-slate-300">Total time</dt><dd>{item.minutes!==null?item.minutes+' min':'Not reported'}</dd></div>
                  </dl>
                  {!!item.ingredients?.length&&<p className="mt-3 text-sm">{item.source==='open-corpus'?'Provider-reported ingredients:':'Provider-reported ingredient matches:'} {item.ingredients.join(', ')}</p>}
                  {reference.corpusCredit&&<div className="mt-3 rounded-xl border border-slate-400 p-3 text-xs space-y-1 dark:border-slate-500"><p><strong>Credits:</strong> {reference.corpusCredit.credit}</p><p><strong>Original:</strong> {reference.corpusCredit.title} · {reference.corpusCredit.sourceLicense}</p><p><strong>Corpus changes:</strong> {reference.corpusCredit.changes}</p>{reference.corpusCredit.basedOn&&<p><strong>Based on:</strong> {reference.corpusCredit.basedOn}</p>}{reference.corpusCredit.translated&&<p className="font-semibold">Machine-translated result</p>}</div>}
                  <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">{item.source==='forkue'?'Recipe by Forkue. Card data CC BY 4.0; cooking method remains on Forkue.':item.source==='open-corpus'?'Structured recipe reference from Open Recipe Corpus. Verify the original before cooking.':'Community cookbook reference. It may describe a recipe, ingredient or technique; verify on Wikibooks.'}</p>
                </div>
                <div className="space-y-2">
                  <a href={reference.url} target="_blank" rel="noopener noreferrer" className="flex min-h-[44px] items-center justify-center rounded-xl bg-culinary-500 px-3 text-sm font-bold text-slate-950 hover:bg-culinary-400">{item.source==='open-corpus'?'Open original source':('Open on '+SOURCE_LABELS[item.source])} (new tab)</a>
                  <div className="flex flex-wrap gap-3 text-sm">
                    <a className="underline" href={item.source==='forkue'?'https://creativecommons.org/licenses/by/4.0/':'https://creativecommons.org/licenses/by-sa/4.0/'} target="_blank" rel="noopener noreferrer">License</a>
                    {reference.corpusCredit&&<><a className="underline" href={reference.corpusCredit.revisionUrl!} target="_blank" rel="noopener noreferrer">Source revision</a><a className="underline" href={reference.corpusCredit.historyUrl} target="_blank" rel="noopener noreferrer">Authors / history</a><a className="underline" href={reference.corpusCredit.recordUrl} target="_blank" rel="noopener noreferrer">Corpus record (JSON)</a>{reference.corpusCredit.sourceLicenseUrl&&<a className="underline" href={reference.corpusCredit.sourceLicenseUrl} target="_blank" rel="noopener noreferrer">Source license</a>}</>}
                    {reference.historyUrl&&<a className="underline" href={reference.historyUrl} target="_blank" rel="noopener noreferrer">Authors / page history</a>}
                  </div>
                  <p className="text-xs">Reference only; no automatic import or allergy guarantee.</p>
                </div>
              </article>
            }
            const recipe=item.recipe;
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
                    <p className="font-mono text-xs text-slate-600 dark:text-slate-300 mb-1">TheMealDB · Review import</p>
                    <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white line-clamp-1">
                      {recipe.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 line-clamp-2">
                      {recipe.originStory}
                    </p>
                  </div>

                  <RecipeNutritionBadge ingredients={recipe.ingredients} />
                  <p className="text-xs">Category: {item.category||'Not reported'}. Time, servings and difficulty: not provided.</p>
                  <a href={'https://www.themealdb.com/meal/'+recipe.id.slice(7)} target="_blank" rel="noopener noreferrer" className="text-sm underline">Recipe source: TheMealDB</a>

                  <button
                    onClick={() => openReview(recipe.id)}
                    disabled={localExists||saving||!!review}
                    className={`w-full flex items-center justify-center gap-2 rounded-xl py-3 text-xs font-bold transition-all shadow-sm ${
                      isImported
                        ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border border-emerald-700 dark:border-emerald-400 cursor-default'
                        : 'bg-culinary-500 text-slate-950 hover:bg-culinary-400'
                    }`}
                  >
                    {review?.id===recipe.id ? <span>Review in progress</span> : localExists&&!isImported ? <span>Local change not yet verified</span> : isImported ? (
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
        {pages>1&&<nav aria-label="Discovery result pages" className="flex flex-wrap items-center justify-center gap-3">
          <button type="button" disabled={currentPage<=1||saving||!!review} onClick={()=>setPage(currentPage-1)} className="min-h-[44px] rounded-xl border border-slate-400 px-4 dark:border-slate-500 disabled:opacity-50">Previous results</button>
          <span role="status" className="text-sm font-semibold">Page {currentPage} of {pages}</span>
          <button type="button" disabled={currentPage>=pages||saving||!!review} onClick={()=>setPage(currentPage+1)} className="min-h-[44px] rounded-xl border border-slate-400 px-4 dark:border-slate-500 disabled:opacity-50">Next results</button>
        </nav>}
        </>
      ) : result ? (
        <div className="text-center py-20 text-slate-400 space-y-2">
          <Utensils className="h-10 w-10 mx-auto opacity-40" />
          {items.length>0?<p role="status" className="text-sm font-medium">No results match these filters. Clear filters to see retrieved results.</p>:result.sources.some(s=>s.status!=='complete')?<p role="status" className="text-sm font-medium">Could not complete the recipe search. Some selected providers are unavailable or returned an invalid response. Your cookbook is unchanged; try again online.</p>:<p role="status" className="text-sm font-medium">No recipes or references found for “{submittedQuery}”. Try another term.</p>}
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
