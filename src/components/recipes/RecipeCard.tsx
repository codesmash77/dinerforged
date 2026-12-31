import { fallbackRecipeCover, recipeCover, recipeOfflineCover } from '../../utils/recipeCover';
import React from 'react';
import './recipe-archive.css';
import { Bookmark, Clock, Flame, Edit, Trash2, ChefHat } from 'lucide-react';
import { Recipe } from '../../types';
import { useAppStore } from '../../store/useAppStore';
import { canEditKitchen, flushKitchen } from '../../utils/kitchenWriteGuard';
import { recipeCardTime } from '../../utils/recipeCardTime';

interface RecipeCardProps {
  recipe: Recipe;
  onSelect: (recipe: Recipe) => void;
  onEdit?: (recipe: Recipe) => void;
}

export const RecipeCard: React.FC<RecipeCardProps> = ({ recipe, onSelect, onEdit }) => {
  const titleId = React.useId();
  const { savedRecipeIds, toggleSaveRecipe, deleteCustomRecipe } = useAppStore();
  const isBookmarked = savedRecipeIds.includes(recipe.id);
  const [pendingBookmark,setPendingBookmark]=React.useState<boolean|null>(null);
  const [failedBookmark,setFailedBookmark]=React.useState<boolean|null>(null);
  const displayedBookmark=pendingBookmark??failedBookmark??isBookmarked;

  // Resolve cover image from imageUrl string fallback
  const coverImage = recipeCover(recipe.imageUrl);

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (window.confirm(`Delete custom recipe "${recipe.title}"?`)) {
      deleteCustomRecipe(recipe.id);
    }
  };

  const handleEdit = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onEdit) onEdit(recipe);
  };

  const handleBookmark = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if(pendingBookmark!==null || !canEditKitchen()) return;
    const before=displayedBookmark;
    setPendingBookmark(before);
    setFailedBookmark(null);
    toggleSaveRecipe(recipe.id);
    try {
      if(!await flushKitchen())setFailedBookmark(before);
    }catch{setFailedBookmark(before);}
    finally{setPendingBookmark(null);}
  };

  return (
    <div
      className="df-recipe-card group relative flex flex-col overflow-hidden" data-custom={recipe.isCustom ? "true" : "false"}
    >
      <button
        type="button"
        aria-labelledby={titleId}
        aria-haspopup="dialog"
        onClick={() => onSelect(recipe)}
        className="df-recipe-open absolute inset-0 z-10"
      />
      {/* Recipe Header Image */}
      <div className="df-recipe-media relative w-full overflow-hidden">
        <img
          key={coverImage}
          src={coverImage}
          data-offline-cover={recipeOfflineCover(recipe.id,recipe.imageUrl,recipe.isCustom)}
          onError={fallbackRecipeCover}
          alt=""
          className="h-full w-full object-cover"
          loading="lazy" referrerPolicy="no-referrer"
        />

        <span className="df-illustration-badge">Illustration</span>
        {/* Top Badges */}
        <div className="df-recipe-badges absolute top-3 left-3 flex flex-wrap items-center gap-1">
          <span className="rounded-full bg-slate-900/70 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-md">
            {recipe.cuisine}
          </span>
          {recipe.id.startsWith('reference-')&&!recipe.isCustom&&<span className="rounded-full bg-slate-900/70 px-2.5 py-1 text-xs font-semibold text-white">Reference</span>}
          {recipe.isCustom && (
            <span className="flex items-center gap-1 rounded-full bg-culinary-500 px-2.5 py-1 text-xs font-semibold text-slate-950">
              <ChefHat className="h-3 w-3" /> Custom
            </span>
          )}
        </div>

      </div>

      {/* Bookmark & Actions */}
      <div className="df-recipe-actions z-20 flex items-center" role="group" aria-label={"Actions for "+recipe.title}>
          {recipe.isCustom && (
            <>
              <button
                onClick={handleEdit}
                aria-label={"Edit Recipe: "+recipe.title}
                className="rounded-full bg-slate-900/70 p-2 text-white hover:bg-slate-900 backdrop-blur-md transition-colors"
              >
                <Edit className="h-4 w-4" />
              </button>
              <button
                onClick={handleDelete}
                aria-label={"Delete Recipe: "+recipe.title}
                className="rounded-full bg-slate-900/70 p-2 text-red-400 hover:bg-red-600 hover:text-white backdrop-blur-md transition-colors"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </>
          )}
          <button
            onClick={handleBookmark}
            aria-label={"Bookmark Recipe: "+recipe.title}
            aria-pressed={displayedBookmark}
            aria-busy={pendingBookmark!==null}
            disabled={pendingBookmark!==null}
            title={pendingBookmark!==null?'Saving bookmark…':failedBookmark!==null?'Bookmark could not be saved':undefined}
            className="rounded-full bg-slate-900/70 p-2 text-white hover:bg-slate-900 backdrop-blur-md transition-colors disabled:cursor-wait disabled:opacity-60"
          >
            <Bookmark className={`h-4 w-4 ${displayedBookmark ? 'fill-amber-400 text-amber-400' : ''}`} />
          </button>
      </div>

      <div className="df-recipe-heading">
        <h3 id={titleId}>{recipe.title}</h3>
      </div>

      {/* Card Metadata Footer */}
      <div className="df-recipe-meta flex flex-wrap items-center justify-between">
        <div className="df-recipe-time flex items-center gap-1">
          <Clock aria-hidden="true" className="h-3.5 w-3.5 text-culinary-500" />
          <span className="df-recipe-time-values">{recipeCardTime(recipe.prepTimeMinutes,recipe.cookTimeMinutes).map(part=><span key={part}>{part}</span>)}</span>
        </div>
        <div className="flex items-center gap-1">
          <Flame className="h-3.5 w-3.5 text-terracotta-500" />
          <span>{recipe.difficulty}</span>
        </div>
        <div className="df-recipe-count">
          <span>{recipe.ingredients?.length || 0} items</span>
        </div>
        {failedBookmark!==null && <p role="alert" className="absolute bottom-1 left-2 right-2 z-20 rounded bg-slate-950/90 p-2 text-xs text-white">Bookmark not saved. Resolve the kitchen storage notice before refreshing.</p>}
        {pendingBookmark!==null && <span role="status" className="sr-only">Saving bookmark</span>}
      </div>
    </div>
  );
};