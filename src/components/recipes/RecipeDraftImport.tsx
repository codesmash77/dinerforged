import { useEffect, useRef, useState } from 'react';
import { spokenRecipePartial } from '../../../shared/spokenRecipePartial';
import { structuredRecipe } from '../../../shared/structuredRecipe';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import type { Ingredient, IngredientCategory, MeasurementUnit } from '../../types';
import { readSessionDraft,writeSessionDraft,clearSessionDraft,isImportSession } from '../../utils/recipeDraftSession';
import { localDishTemplates,searchDishTemplates } from '../../utils/localDishTemplates';
import { RecipeVoiceDictation } from './RecipeVoiceDictation';

const MAX_PHOTO_BYTES = 3 * 1024 * 1024;
const MAX_CAMERA_BYTES = 15 * 1024 * 1024;
const MAX_CAMERA_PIXELS = 40_000_000;
const MAX_TEXT = 12_000;
const MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
type Draft = {
  title: string;
  cuisine: string;
  prepTime: number | '';
  cookTime: number | '';
  servings: number | '';
  difficulty: 'Easy' | 'Medium' | 'Hard';
  ingredients: Omit<Ingredient, 'id'>[];
  instructions: string[];
  missing: string[];
  coverImage?: string;
  source?: 'local-rules'|'structured-local'|'online'|'estimated-dish'|'dish-template';
};

const object = (value: unknown): Record<string, unknown> | undefined =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined;
const boundedText = (value: unknown, max: number) =>
  typeof value === 'string' && value.trim() && value.trim().length <= max ? value.trim() : undefined;
const boundedNumber = (value: unknown, min: number, max: number): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : undefined;

function parseDraft(payload: unknown, units: MeasurementUnit[], categories: IngredientCategory[], partial = false): Draft {
  const recipe = object(object(payload)?.recipe);
  const title = boundedText(recipe?.title, 160) ?? '';
  const steps = Array.isArray(recipe?.instructions) ? recipe.instructions : [];
  const items = Array.isArray(recipe?.ingredients) ? recipe.ingredients : [];
  if (!recipe || (!partial && (!title || !items.length || !steps.length)) || items.length > 60 || steps.length > 50) {
    throw new Error('No usable recipe was returned. Try clearer input or enter the recipe manually.');
  }
  const missing: string[] = [];
  if (!title) missing.push('title');
  const instructions = steps.map(step => boundedText(step, 1_500));
  const ingredients = items.map(value => {
    const item = object(value);
    const name = boundedText(item?.name, 160);
    const amount = boundedNumber(item?.amount, 0.000001, 100_000);
    if (!name || (!partial && amount === undefined)) throw new Error('Some ingredients could not be read. Try clearer input or enter the recipe manually.');
    if (amount === undefined) missing.push('quantity for ' + name);
    const unit = units.find(unit => unit === item?.unit);
    if (!unit) missing.push('unit for ' + name);
    return { name, amount: amount ?? '' as const, unit: unit ?? 'unit' as const,
      category: categories.find(category => category === item?.category) ?? 'Other' as const };
  });
  if (instructions.some(step => step === undefined)) throw new Error('Some steps could not be read. Try clearer input or enter the recipe manually.');
  if (!ingredients.length) missing.push('ingredients');
  if (!instructions.length) missing.push('instructions');
  const prep = boundedNumber(recipe.prepTimeMinutes, 0, 2_880);
  const cook = boundedNumber(recipe.cookTimeMinutes, 0, 2_880);
  const servings = boundedNumber(recipe.baseServings, 1, 200);
  if (prep === undefined) missing.push('prep time');
  if (cook === undefined) missing.push('cook time');
  if (servings === undefined) missing.push('servings');
  const cuisine = boundedText(recipe.cuisine, 80) ?? '';
  if (!cuisine) missing.push('cuisine');
  if (!['Easy','Medium','Hard'].includes(String(recipe.difficulty))) missing.push('difficulty (review default)');
  if (partial && !title && !ingredients.length && !instructions.length && prep === undefined && cook === undefined && servings === undefined) {
    throw new Error('No recipe information was detected. Try a fuller transcript or enter it manually.');
  }
  return { title, cuisine,
    prepTime: prep === undefined ? '' : Math.round(prep),
    cookTime: cook === undefined ? '' : Math.round(cook),
    servings: servings === undefined ? '' : Math.round(servings),
    difficulty: recipe.difficulty === 'Easy' || recipe.difficulty === 'Hard' ? recipe.difficulty : 'Medium',
    ingredients, instructions: instructions as string[], missing };
}

async function photoDataUrl(file: File, dish = false): Promise<string> {
  const max = dish ? MAX_CAMERA_BYTES : MAX_PHOTO_BYTES;
  if (!MIME_TYPES.includes(file.type) || file.size === 0 || file.size > max) {
    throw new Error(dish ? 'Choose a JPG, PNG, or WebP photo up to 15 MB.' : 'Choose a JPG, PNG, or WebP photo no larger than 3 MB.');
  }
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const jpeg = file.type === 'image/jpeg' && head[0] === 255 && head[1] === 216 && head[2] === 255;
  const png = file.type === 'image/png' && [137,80,78,71,13,10,26,10].every((byte, index) => head[index] === byte);
  const webp = file.type === 'image/webp' && String.fromCharCode(...head.slice(0, 4)) === 'RIFF' &&
    String.fromCharCode(...head.slice(8, 12)) === 'WEBP';
  if (!jpeg && !png && !webp) throw new Error('This file does not match its photo type. Choose a valid JPG, PNG, or WebP.');
  // Re-encode a camera photo locally before any network request to strip metadata.
  // Keep recipe document photos unchanged for OCR legibility.
  if (dish) {
    let bitmap: ImageBitmap;
    try { bitmap = await createImageBitmap(file); }
    catch { throw new Error('Could not decode this dish photo. Choose another image.'); }
    try {
      const width = bitmap.width;
      const height = bitmap.height;
      if (!width || !height || width * height > MAX_CAMERA_PIXELS) throw new Error('This photo is too large to process safely.');
      const scale = Math.min(1, 1280 / Math.max(width, height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(width * scale)); canvas.height = Math.max(1, Math.round(height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Could not prepare photo for import.');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const encoded = canvas.toDataURL('image/jpeg', 0.85);
      if (encoded.length > 2_900_000) throw new Error('This photo remains too large. Try a smaller picture.');
      return encoded;
    } finally { bitmap.close(); }
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === 'string'
      ? resolve(reader.result) : reject(new Error('Could not read this photo.'));
    reader.onerror = () => reject(new Error('Could not read this photo.'));
    reader.readAsDataURL(file);
  });
}

export function RecipeDraftImport({ apply, units, categories }: {
  apply: (draft: Draft) => void;
  units: MeasurementUnit[];
  categories: IngredientCategory[];
}) {
  const [restored]=useState(()=>readSessionDraft('import:new',isImportSession));
  const [expanded, setExpanded] = useState(restored?.expanded??false);
  const [kind, setKind] = useState<'text' | 'photo' | 'dish'>(restored?.kind??'text');
  const [rawText, setRawText] = useState(restored?.rawText??'');
  const [recording, setRecording] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);
  const [templateQuery,setTemplateQuery]=useState('');
  const [templateId,setTemplateId]=useState('');
  const [dishHint, setDishHint] = useState(restored?.dishHint??'');
  const [draft, setDraft] = useState<Draft | null>(()=>{try{
    const raw=object(restored?.draft);
    if(!raw)return null;
    const restoredDraft=parseDraft({recipe:{title:raw.title,cuisine:raw.cuisine,prepTimeMinutes:raw.prepTime,cookTimeMinutes:raw.cookTime,baseServings:raw.servings,difficulty:raw.difficulty,ingredients:raw.ingredients,instructions:raw.instructions}},units,categories,true);
    if(Array.isArray(raw.missing)&&raw.missing.every(v=>typeof v==='string'&&v.length<300))restoredDraft.missing=raw.missing.slice(0,100);
    if(['local-rules','structured-local','online','estimated-dish','dish-template'].includes(String(raw.source)))restoredDraft.source=raw.source as Draft['source'];
    return restoredDraft;
  }catch{return null;}});
  const [storageWarning,setStorageWarning]=useState(false);
  const [reviewNote, setReviewNote] = useState(restored?.reviewNote??'');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const active = useRef<AbortController | null>(null);
  const online = useOnlineStatus();
  useEffect(()=>{
    if(!rawText&&!dishHint&&!draft&&!reviewNote){clearSessionDraft('import:new');return;}
    // A generated or transcribed draft retains only reviewed text and fields;
    // a selected source photo and generated cover remain memory-only.
    const textDraft=draft?{title:draft.title,cuisine:draft.cuisine,prepTime:draft.prepTime,cookTime:draft.cookTime,servings:draft.servings,difficulty:draft.difficulty,ingredients:draft.ingredients,instructions:draft.instructions,missing:draft.missing,source:draft.source}:null;
    setStorageWarning(!writeSessionDraft('import:new',{kind,rawText,dishHint,draft:textDraft,reviewNote,expanded}));
  },[kind,rawText,dishHint,draft,reviewNote,expanded]);
  useEffect(() => () => { const previous = active.current; active.current = null; previous?.abort(); }, []);

  async function useLocalTemplate() {
    if(active.current||recording||!templateId)return;
    const selected=localDishTemplates.find(item=>item.id===templateId);if(!selected)return;
    const controller=new AbortController();active.current=controller;setPending(true);setError('');
    try{
      const coverImage=photo?await photoDataUrl(photo,true):undefined;
      if(active.current!==controller)return;
      const next=parseDraft({recipe:selected},units,categories,true);next.source='dish-template';next.coverImage=coverImage;
      setDraft(next);
    }catch(error){if(active.current===controller)setError(error instanceof Error?error.message:'Could not prepare local reference template.');}
    finally{if(active.current===controller){active.current=null;setPending(false);}}
  }

  async function request(forceCloud=false) {
    if (active.current || recording) return;
    const text = rawText.trim();
    if (kind === 'text' && !forceCloud) {
      const structured=text.length>=20&&text.length<=MAX_TEXT?structuredRecipe(text):null;
      const local=structured??spokenRecipePartial(text);
      if(local){
        try{const next=parseDraft({recipe:local},units,categories,true);next.source=structured?'structured-local':'local-rules';setError('');setDraft(next);return;}
        catch{/* preserve user transcript, show clear next step below */}
      }
      setError('No clear recipe fields found locally. Try saying “I make [dish] with [ingredients]. Then [step]”, or use headings. You can edit the text or choose Refine with online AI when connected.');
      return;
    }
    if (!online) {setError('Offline: the local text parser still works. Online refinement and photo import require a connection.');return;}
    const controller = new AbortController();
    active.current = controller;
    setPending(true);
    setError('');
    const previousDraft=forceCloud||kind==='dish'?draft:null;
    if(!previousDraft)setDraft(null);
    const timeout = window.setTimeout(() => controller.abort(), 20_000);
    try {
      const body = kind !== 'text'
        ? photo ? { imageBase64: await photoDataUrl(photo, kind === 'dish'), ...(kind === 'dish' ? { intent: 'plated-dish', dishHint: dishHint.trim() } : {}) } : undefined
        : text.length >= 20 && text.length <= MAX_TEXT ? { rawText: text } : undefined;
      if (!body) throw new Error(kind !== 'text' ? 'Choose a photo first.' : 'Enter 20–12,000 characters of recipe text.');
      const response = await fetch('/.netlify/functions/parse-recipe', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body), signal: controller.signal,
      });
      if (response.status === 429) throw new Error(kind==='dish'?'Online recipe extraction is busy. Choose an offline reference recipe above. Your photo and any existing draft are kept.':'Recipe extraction is busy. Try again later or enter the recipe manually.');
      if (!response.ok) throw new Error(kind==='dish'?'Online photo extraction is unavailable. Use an offline reference recipe or edit manually.':'Recipe extraction is unavailable. You can still enter the recipe manually.');
      const data: unknown = await response.json().catch(() => undefined);
      if (kind === 'dish' && object(data)?.source !== 'estimated-dish') throw new Error('A dish estimate was not returned. Try again or start a manual recipe.');
      if (active.current === controller) {
        const next = parseDraft(data, units, categories, true);
        next.source=kind==='dish'?'estimated-dish':'online';
        if (kind === 'dish' && 'imageBase64' in body && typeof body.imageBase64 === 'string') next.coverImage = body.imageBase64;
        setDraft(next);
      }
    } catch (reason) {
      if (!controller.signal.aborted || active.current === controller) {
        if(previousDraft)setDraft(previousDraft);
        setError(controller.signal.aborted
          ? 'Recipe extraction timed out. Try again or enter the recipe manually.'
          : reason instanceof TypeError ? 'Could not reach recipe extraction. Enter the recipe manually or try again when online.'
          : reason instanceof Error ? reason.message : 'Recipe extraction is unavailable. You can still enter the recipe manually.');
      }
    } finally {
      clearTimeout(timeout);
      if (active.current === controller) {
        active.current = null;
        setPending(false);
      }
    }
  }

  return <section className="rounded-lg border border-slate-300 p-3 dark:border-slate-700">
    <button type="button" className="font-semibold" aria-expanded={expanded} onClick={() => {
      if (expanded) {
        const previous = active.current;
        active.current = null;
        previous?.abort();
        setPending(false); setRecording(false); setError('');
      }
      setExpanded(!expanded);
    }}>Snap, Speak, Save · Import a recipe</button>
    {restored&&(rawText||draft||dishHint)&&<p className="mt-2 text-xs">Resumed local import text. Source photos are not stored; choose one again if needed.</p>}
    {storageWarning&&<p role="status" className="mt-2 text-xs">This import could not be saved locally. Keep the editor open or use the draft before leaving.</p>}
    {(rawText||draft||dishHint)&&<button type="button" disabled={pending||recording} className="mt-2 min-h-11 rounded border px-3 text-xs disabled:opacity-50" onClick={()=>{if(window.confirm('Discard this unsaved import text?')){setRawText('');setDishHint('');setDraft(null);setReviewNote('');setPhoto(null);clearSessionDraft('import:new');}}}>Discard import draft</button>}
    {reviewNote && <p role="status"  className="mt-2 text-sm">{reviewNote}</p>}
    {expanded && <div className="mt-3 space-y-3">
      <p className="text-sm">Read structured or clearly spoken English recipe text locally using rules, not AI. Missing values remain blank. Online AI refinement and photo import are separate, explicit actions. Review quantities and ingredients before saving; a dish photo cannot reveal the original recipe or allergens.</p>
      {!online && <p role="status" className="text-sm">Offline: the local text parser works here. Local dish templates work offline; online photo analysis and AI refinement need internet. Voice recognition availability depends on your browser.</p>}
      <fieldset disabled={pending} className="min-w-0 space-y-2">
        <legend className="text-sm font-semibold">Import source</legend>
        <div className="flex flex-wrap gap-3">
          <label className="text-sm"><input type="radio" name="recipe-import-source" disabled={recording} checked={kind === 'text'} onChange={() => { setKind('text'); setDraft(null); setError(''); }} /> Speak or paste a recipe</label>
          <label className="text-sm"><input type="radio" name="recipe-import-source" disabled={recording} checked={kind === 'photo'} onChange={() => { setKind('photo'); setDraft(null); setError(''); setPhoto(null); }} /> Written recipe photo</label>
          <label className="text-sm"><input type="radio" name="recipe-import-source" disabled={recording} checked={kind === 'dish'} onChange={() => { setKind('dish'); setDraft(null); setError(''); setPhoto(null); }} /> Finished dish / reference recipe</label>
        </div>
        {kind === 'text'
          ? <RecipeVoiceDictation value={rawText} onChange={value => { setRawText(value); setDraft(null); setError(''); }} disabled={pending} maxLength={MAX_TEXT} onRecordingChange={setRecording} />
          : <div className="space-y-2">
              <label className="block text-sm">{kind === 'dish' ? 'Choose a plated dish photo (optional for reference; up to 15 MB)' : 'Recipe photo to extract (JPG, PNG, WebP; up to 3 MB)'}<input key={'choose-'+kind} type="file" accept={MIME_TYPES.join(',')} onChange={event => { setPhoto(event.target.files?.[0] ?? null); setDraft(null); setError(''); }} className="mt-1 block max-w-full" /></label>
              {kind === 'dish' && <>
                <label className="block text-sm">Take a dish photo<input type="file" accept={MIME_TYPES.join(',')} capture="environment" onChange={event => { setPhoto(event.target.files?.[0] ?? null); setDraft(null); setError(''); }} className="mt-1 block max-w-full" /></label>
                <label className="block text-sm">Optional dish notes (what you know)<textarea maxLength={400} value={dishHint} onChange={e => { setDishHint(e.target.value); setDraft(null); setError(''); }} rows={2} className="mt-1 w-full rounded border border-slate-300 p-2 dark:bg-slate-800" /></label>
                <p className="text-xs">The photo is resized on this device, stripping metadata. The captured photo can become your editable recipe cover. Online photo analysis is an estimate, not the original. Local template selection below does not upload the photo.</p>
              </>}
              {kind==='dish'&&<section className="space-y-2 rounded-lg border border-slate-300 p-3 dark:border-slate-700" aria-label="Local dish template fallback"><h3 className="text-sm font-semibold">Offline reference recipe · {localDishTemplates.length} options</h3><p className="text-xs">Select a recipe that resembles your photo. This is a standard starting recipe, not visual identification, AI or a claim about actual ingredients. If you choose a photo, it stays on your device and becomes the cover. You can also use a reference without a photo.</p><label className="block text-xs">Find a reference recipe<input value={templateQuery} onChange={e=>{setTemplateQuery(e.target.value);setTemplateId('');}} className="mt-1 block w-full rounded border p-2 dark:bg-slate-800" placeholder="e.g. caprese, rice, pancakes" /></label><label className="block text-xs">Choose reference recipe<select value={templateId} onChange={e=>setTemplateId(e.target.value)} className="mt-1 block w-full rounded border p-2 dark:bg-slate-800"><option value="">Choose a recipe</option>{searchDishTemplates(templateQuery).map(t=><option key={t.id} value={t.id}>{t.title} · {t.cuisine}</option>)}</select></label>{!searchDishTemplates(templateQuery).length&&<p className="text-xs">No reference matches. Try a broader name or edit a manual recipe.</p>}<button type="button" disabled={pending||!templateId} onClick={()=>void useLocalTemplate()} className="min-h-11 rounded border border-slate-400 px-3 text-sm font-semibold disabled:opacity-50">Create local recipe draft</button></section>}
              {photo && <p className="break-all text-xs" role="status">Selected: {photo.name}</p>}
            </div>}
      </fieldset>
      <button type="button" disabled={pending || recording || (!online && kind !== 'text')} onClick={() => void request()} className="rounded bg-culinary-500 px-3 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50">
        {pending ? 'Preparing draft…' : kind === 'dish' ? 'Generate estimated recipe online' : 'Generate recipe draft'}
      </button>
      {kind==='text'&&online&&<button type="button" disabled={pending||recording||rawText.trim().length<20} onClick={()=>void request(true)} className="ml-2 min-h-11 rounded border border-slate-400 px-3 py-2 text-sm font-semibold disabled:opacity-50">Refine with online AI</button>}
      {pending && <><p role="status" className="sr-only">Extracting recipe draft.</p><button type="button" className="ml-2 min-h-11 rounded border px-3 text-xs" onClick={()=>{const current=active.current;active.current=null;current?.abort();setPending(false);setError('Draft preparation canceled. Your local text and any existing draft are kept.');}}>Cancel draft preparation</button></>}
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
      {draft && <div role="status" className="space-y-2 border-t border-slate-300 pt-2 text-sm dark:border-slate-700">
        <strong>{draft.title || 'Untitled draft'}</strong> · {draft.ingredients.length} ingredients · {draft.instructions.length} steps
        {draft.coverImage&&<img src={draft.coverImage} alt="Your selected dish photo, local recipe cover" className="max-h-40 w-auto rounded border object-contain"/>}
        <p>{draft.source==='dish-template'?'Local reference recipe chosen by you, not detected from the photo. Quantities and timings come from the standard template, not your photographed dish; adjust for your recipe. Never rely on a photo for allergen safety.':kind === 'dish' ? 'AI-estimated recipe: the dish photo does not reveal hidden ingredients or exact quantities. Check each ingredient and step, and never rely on it for allergen safety.' : draft.source==='local-rules'||draft.source==='structured-local'?'Local rule-based draft (not AI). Check the captured words, quantities and steps.':'Online AI draft. Check the transcript, quantities and steps.'} Use this draft replaces the fields below without saving.</p>
        {draft.missing.length > 0 && <p role="status">Not supplied or uncertain: {draft.missing.join(', ')}. Review these fields before saving.</p>}
        <button type="button" disabled={pending} className="rounded border border-slate-400 px-3 py-2 font-semibold disabled:opacity-50" onClick={() => { setReviewNote((draft.source==='dish-template'?'Local reference recipe chosen by you, not detected from the photo. Review example quantities, times and ingredients. ':kind === 'dish' ? 'Estimated from a plated dish. Check all ingredients and use your own judgment. ' : draft.source==='local-rules'||draft.source==='structured-local'?'Local rule-based draft (not AI). Review the captured fields. ':'Imported from the source. Review the filled fields. ') + (draft.missing.length ? 'Not supplied or uncertain: ' + draft.missing.join(', ') + '.' : '')); apply(draft); setDraft(null); setRawText(''); setPhoto(null); setDishHint(''); setExpanded(false); }}>
          Use this draft
        </button>
      </div>}
    </div>}
  </section>;
}
