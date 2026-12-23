import { isPantryInventory, type PantryItem } from './pantryInventory.ts';
import type { CustomShoppingItem } from './shoppingList';
import type { Ingredient, Recipe, Technique, Utensil, WeeklyPlan } from '../types';

export type CloudWorkspace = {
  customRecipes: Recipe[];
  deletedRecipeIds: string[];
  savedRecipeIds: string[];
  weeklyPlan: WeeklyPlan;
  checkedShoppingItems: Record<string, boolean>;
  customShoppingItems?: CustomShoppingItem[];
  pantryItems?: PantryItem[];
  customTechniques: Technique[];
  customUtensils: Utensil[];
};
type CloudSnapshot = { format: 'dinerforged-workspace'; version: 1; savedAt: string; workspace: CloudWorkspace };

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
const MEALS = ['breakfast', 'lunch', 'dinner'] as const;
const UNITS = new Set(['g','kg','oz','lb','ml','l','tsp','tbsp','cup','fl oz','pt','qt','gal','pcs','pinch','dash','clove','slice','piece','can','package','unit']);
const CATEGORIES = new Set(['Produce','Meat & Poultry','Meat','Seafood','Dairy & Eggs','Dairy','Pantry & Oils','Pantry','Oil & Fat','Spices & Seasonings','Spices','Baking','Grains & Pasta','Canned & Jarred','Frozen','Beverages','Condiments & Sauces','Leavening','Other']);

function obj(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
const text = (value: unknown, max = 12000): value is string => typeof value === 'string' && value.length <= max;
const nonempty = (value: unknown, max = 300) => text(value,max) && value.trim().length > 0;
const id = (value: unknown) => nonempty(value, 512) && !['__proto__','prototype','constructor'].includes(value as string);
const natural = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const within = (values: unknown, max: number, good: (value: unknown) => boolean) =>
  Array.isArray(values) && values.length <= max && values.every(good);
const fields = (o: Record<string, unknown>, keys: string[]) => keys.every(key => text(o[key]));
const flags = (v: Record<string,unknown>) => v.isCustom === undefined || typeof v.isCustom === 'boolean';
const validImage = (v: unknown) => v === undefined || (text(v,3_000_000) && (!v ||
  /^https?:\/\//i.test(v) || /^data:image\/(jpeg|png|webp|gif|avif);base64,[A-Za-z0-9+/]+={0,2}$/i.test(v) || /^(\/[^/]|\.\/)/.test(v)));

function ingredient(v: unknown): v is Ingredient {
  return obj(v) && id(v.id) && nonempty(v.name) && natural(v.amount) &&
    typeof v.unit === 'string' && UNITS.has(v.unit) &&
    typeof v.category === 'string' && CATEGORIES.has(v.category) &&
    (v.scalingType === undefined || ['linear','sublinear_spices','sublinear_leavening','fixed_binders'].includes(v.scalingType as string)) &&
    (v.flavorVector === undefined || within(v.flavorVector,64,n => typeof n === 'number' && Number.isFinite(n)));
}
function recipe(v: unknown): v is Recipe {
  return obj(v) && id(v.id) && nonempty(v.title) && nonempty(v.cuisine) && flags(v) &&
    fields(v,['originStory','culturalContext','funFact']) &&
    natural(v.prepTimeMinutes) && natural(v.cookTimeMinutes) && natural(v.baseServings) && Number(v.baseServings) > 0 &&
    ['Easy','Medium','Hard'].includes(v.difficulty as string) &&
    within(v.ingredients,400,ingredient) &&
    within(v.instructions,400,step => obj(step) && id(step.id) && natural(step.stepNumber) && text(step.text)) &&
    within(v.tags,100,tag => text(tag,300)) && validImage(v.imageUrl) &&
    (v.heatConductivityRating === undefined || ['low','medium','high'].includes(v.heatConductivityRating as string));
}
function technique(v: unknown): v is Technique {
  return obj(v) && id(v.id) && nonempty(v.title) && fields(v,['category','description']) && flags(v) &&
    ['scienceExplanation','scienceNote'].every(k => v[k] === undefined || text(v[k])) &&
    ['pitfalls','steps'].every(k => v[k] === undefined || within(v[k],500,line=>text(line)));
}
function utensil(v: unknown): v is Utensil {
  return obj(v) && id(v.id) && nonempty(v.name) && fields(v,['category','description']) && flags(v) &&
    ['materialInfo','thermalRetention'].every(k => v[k] === undefined || text(v[k])) &&
    (v.careTips === undefined || within(v.careTips,500,line=>text(line)));
}

function shopping(v: unknown): v is CustomShoppingItem[] {
  if (!within(v,2000,item => obj(item) && id(item.id) &&
     String(item.id).startsWith('custom-') && nonempty(item.name,160) &&
     nonempty(item.category,80) && text(item.amount,40) && text(item.unit,40))) return false;
  const items = v as CustomShoppingItem[];
  return new Set(items.map(i => i.id)).size === items.length;
}

function weekly(v: unknown): v is WeeklyPlan {
  return obj(v) && Object.keys(v).length === DAYS.length && DAYS.every(day => {
    const slot = v[day];
    return obj(slot) && Object.keys(slot).every(key => MEALS.includes(key as typeof MEALS[number])) &&
      MEALS.every(meal => slot[meal] === undefined || recipe(slot[meal]));
  });
}

export function makeCloudSnapshot(state: CloudWorkspace, savedAt = new Date().toISOString()): CloudSnapshot {
  const {customRecipes,deletedRecipeIds,savedRecipeIds,weeklyPlan,checkedShoppingItems,customShoppingItems,pantryItems,customTechniques,customUtensils}=state;
  // Detach mutable references and elide undefined optional meal slots, matching
  // the actual JSON format saved to Drive. Never copy preferences or functions.
  const candidate = JSON.parse(JSON.stringify({format:'dinerforged-workspace',version:1,savedAt,
    workspace:{customRecipes,deletedRecipeIds,savedRecipeIds,weeklyPlan,checkedShoppingItems,customShoppingItems,pantryItems,customTechniques,customUtensils}}));
  readCloudSnapshot(candidate);
  return candidate as CloudSnapshot;
}

export function readCloudSnapshot(input: unknown): CloudWorkspace {
  if (!obj(input) || input.format !== 'dinerforged-workspace' || input.version !== 1 ||
      !text(input.savedAt,35) || !Number.isFinite(Date.parse(input.savedAt)) || !obj(input.workspace)) {
    throw new Error('This file is not a supported DinerForged workspace backup. Older or empty Drive backups cannot be restored automatically.');
  }
  const w = input.workspace;
  if (!within(w.customRecipes,2500,recipe) || !within(w.deletedRecipeIds,15000,id) || !within(w.savedRecipeIds,15000,id) ||
      !weekly(w.weeklyPlan) || (w.customShoppingItems !== undefined && !shopping(w.customShoppingItems)) || (w.pantryItems !== undefined && !isPantryInventory(w.pantryItems)) || !obj(w.checkedShoppingItems) || Object.keys(w.checkedShoppingItems).length > 20000 ||
      !Object.entries(w.checkedShoppingItems).every(([key,value])=>id(key)&&typeof value === 'boolean') ||
      !within(w.customTechniques,2500,technique) || !within(w.customUtensils,2500,utensil)) {
    throw new Error('The backup contains missing or invalid workspace data. No local data was changed.');
  }
  const {customRecipes,deletedRecipeIds,savedRecipeIds,weeklyPlan,checkedShoppingItems,customShoppingItems,pantryItems,customTechniques,customUtensils} = w;
  // Return a detached whitelist; unrecognized fields never reach the store.
  return JSON.parse(JSON.stringify({customRecipes,deletedRecipeIds,savedRecipeIds,weeklyPlan,checkedShoppingItems,customShoppingItems,pantryItems,customTechniques,customUtensils})) as CloudWorkspace;
}

export async function replaceCloudWorkspace(
  input: unknown,
  approve: (workspace: CloudWorkspace) => boolean,
  commit: (workspace: CloudWorkspace) => void | Promise<void>,
): Promise<boolean> {
  const workspace = readCloudSnapshot(input);
  if (!approve(workspace)) return false;
  await commit(workspace);
  return true;
}
