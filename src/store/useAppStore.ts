import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { Recipe, WeeklyPlan, Technique, Utensil } from '../types';
import { readCustomShoppingItems, type CustomShoppingItem } from '../utils/shoppingList';
import { refreshPlannedRecipe } from '../utils/mealPlannerState';
import { isPantryInventory, type PantryItem } from '../utils/pantryInventory';
import { hasProviderImportLock } from '../utils/reviewedRecipeImport';
import { canEditKitchen, kitchenStorage } from '../utils/kitchenWriteGuard';

function legacyGroceries() { try { return readCustomShoppingItems(window.localStorage); } catch { return []; } }

interface AppState {
  darkMode: boolean;
  toggleDarkMode: () => void;

  customRecipes: Recipe[];
  addCustomRecipe: (recipe: Recipe) => void;
  importCustomRecipeIfAbsent: (recipe: Recipe) => 'added'|'exists'|'blocked';
  updateCustomRecipe: (id: string, updatedFields: Partial<Recipe>) => void;
  deleteCustomRecipe: (id: string) => void;

  deletedRecipeIds: string[];

  savedRecipeIds: string[];
  toggleSaveRecipe: (id: string) => void;

  weeklyPlan: WeeklyPlan;
  setMealPlanSlot: (day: keyof WeeklyPlan, mealType: 'breakfast' | 'lunch' | 'dinner', recipe?: Recipe) => void;
  clearWeeklyPlan: () => void;

  pantryItems: PantryItem[];
  setPantryItems: (items: PantryItem[]) => void;

  customShoppingItems: CustomShoppingItem[];
  addCustomShoppingItem: (item: CustomShoppingItem) => void;
  addCustomShoppingItems: (items: CustomShoppingItem[]) => void;
  removeCustomShoppingItem: (id: string) => void;

  checkedShoppingItems: Record<string, boolean>;
  toggleShoppingItem: (id: string) => void;
  clearCheckedShoppingItems: () => void;

  customTechniques: Technique[];
  addCustomTechnique: (technique: Technique) => void;
  updateCustomTechnique: (id: string, updatedFields: Partial<Technique>) => void;
  deleteCustomTechnique: (id: string) => void;

  customUtensils: Utensil[];
  addCustomUtensil: (utensil: Utensil) => void;
  updateCustomUtensil: (id: string, updatedFields: Partial<Utensil>) => void;
  deleteCustomUtensil: (id: string) => void;

  purgeAndResetStorage: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set,get) => {
      const write = (update: Partial<AppState> | ((state: AppState) => Partial<AppState>)) => { if(canEditKitchen())set(update); };
      return ({
      darkMode: false,
      toggleDarkMode: () => write((state) => ({ darkMode: !state.darkMode })),

      customRecipes: [],
      addCustomRecipe: (newRecipe) =>
        write((state) => {
          const existing = state.customRecipes || [];
          const filtered = existing.filter((r) => r.id !== newRecipe.id);
          return {
            customRecipes: [newRecipe, ...filtered],
            deletedRecipeIds: (state.deletedRecipeIds || []).filter((id) => id !== newRecipe.id),
          };
        }),

      // Synchronous store check+insert: a reviewed provider import is never
      // the ordinary upsert action. Its durable write still follows kitchen CAS.
      importCustomRecipeIfAbsent: (recipe) => {
        if(!hasProviderImportLock()||!canEditKitchen())return 'blocked';
        const current=get();
        if((current.customRecipes||[]).some(item=>item.id===recipe.id))return 'exists';
        set({customRecipes:[recipe,...(current.customRecipes||[])],deletedRecipeIds:(current.deletedRecipeIds||[]).filter(id=>id!==recipe.id)});
        return 'added';
      },

      updateCustomRecipe: (id, updatedFields) =>
        write((state) => ({
          customRecipes: (state.customRecipes || []).map((r) =>
            r.id === id ? { ...r, ...updatedFields, id } : r
          ),
          weeklyPlan: refreshPlannedRecipe(state.weeklyPlan, id, updatedFields),
        })),

      deleteCustomRecipe: (id) =>
        write((state) => ({
          customRecipes: (state.customRecipes || []).filter((r) => r.id !== id),
          deletedRecipeIds: [...new Set([...(state.deletedRecipeIds || []), id])],
        })),

      deletedRecipeIds: [],

      savedRecipeIds: [],
      toggleSaveRecipe: (id) =>
        write((state) => {
          const currentSaved = state.savedRecipeIds || [];
          const exists = currentSaved.includes(id);
          return {
            savedRecipeIds: exists
              ? currentSaved.filter((rId) => rId !== id)
              : [...currentSaved, id],
          };
        }),

      weeklyPlan: { mon: {}, tue: {}, wed: {}, thu: {}, fri: {}, sat: {}, sun: {} },
      setMealPlanSlot: (day, mealType, recipe) =>
        write((state) => ({
          weeklyPlan: {
            ...state.weeklyPlan,
            [day]: {
              ...(state.weeklyPlan?.[day] || {}),
              [mealType]: recipe,
            },
          },
        })),
      clearWeeklyPlan: () =>
        write({
          weeklyPlan: { mon: {}, tue: {}, wed: {}, thu: {}, fri: {}, sat: {}, sun: {} },
        }),

      // If an older persisted workspace is missing this field, use its separate
      // legacy grocery list. An explicit empty saved list never resurrects it.
      pantryItems: [],
      setPantryItems: items => { if (isPantryInventory(items)) write({ pantryItems: items }); },
      customShoppingItems: legacyGroceries(),
      addCustomShoppingItem: (item) => write((state) => ({ customShoppingItems: [item, ...state.customShoppingItems] })),
      addCustomShoppingItems: (items) => write((state) => {
        const seen=new Set(state.customShoppingItems.map(item=>item.id));
        const fresh=items.filter(item=>item.id.startsWith('custom-')&&!seen.has(item.id)&&item.name.trim()&&(seen.add(item.id),true));
        return state.customShoppingItems.length+fresh.length<=2000?{customShoppingItems:[...fresh,...state.customShoppingItems]}:{};
      }),
      removeCustomShoppingItem: (id) => write((state) => ({ customShoppingItems: state.customShoppingItems.filter(item => item.id !== id) })),

      checkedShoppingItems: {},
      toggleShoppingItem: (id) =>
        write((state) => ({
          checkedShoppingItems: {
            ...(state.checkedShoppingItems || {}),
            [id]: !state.checkedShoppingItems?.[id],
          },
        })),
      clearCheckedShoppingItems: () => write({ checkedShoppingItems: {} }),

      customTechniques: [],
      addCustomTechnique: (newTechnique) =>
        write((state) => ({
          customTechniques: [newTechnique, ...(state.customTechniques || [])],
        })),
      updateCustomTechnique: (id, updatedFields) =>
        write((state) => ({
          customTechniques: (state.customTechniques || []).map((t) =>
            t.id === id ? { ...t, ...updatedFields } : t
          ),
        })),
      deleteCustomTechnique: (id) =>
        write((state) => ({
          customTechniques: (state.customTechniques || []).filter((t) => t.id !== id),
        })),

      customUtensils: [],
      addCustomUtensil: (newUtensil) =>
        write((state) => ({
          customUtensils: [newUtensil, ...(state.customUtensils || [])],
        })),
      updateCustomUtensil: (id, updatedFields) =>
        write((state) => ({
          customUtensils: (state.customUtensils || []).map((u) =>
            u.id === id ? { ...u, ...updatedFields } : u
          ),
        })),
      deleteCustomUtensil: (id) =>
        write((state) => ({
          customUtensils: (state.customUtensils || []).filter((u) => u.id !== id),
        })),

      purgeAndResetStorage: () => {
        write({
          customRecipes: [],
          deletedRecipeIds: [],
        });
      },
    });
    },
    {
      name: 'dinerforged-v2-storage',
      storage: createJSONStorage(() => kitchenStorage),
      version: 5, // Bumped to version 5 to force clean state preservation
      migrate: (persistedState: any, version) => {
        const existingBookmarks = persistedState?.savedRecipeIds || [];
        const existingCustomRecipes = persistedState?.customRecipes || [];
        const existingDeletedIds = persistedState?.deletedRecipeIds || [];

        return {
          ...(persistedState || {}),
          customRecipes: Array.isArray(existingCustomRecipes) ? existingCustomRecipes : [],
          savedRecipeIds: Array.isArray(existingBookmarks) ? existingBookmarks : [],
          deletedRecipeIds: Array.isArray(existingDeletedIds) ? existingDeletedIds : [],
        } as AppState;
      },
    }
  )
);
