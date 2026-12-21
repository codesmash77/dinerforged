import React, { useState, useMemo } from 'react';
import { Search, Plus, RotateCcw } from 'lucide-react';
import { recipes as seedRecipes } from '../data/recipes';
import { Recipe } from '../types';
import { useAppStore } from '../store/useAppStore';
import { RecipeCard } from '../components/recipes/RecipeCard';
import { RecipeDetails } from '../components/recipes/RecipeDetails';
import { CustomRecipeModal } from '../components/recipes/CustomRecipeModal';

export const RecipesPage: React.FC = () => {
  const customRecipes = useAppStore((state) => state.customRecipes || []);
  const deletedRecipeIds = useAppStore((state) => state.deletedRecipeIds || []);
  const purgeAndResetStorage = useAppStore((state) => state.purgeAndResetStorage);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCuisine, setSelectedCuisine] = useState<string>('All');

  const [activeRecipe, setActiveRecipe] = useState<Recipe | null>(null);
  const [recipeToEdit, setRecipeToEdit] = useState<Recipe | null>(null);
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);
  // Combine seed and custom recipes, filtering out deleted ones
  const allRecipes = useMemo(() => {
    const combined = [...customRecipes, ...seedRecipes];
    return combined.filter((recipe) => !deletedRecipeIds.includes(recipe.id));
  }, [customRecipes, deletedRecipeIds]);

  const cuisines = useMemo(() => {
    const list = Array.from(new Set(allRecipes.map((r) => r.cuisine).filter(Boolean)));
    return ['All', 'Custom', ...list];
  }, [allRecipes]);

  const filteredRecipes = useMemo(() => {
    return allRecipes.filter((recipe) => {
      const matchesSearch =
        recipe.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (recipe.ingredients || []).some((i) => i.name.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchesCuisine =
        selectedCuisine === 'All'
          ? true
          : selectedCuisine === 'Custom'
          ? recipe.isCustom
          : recipe.cuisine === selectedCuisine;

      return matchesSearch && matchesCuisine;
    });
  }, [allRecipes, searchQuery, selectedCuisine]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 pb-24">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-display font-bold text-slate-900 dark:text-white">
            World Recipes & Custom Library
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Explore world culinary staples or create custom dishes with non-linear yield scaling.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              if (window.confirm("Clear stale cache and reset workspace custom recipes? Bookmarks won't remain safe!!")) {
                purgeAndResetStorage();
              }
            }}
            title="Reset workspace storage"
            className="flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5 text-red-400" /> Reset Stale Storage
          </button>

          <button
            onClick={() => { setRecipeToEdit(null); setIsCustomModalOpen(true); }}
            className="flex items-center gap-2 rounded-xl bg-culinary-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-culinary-400 transition-colors shadow-sm"
          >
            <Plus className="h-4 w-4" /> Create Custom Recipe
          </button>
        </div>
      </div>

      <div className="flex flex-col md:flex-row gap-4 mb-8">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search recipes, ingredients, or tags..."
            className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 py-2.5 text-sm dark:border-slate-800 dark:bg-slate-900 dark:text-white"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-2 md:pb-0 scrollbar-none">
          {cuisines.map((c) => (
            <button
              key={c}
              onClick={() => setSelectedCuisine(c)}
              className={`rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                selectedCuisine === c
                  ? 'bg-slate-900 text-white dark:bg-culinary-500 dark:text-slate-950'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {filteredRecipes.map((recipe) => (
          <RecipeCard
            key={recipe.id}
            recipe={recipe}
            onSelect={setActiveRecipe}
            onEdit={(r) => { setRecipeToEdit(r); setIsCustomModalOpen(true); }}
          />
        ))}
      </div>

      {activeRecipe && <RecipeDetails recipe={activeRecipe} onClose={() => setActiveRecipe(null)} />}

      <CustomRecipeModal
        isOpen={isCustomModalOpen}
        onClose={() => setIsCustomModalOpen(false)}
        recipeToEdit={recipeToEdit}
      />


    </div>
  );
};
