import React, { useState,useMemo,useEffect,useRef } from 'react';
import { Bookmark, Search } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { RecipeCard } from '../components/recipes/RecipeCard';
import { RecipePagination } from '../components/recipes/RecipePagination';
import { recipePage } from '../utils/recipePagination';
import { RecipeDetails } from '../components/recipes/RecipeDetails';
import { CustomRecipeModal } from '../components/recipes/CustomRecipeModal';
import { availableRecipes } from '../utils/mealPlannerState';
import { recipes as seedRecipes } from '../data/recipes';
import { Recipe } from '../types';

export const FavoritesPage: React.FC = () => {
  const savedRecipeIds=useAppStore(state=>state.savedRecipeIds);
  const customRecipes=useAppStore(state=>state.customRecipes);
  const deletedRecipeIds=useAppStore(state=>state.deletedRecipeIds);
  const [searchQuery, setSearchQuery] = useState('');
  const [pageIndex,setPageIndex]=useState(0);
  const resultHeading=useRef<HTMLHeadingElement>(null);
  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null);
  const [recipeToEdit, setRecipeToEdit] = useState<Recipe | null>(null);

  const allRecipes=useMemo(()=>availableRecipes(customRecipes,seedRecipes,deletedRecipeIds||[]),[customRecipes,deletedRecipeIds]);
  const savedIds=useMemo(()=>new Set(savedRecipeIds),[savedRecipeIds]);
  const bookmarkedRecipes=useMemo(()=>{
    const q=searchQuery.trim().toLowerCase();return allRecipes.filter(recipe=>savedIds.has(recipe.id)&&(recipe.title.toLowerCase().includes(q)||recipe.cuisine.toLowerCase().includes(q)));
  },[allRecipes,savedIds,searchQuery]);
  const page=useMemo(()=>recipePage(bookmarkedRecipes,pageIndex),[bookmarkedRecipes,pageIndex]);
  useEffect(()=>{if(pageIndex!==page.page)setPageIndex(page.page);},[pageIndex,page.page]);
  function changePage(next:number){setPageIndex(next);requestAnimationFrame(()=>{resultHeading.current?.focus({preventScroll:true});resultHeading.current?.scrollIntoView({block:'start',behavior:'instant'});});}

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 pb-24">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b pb-6 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Bookmark className="h-7 w-7 text-amber-400 fill-amber-400" /> Favorite Recipes
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Your personal collection of bookmarked culinary creations.
          </p>
        </div>
      </div>

      {/* Search Bar */}
      <div className="my-6 flex items-center gap-4">
        <div className="relative w-full sm:w-96">
          <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search favorites..."
            value={searchQuery}
            onChange={(e) => {setSearchQuery(e.target.value);setPageIndex(0);}}
            className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 py-2 text-sm dark:border-slate-800 dark:bg-slate-900 dark:text-white"
          />
        </div>
      </div>

      <h2 className="text-lg font-display scroll-mt-24" ref={resultHeading} tabIndex={-1}>Favorite recipe results <span className="text-sm text-slate-600 dark:text-slate-400 font-sans">· {bookmarkedRecipes.length}</span></h2>
      {/* Bookmarked Grid */}
      {bookmarkedRecipes.length === 0 ? (
        <div className="text-center py-20 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
          <Bookmark className="mx-auto h-12 w-12 text-slate-400 mb-3" />
          <h3 className="text-base font-bold text-slate-700 dark:text-slate-300">{searchQuery.trim()&&allRecipes.some(r=>savedIds.has(r.id))?'No matching favorite recipes':'No favorite recipes yet'}</h3>
          <p className="text-xs text-slate-500 mt-1">{searchQuery.trim()&&allRecipes.some(r=>savedIds.has(r.id))?'Try a different recipe name or cuisine.':'Browse the recipe library and click the bookmark icon to save your favorites here!'}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {page.items.map((recipe) => (
            <RecipeCard
              key={recipe.id}
              recipe={recipe}
              onSelect={(r) => setSelectedRecipe(r)}
              onEdit={setRecipeToEdit}
            />
          ))}
        </div>
      )}
      <RecipePagination {...page} onPage={changePage} label="Favorite recipe pages" />
      {selectedRecipe && <RecipeDetails recipe={selectedRecipe} onClose={() => setSelectedRecipe(null)} />}
      <CustomRecipeModal isOpen={recipeToEdit !== null} recipeToEdit={recipeToEdit} onClose={() => setRecipeToEdit(null)} />
    </div>
  );
};
