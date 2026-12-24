import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Search, Plus, RotateCcw } from 'lucide-react';
import { recipes as seedRecipes } from '../data/recipes';
import { Recipe } from '../types';
import { useAppStore } from '../store/useAppStore';
import { availableRecipes } from '../utils/mealPlannerState';
import { RecipeCard } from '../components/recipes/RecipeCard';
import { RecipePagination } from '../components/recipes/RecipePagination';
import { recipePage,isRecipePageIndex } from '../utils/recipePagination';
import { RecipeDetails } from '../components/recipes/RecipeDetails';
import { CustomRecipeModal } from '../components/recipes/CustomRecipeModal';
import '../components/recipes/recipe-archive.css';
import { readView,writeView,validString } from '../utils/kitchenViewSession';
import { readSessionDraft,isManualSession,isImportSession } from '../utils/recipeDraftSession';
import { useDecorativeVisibility } from '../hooks/useDecorativeVisibility';

export const RecipesPage: React.FC = () => {
  const hero=useDecorativeVisibility<HTMLElement>();
  const customRecipes = useAppStore((state) => state.customRecipes || []);
  const deletedRecipeIds = useAppStore((state) => state.deletedRecipeIds || []);
  const purgeAndResetStorage = useAppStore((state) => state.purgeAndResetStorage);

  const [searchQuery, setSearchQuery] = useState(()=>readView('recipe-search','',validString));
  const [selectedCuisine, setSelectedCuisine] = useState(()=>readView('recipe-cuisine','All',validString));
  const [pageIndex,setPageIndex] = useState(()=>readView('recipe-page',0,isRecipePageIndex));
  const resultHeading=useRef<HTMLHeadingElement>(null);
  const filterRail=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const rail=filterRail.current;if(!rail)return;
    const wheel=(event:WheelEvent)=>{
      if(event.ctrlKey||event.metaKey||event.altKey||event.shiftKey||Math.abs(event.deltaX)>=Math.abs(event.deltaY))return;
      const max=rail.scrollWidth-rail.clientWidth;if(max<2)return;
      const amount=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?rail.clientWidth:1);
      const next=Math.max(0,Math.min(max,rail.scrollLeft+amount));if(Math.abs(next-rail.scrollLeft)<1)return;
      event.preventDefault();rail.scrollLeft=next;
    };
    rail.addEventListener('wheel',wheel,{passive:false});return()=>rail.removeEventListener('wheel',wheel);
  },[]);
  useEffect(()=>{
    const rail=filterRail.current;if(!rail)return;
    const align=()=>{const selected=rail.querySelector<HTMLElement>('[aria-pressed=true]');if(!selected||rail.scrollWidth<=rail.clientWidth+1)return;const r=rail.getBoundingClientRect(),s=selected.getBoundingClientRect();if(s.left<r.left)rail.scrollLeft+=s.left-r.left;else if(s.right>r.right)rail.scrollLeft+=s.right-r.right;};
    align();const observer=typeof ResizeObserver==='function'?new ResizeObserver(align):null;observer?.observe(rail);return()=>observer?.disconnect();
  },[selectedCuisine]);
  useEffect(()=>writeView('recipe-search',searchQuery.slice(0,200)),[searchQuery]);
  useEffect(()=>writeView('recipe-cuisine',selectedCuisine),[selectedCuisine]);

  const [activeRecipe, setActiveRecipe] = useState<Recipe | null>(null);
  const [recipeToEdit, setRecipeToEdit] = useState<Recipe | null>(null);
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);
  // Combine seed and custom recipes, filtering out deleted ones
  const allRecipes = useMemo(() => {
    return availableRecipes(customRecipes,seedRecipes,deletedRecipeIds);
  }, [customRecipes, deletedRecipeIds]);

  const cuisines = useMemo(() => {
    const list = Array.from(new Set(allRecipes.map((r) => r.cuisine).filter(Boolean)));
    return ['All', 'Reference', 'Custom', ...list];
  }, [allRecipes]);

  useEffect(()=>{if(!cuisines.includes(selectedCuisine))setSelectedCuisine('All');},[cuisines,selectedCuisine]);
  const filteredRecipes = useMemo(() => {
    return allRecipes.filter((recipe) => {
      const matchesSearch =
        recipe.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (recipe.ingredients || []).some((i) => i.name.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchesCuisine =
        selectedCuisine === 'All'
          ? true
          : selectedCuisine === 'Reference'
          ? !recipe.isCustom&&recipe.id.startsWith('reference-')
          : selectedCuisine === 'Custom'
          ? recipe.isCustom
          : recipe.cuisine === selectedCuisine;

      return matchesSearch && matchesCuisine;
    });
  }, [allRecipes, searchQuery, selectedCuisine]);
  const page=useMemo(()=>recipePage(filteredRecipes,pageIndex),[filteredRecipes,pageIndex]);
  useEffect(()=>{if(pageIndex!==page.page)setPageIndex(page.page);writeView('recipe-page',page.page);},[pageIndex,page.page]);
  function changePage(next:number){setPageIndex(next);requestAnimationFrame(()=>{resultHeading.current?.focus({preventScroll:true});resultHeading.current?.scrollIntoView({block:'start',behavior:'instant'});});}


  return (
    <div className="df-archive mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <header ref={hero} className="df-archive-hero">
        <svg className="df-archive-sigil" viewBox="0 0 240 240" fill="none" aria-hidden="true" focusable="false">
          <circle cx="120" cy="120" r="103" stroke="currentColor" strokeDasharray="2 5"/>
          <circle cx="120" cy="120" r="81" stroke="currentColor" strokeWidth="1.5"/>
          <circle cx="120" cy="120" r="61" stroke="currentColor" strokeDasharray="42 8 23 12"/>
          <path d="M120 17v206M17 120h206M55 55l130 130m0-130L55 185" stroke="currentColor" strokeOpacity=".45"/>
          <path d="m120 67 44 25v56l-44 25-44-25V92zM120 77l30 70H90z" stroke="currentColor"/>
          <path d="m120 103 14 17-14 17-14-17z" fill="currentColor"/>
        </svg>
        <div>
          <p className="df-archive-kicker"><span aria-hidden="true"/> The kitchen archive <span> / 01</span></p>
          <h1>World Recipes <em>&amp; Custom Library</em></h1>
          <p className="df-archive-intro">Cook something worth remembering. Explore global dishes and offline reference recipes, adjust the yield, or add a recipe of your own.</p>
        </div>
        <button type="button" onClick={() => { setRecipeToEdit(null); setIsCustomModalOpen(true); }} className="df-archive-add">
          <Plus aria-hidden="true" className="h-4 w-4" /> Create Custom Recipe{!isCustomModalOpen&&(readSessionDraft('manual:new',isManualSession)||readSessionDraft('import:new',isImportSession))&&<span aria-hidden="true" className="text-xs"> · resume local draft</span>}
        </button>
      </header>

      <div className="df-archive-controls">
        <label className="df-archive-search">
          <Search aria-hidden="true" className="h-4 w-4" />
          <span className="sr-only">Search recipes or ingredients</span>
          <input type="search" value={searchQuery} onChange={(e) => {setSearchQuery(e.target.value);setPageIndex(0);}} placeholder="Search recipes or ingredients"/>
        </label>
        <div ref={filterRail} className="df-archive-filters" role="group" aria-label="Filter by cuisine">
          {cuisines.map((c) => (
            <button type="button" key={c} aria-pressed={selectedCuisine === c} onClick={() => {setSelectedCuisine(c);setPageIndex(0);}}>{c}</button>
          ))}
        </div>
      </div>

      <div className="df-archive-index">
        <h2 ref={resultHeading} tabIndex={-1}>Browse the archive</h2>
        <p role="status">{filteredRecipes.length} {filteredRecipes.length === 1 ? 'recipe' : 'recipes'}</p>
      </div>
      {!filteredRecipes.length && <p className="df-archive-empty">No recipes match. Try a different search or cuisine.</p>}
      <div className="df-archive-grid">
        {page.items.map((recipe) => (
          <RecipeCard
            key={recipe.id}
            recipe={recipe}
            onSelect={setActiveRecipe}
            onEdit={(r) => { setRecipeToEdit(r); setIsCustomModalOpen(true); }}
          />
        ))}
      </div>

      <RecipePagination {...page} onPage={changePage} />

      <details className="df-archive-maintenance">
        <summary>Workspace storage</summary>
        <p>Resetting the recipe library deletes custom recipes and restores hidden built-in recipes. Your existing meal plan and bookmarks are kept.</p>
        <button type="button" onClick={() => {
          if (window.confirm('Reset this browser’s recipe library? Custom recipes will be deleted. Hidden built-in recipes will reappear. Your meal plan and bookmarks will be kept.')) purgeAndResetStorage();
        }}><RotateCcw aria-hidden="true" className="h-4 w-4" /> Reset recipe library</button>
      </details>

      {activeRecipe && <RecipeDetails recipe={activeRecipe} onClose={() => setActiveRecipe(null)} />}

      <CustomRecipeModal
        isOpen={isCustomModalOpen}
        onClose={() => setIsCustomModalOpen(false)}
        recipeToEdit={recipeToEdit}
      />


    </div>
  );
};
