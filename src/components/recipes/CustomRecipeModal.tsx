import { recipeCover, fallbackRecipeCover } from '../../utils/recipeCover';
import { KitchenConflictBanner } from '../pwa/KitchenConflictBanner';
import { canEditKitchen, flushKitchen } from '../../utils/kitchenWriteGuard';
import React, { useState, useEffect, useRef, useId, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { X, Plus, Trash2, ArrowUp, ArrowDown, Image as ImageIcon, Upload } from 'lucide-react';
import { Recipe, Ingredient, InstructionStep, MeasurementUnit, IngredientCategory } from '../../types';
import { useAppStore } from '../../store/useAppStore';
import { RecipeNutritionBadge } from './RecipeNutritionBadge';
import { RecipeDraftImport } from './RecipeDraftImport';
import { readSessionDraft,writeSessionDraft,clearSessionDraft,isManualSession,draftSourceVersion,type ManualSession } from '../../utils/recipeDraftSession';
import { validateManualRecipeDraft } from '../../utils/manualRecipeDraft';
import './recipe-editor-pane.css';

interface CustomRecipeModalProps {
  isOpen: boolean;
  onClose: () => void;
  recipeToEdit?: Recipe | null;
}

const MEASUREMENT_UNITS: MeasurementUnit[] = [
  'unit', 'g', 'kg', 'oz', 'lb', 'ml', 'l', 'tsp', 'tbsp', 'cup',
  'fl oz', 'pt', 'qt', 'gal', 'pinch', 'dash', 'clove', 'slice', 'piece', 'pcs', 'can', 'package'
];

const INGREDIENT_CATEGORIES: IngredientCategory[] = [
  'Produce', 'Meat & Poultry', 'Meat', 'Seafood', 'Dairy & Eggs', 'Dairy',
  'Pantry & Oils', 'Pantry', 'Oil & Fat', 'Spices & Seasonings', 'Spices',
  'Baking', 'Grains & Pasta', 'Canned & Jarred', 'Frozen', 'Beverages',
  'Condiments & Sauces', 'Leavening', 'Other'
];

export const CustomRecipeModal: React.FC<CustomRecipeModalProps> = ({
  isOpen,
  onClose,
  recipeToEdit,
}) => {
  const { addCustomRecipe, updateCustomRecipe, deleteCustomRecipe } = useAppStore();

  const [title, setTitle] = useState('');
  const [cuisine, setCuisine] = useState('');
  const [prepTime, setPrepTime] = useState<number | ''>(15);
  const [cookTime, setCookTime] = useState<number | ''>(20);
  const [baseServings, setBaseServings] = useState<number | ''>(4);
  const [difficulty, setDifficulty] = useState<'Easy' | 'Medium' | 'Hard'>('Medium');

  const [ingredients, setIngredients] = useState<(Ingredient & { amount: number | '' })[]>([]);
  const [instructions, setInstructions] = useState<{ id: string; text: string }[]>([]);
  const [imageUrl, setImageUrl] = useState<string>('');
  const [formError, setFormError] = useState('');
  const draftKey='manual:'+(recipeToEdit?.id??'new');
  const sourceVersion=useMemo(()=>draftSourceVersion(recipeToEdit),[recipeToEdit]);
  const [conflictingDraft,setConflictingDraft]=useState<ManualSession|null>(null);
  const [readyKey,setReadyKey]=useState('');
  const [draftStatus,setDraftStatus]=useState('');
  const savedBaseline=useRef('');
  const savedClose=useRef(false);
  const titleId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const dialogRef=useRef<HTMLDivElement>(null);
  const headingRef=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{if(!isOpen)return;const opener=document.activeElement as HTMLElement|null;headingRef.current?.focus({preventScroll:true});return()=>{if(opener?.isConnected)opener.focus({preventScroll:true});};},[isOpen]);
  const handleDialogKey=(event:React.KeyboardEvent<HTMLDivElement>)=>{
    if(event.defaultPrevented||event.target instanceof HTMLElement&&event.target.closest('dialog[open]'))return;
    if(event.key==='Escape'){event.preventDefault();event.stopPropagation();onClose();return;}
    if(event.key!=='Tab')return;const dialog=dialogRef.current;if(!dialog)return;
    const controls=[...dialog.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),a[href],summary,[tabindex]:not([tabindex="-1"])')].filter(n=>n.tabIndex>=0&&n.getClientRects().length>0&&!n.closest('[hidden]')&&(!n.closest('details:not([open])')||n.matches('summary'))&&getComputedStyle(n).visibility!=='hidden');
    const first=controls[0],last=controls.at(-1),active=document.activeElement;if(!first||!last)return;
    if(event.shiftKey&&(active===first||active===headingRef.current||!dialog.contains(active))){event.preventDefault();last.focus();}
    else if(!event.shiftKey&&(active===last||!dialog.contains(active))){event.preventDefault();first.focus();}
  };
  const showError = (message: string) => {
    setFormError(message);
    requestAnimationFrame(() => formRef.current?.scrollTo({ top: 0, behavior: 'instant' }));
  };

  const applySaved=(saved:ManualSession)=>{
      setTitle(saved.title);setCuisine(saved.cuisine);setPrepTime(saved.prepTime);setCookTime(saved.cookTime);setBaseServings(saved.baseServings);setDifficulty(saved.difficulty);
      setIngredients(saved.ingredients.map(i=>({...i,unit:MEASUREMENT_UNITS.includes(i.unit as MeasurementUnit)?i.unit as MeasurementUnit:'unit',category:INGREDIENT_CATEGORIES.includes(i.category as IngredientCategory)?i.category as IngredientCategory:'Other'})));
      setInstructions(saved.instructions);setImageUrl(recipeToEdit?.imageUrl||'');
      savedBaseline.current='pending';setReadyKey(draftKey);setDraftStatus('Resumed your local draft.'+(saved.coverChanged?' Unsaved cover images are not retained; reselect your cover if needed.':''));setConflictingDraft(null);
  };
  useEffect(() => {
    if(!isOpen){setReadyKey('');return;}
    savedClose.current=false;setFormError('');setDraftStatus('');
    const saved=readSessionDraft(draftKey,isManualSession);
    setConflictingDraft(null);
    if(saved&&saved.sourceVersion===sourceVersion){applySaved(saved);return;}
    if(saved)setConflictingDraft(saved);
    if (recipeToEdit) {
      setTitle(recipeToEdit.title || '');
      setCuisine(recipeToEdit.cuisine || '');
      setPrepTime(recipeToEdit.prepTimeMinutes ?? 15);
      setCookTime(recipeToEdit.cookTimeMinutes ?? 20);
      setBaseServings(recipeToEdit.baseServings ?? 4);
      setDifficulty(recipeToEdit.difficulty || 'Medium');

      setIngredients(
        (recipeToEdit.ingredients || []).map((ing, idx) => ({
          ...ing,
          id: ing.id || `${Date.now()}-${idx}`,
          amount: ing.amount ?? 1,
          unit: (ing.unit as MeasurementUnit) || 'unit',
          category: (ing.category as IngredientCategory) || 'Produce',
        }))
      );

      setInstructions(
        (recipeToEdit.instructions || []).map((step: any, idx: number) => {
          let stepText = '';
          if (typeof step === 'string') stepText = step;
          else if (step && typeof step.text === 'string') stepText = step.text;
          else stepText = String(step || '');
          
          return {
            id: step?.id || `${Date.now()}-${idx}`,
            text: stepText,
          };
        })
      );

      setImageUrl(recipeToEdit.imageUrl || '');
    } else {resetForm();}
    // The first rendered form state is a baseline, not an unsaved draft.
    savedBaseline.current='pending';setReadyKey(draftKey);
  }, [recipeToEdit, isOpen,draftKey,sourceVersion]);
  useEffect(()=>{
    if(!isOpen||readyKey!==draftKey||savedClose.current||conflictingDraft)return;
    const snapshot:ManualSession={sourceVersion,title,cuisine,prepTime,cookTime,baseServings,difficulty,ingredients:ingredients.map(({id,name,amount,unit,category})=>({id,name,amount,unit,category})),instructions,coverChanged:imageUrl!==(recipeToEdit?.imageUrl||'')};
    const raw=JSON.stringify(snapshot);
    if(savedBaseline.current==='pending'){savedBaseline.current=raw;return;}
    if(raw===savedBaseline.current)return;
    if(!isManualSession(snapshot)||!writeSessionDraft(draftKey,snapshot)){setDraftStatus('Could not save this draft locally. Keep this editor open until saved.');return;}
    savedBaseline.current=raw;setDraftStatus('Draft text saved in this tab. Unsaved photos are not retained.');
  },[readyKey,isOpen,draftKey,sourceVersion,conflictingDraft,title,cuisine,prepTime,cookTime,baseServings,difficulty,ingredients,instructions,imageUrl,recipeToEdit]);
  const clearDraft=()=>{savedClose.current=true;clearSessionDraft(draftKey);if(!recipeToEdit)clearSessionDraft('import:new');};


  const resetForm = () => {
    setTitle('');
    setCuisine('International');
    setPrepTime(15);
    setCookTime(20);
    setBaseServings(4);
    setDifficulty('Medium');
    setIngredients([{ id: '1', name: '', amount: 1, unit: 'unit', category: 'Produce' }]);
    setInstructions([{ id: '1', text: '' }]);
    setImageUrl('');
  };

  if (!isOpen) return null;

  const handleAddIngredient = () => {
    setIngredients([
      ...ingredients,
      { id: crypto.randomUUID(), name: '', amount: '', unit: 'unit', category: 'Produce' },
    ]);
  };

  const handleRemoveIngredient = (id: string) => {
    setIngredients(ingredients.filter((item) => item.id !== id));
  };

  const handleIngredientChange = (id: string, field: keyof Ingredient, value: any) => {
    setIngredients(
      ingredients.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  };

  const handleAddInstruction = () => {
    setInstructions([...instructions, { id: crypto.randomUUID(), text: '' }]);
  };

  const handleRemoveInstruction = (id: string) => {
    setInstructions(instructions.filter((step) => step.id !== id));
  };

  const handleInstructionChange = (id: string, text: string) => {
    setInstructions(instructions.map((step) => (step.id === id ? { ...step, text } : step)));
  };

  const handleMoveInstruction = (index: number, direction: 'up' | 'down') => {
    const target = direction === 'up' ? index - 1 : index + 1;
    if (target < 0 || target >= instructions.length) return;
    const reordered = [...instructions];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    setInstructions(reordered);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!['image/jpeg','image/png','image/webp','image/gif','image/avif'].includes(file.type) || file.size < 1 || file.size > 2_200_000) {
      showError('Choose a JPG, PNG, WebP, GIF or AVIF cover image no larger than 2.2 MB so it can be backed up.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.length <= 3_000_000) { setImageUrl(reader.result); setFormError(''); }
      else showError('The cover image is too large for a backup. Choose a smaller image.');
    };
    reader.onerror = () => showError('The cover image could not be read. Try another image.');
    reader.readAsDataURL(file);
  };

  const handleDeleteRecipe = async () => {
    if(!canEditKitchen())return;
    if (recipeToEdit && window.confirm(`Are you sure you want to delete "${recipeToEdit.title}"?`)) {
      deleteCustomRecipe(recipeToEdit.id);
      if(await flushKitchen()){clearDraft();onClose();}
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditKitchen() || conflictingDraft) return;
    const error = validateManualRecipeDraft({ title, cuisine, prepTime, cookTime, baseServings, ingredients, instructions, imageUrl });
    if (error) { showError(error); return; }
    setFormError('');

    const formattedIngredients: Ingredient[] = ingredients.map((i) => ({ ...i, name: i.name.trim(), amount: Number(i.amount) }));

    const formattedInstructions: InstructionStep[] = instructions
      .map((i, idx) => ({
        id: i.id || `${Date.now()}-${idx}`,
        stepNumber: idx + 1,
        text: i.text.trim(),
      }));

    const recipeData: Recipe = {
      id: recipeToEdit ? recipeToEdit.id : `custom-${crypto.randomUUID()}`,
      title: title.trim(),
      cuisine: cuisine.trim() || 'International',
      originStory: recipeToEdit?.originStory || 'Custom home creation',
      culturalContext: recipeToEdit?.culturalContext || 'Personal recipe collection',
      funFact: recipeToEdit?.funFact || 'Handcrafted in local Dinerforged workspace',
      prepTimeMinutes: Number(prepTime),
      cookTimeMinutes: Number(cookTime),
      baseServings: Number(baseServings),
      difficulty,
      ingredients: formattedIngredients,
      instructions: formattedInstructions,
      imageUrl,
      tags: recipeToEdit?.tags || ['Custom', cuisine.trim() || 'International'],
      isCustom: true,
    };

    if (recipeToEdit) {
      updateCustomRecipe(recipeToEdit.id, recipeData);
    } else {
      addCustomRecipe(recipeData);
    }

    if(!await flushKitchen())return;
    clearDraft();
    onClose();
    resetForm();
  };

  return createPortal(
    <div ref={dialogRef} onKeyDown={handleDialogKey} role="dialog" aria-modal="true" aria-labelledby={titleId} data-diner-update-blocker="recipe-editor" className="df-recipe-editor fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm">
      <div className="df-recipe-editor-panel relative w-full max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="df-recipe-editor-heading flex items-center justify-between border-b dark:border-slate-800">
          <h2 ref={headingRef} tabIndex={-1} id={titleId} className="text-xl font-bold text-slate-900 dark:text-white">
            {recipeToEdit ? 'Edit / Inspect Recipe' : 'Create Custom Recipe'}
          </h2>
          <button type="button" aria-label="Close custom recipe" onClick={onClose} className="df-recipe-editor-close rounded-lg p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form ref={formRef} noValidate onSubmit={handleSubmit} className="df-recipe-editor-form mt-4 space-y-6">
          <KitchenConflictBanner />
          {conflictingDraft&&<section role="alert" className="rounded-lg border border-amber-600 p-3 text-sm"><p>The saved recipe changed since this draft was created. Choose which text to work with before saving.</p><div className="mt-2 flex flex-wrap gap-2"><button type="button" onClick={()=>applySaved(conflictingDraft)} className="min-h-11 rounded-lg border px-3">Restore older draft for review</button><button type="button" onClick={()=>{clearSessionDraft(draftKey);setConflictingDraft(null);savedBaseline.current='pending';}} className="min-h-11 rounded-lg border px-3">Keep current recipe</button></div></section>}
          {draftStatus&&<div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-2 text-xs"><span role="status">{draftStatus}</span><button type="button" onClick={()=>{if(window.confirm('Discard this unsaved draft? Your saved recipe remains unchanged.')){clearDraft();onClose();}}} className="min-h-11 rounded-lg border px-3 font-semibold">Discard draft</button></div>}
          {formError && <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100">{formError}</p>}

          {!recipeToEdit && <RecipeDraftImport units={MEASUREMENT_UNITS} categories={INGREDIENT_CATEGORIES} apply={draft => {
            setTitle(draft.title);
            setCuisine(draft.cuisine);
            setPrepTime(draft.prepTime);
            setCookTime(draft.cookTime);
            setBaseServings(draft.servings);
            setDifficulty(draft.difficulty);
            if (draft.coverImage) setImageUrl(draft.coverImage);
            setIngredients(draft.ingredients.map((ingredient, index) => ({ ...ingredient, id: `import-ingredient-${index}` })));
            setInstructions(draft.instructions.map((text, index) => ({ id: `import-step-${index}`, text })));
          }} />}

          {/* Live Nutrition Estimator Preview */}
          {ingredients.length > 0 && (
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider">Estimated Nutrition Profile</label>
              <RecipeNutritionBadge ingredients={ingredients as Ingredient[]} />
            </div>
          )}

          {/* Title & Cuisine */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Recipe Title</label>
              <input
                type="text"
                required
                aria-label="Recipe Title"
                maxLength={300}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Grandma's Garlic Bread"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Cuisine</label>
              <input
                type="text"
                aria-label="Cuisine"
                maxLength={300}
                value={cuisine}
                onChange={(e) => setCuisine(e.target.value)}
                placeholder="e.g. Italian, Fusion"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          {/* Times, Servings, Difficulty */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Prep (mins)</label>
              <input
                type="number"
                min="0"
                aria-label="Prep (mins)"
                value={prepTime}
                onChange={(e) => setPrepTime(e.target.value === '' ? '' : Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Cook (mins)</label>
              <input
                type="number"
                min="0"
                aria-label="Cook (mins)"
                value={cookTime}
                onChange={(e) => setCookTime(e.target.value === '' ? '' : Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Base Servings</label>
              <input
                type="number"
                min="1"
                aria-label="Base Servings"
                value={baseServings}
                onChange={(e) => setBaseServings(e.target.value === '' ? '' : Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Difficulty</label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as any)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
              </select>
            </div>
          </div>

          {/* Image Upload */}
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <ImageIcon className="h-4 w-4 text-culinary-500" /> Recipe Cover Image
            </label>
            <div className="flex items-center gap-4">
              {imageUrl ? (
                <div className="relative w-32 h-20 rounded-lg overflow-hidden border border-slate-300 dark:border-slate-700">
                  <img src={recipeCover(imageUrl)} onError={fallbackRecipeCover} referrerPolicy="no-referrer" alt="Recipe Preview" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setImageUrl('')} aria-label="Remove recipe cover"
                    className="absolute top-1 right-1 rounded-full bg-slate-950/70 p-1 text-red-400 hover:bg-red-600 hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : null}
              <label className="flex-1 flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-culinary-500 cursor-pointer p-4 transition-colors">
                <Upload className="h-5 w-5 text-slate-400 mb-1" />
                <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Click to upload recipe image</span>
                <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" onChange={handleImageUpload} className="hidden" />
              </label>
            </div>
          </div>

          {/* Ingredients Section */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-semibold text-slate-900 dark:text-slate-100">Ingredients</label>
              <button
                type="button"
                onClick={handleAddIngredient}
                className="flex min-h-11 items-center gap-1 px-2 text-xs font-medium text-culinary-600 hover:text-culinary-500 dark:text-culinary-400"
              >
                <Plus className="h-3.5 w-3.5" /> Add Ingredient
              </button>
            </div>
            <div className="space-y-2">
              {ingredients.map((ing, index) => (
                <div key={ing.id} className="grid grid-cols-2 sm:grid-cols-[minmax(0,4fr)_minmax(0,2fr)_minmax(0,2fr)_minmax(0,3fr)_44px] gap-2 items-center">
                  <input
                    type="text"
                    aria-label={`Ingredient ${index + 1} name`}
                    placeholder="Ingredient name"
                    maxLength={300}
                    value={ing.name}
                    onChange={(e) => handleIngredientChange(ing.id, 'name', e.target.value)}
                    className="col-span-2 sm:col-span-1 min-h-11 min-w-0 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <input
                    type="number"
                    step="any"
                    min="0"
                    aria-label={`Ingredient ${index + 1} quantity`}
                    placeholder="Qty"
                    value={ing.amount === '' ? '' : ing.amount}
                    onChange={(e) => {
                      const val = e.target.value;
                      handleIngredientChange(ing.id, 'amount', val === '' ? '' : parseFloat(val));
                    }}
                    className="col-span-1 sm:col-span-1 min-h-11 min-w-0 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <select
                    aria-label={`Ingredient ${index + 1} unit`}
                    value={ing.unit}
                    onChange={(e) => handleIngredientChange(ing.id, 'unit', e.target.value as MeasurementUnit)}
                    className="col-span-1 sm:col-span-1 min-h-11 min-w-0 rounded-lg border border-slate-300 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    {MEASUREMENT_UNITS.map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                  <select
                    aria-label={`Ingredient ${index + 1} category`}
                    value={ing.category}
                    onChange={(e) => handleIngredientChange(ing.id, 'category', e.target.value as IngredientCategory)}
                    className="col-span-1 sm:col-span-1 min-h-11 min-w-0 rounded-lg border border-slate-300 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    {INGREDIENT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => handleRemoveIngredient(ing.id)}
                    aria-label={`Remove ingredient ${index + 1}`}
                    className="col-span-1 min-h-11 min-w-11 text-red-400 hover:text-red-600 flex items-center justify-center"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Instructions Section */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-semibold text-slate-900 dark:text-slate-100">Preparation Instructions</label>
              <button
                type="button"
                onClick={handleAddInstruction}
                className="flex min-h-11 items-center gap-1 px-2 text-xs font-medium text-culinary-600 hover:text-culinary-500 dark:text-culinary-400"
              >
                <Plus className="h-3.5 w-3.5" /> Add Step
              </button>
            </div>
            <div className="space-y-2">
              {instructions.map((step, idx) => (
                <div key={step.id} className="flex items-start gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-100 dark:bg-slate-800 font-bold text-xs text-slate-700 dark:text-slate-300 mt-1">
                    {idx + 1}
                  </span>
                  <textarea
                    rows={2}
                    aria-label={`Preparation step ${idx + 1}`}
                    placeholder={`Step ${idx + 1} instructions...`}
                    value={step.text}
                    onChange={(e) => handleInstructionChange(step.id, e.target.value)}
                    className="flex-1 min-w-0 min-h-[140px] rounded-lg border border-slate-300 p-2.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white resize-none"
                  />
                  <div className="flex flex-col gap-1 mt-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveInstruction(idx, 'up')}
                      aria-label={`Move step ${idx + 1} up`}
                      className="grid h-11 w-11 place-items-center text-slate-400 hover:text-slate-600 disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === instructions.length - 1}
                      onClick={() => handleMoveInstruction(idx, 'down')}
                      aria-label={`Move step ${idx + 1} down`}
                      className="grid h-11 w-11 place-items-center text-slate-400 hover:text-slate-600 disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveInstruction(step.id)}
                      aria-label={`Remove step ${idx + 1}`}
                      className="grid h-11 w-11 place-items-center text-slate-400 hover:text-red-500 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Modal Actions */}
          <div className="df-recipe-editor-actions pt-4 flex items-center justify-between border-t dark:border-slate-800">
            {recipeToEdit ? (
              <button
                type="button"
                onClick={handleDeleteRecipe}
                className="flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold text-red-400 hover:bg-red-500/10 transition-colors"
              >
                <Trash2 className="h-4 w-4" /> Delete Recipe
              </button>
            ) : <div />}

            <div className="df-recipe-editor-action-group flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Close (keep draft)
              </button>
              <button
                type="submit" disabled={Boolean(conflictingDraft)}
                className="rounded-lg bg-culinary-500 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-culinary-400 transition-colors"
              >
                Save Recipe
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
};
