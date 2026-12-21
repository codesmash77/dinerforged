import { useEffect, useRef, useState } from 'react';
import { structuredRecipe } from '../../../shared/structuredRecipe';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import type { Ingredient, IngredientCategory, MeasurementUnit } from '../../types';

const MAX_PHOTO_BYTES = 3 * 1024 * 1024;
const MAX_TEXT = 12_000;
const MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
type Draft = {
  title: string;
  cuisine: string;
  prepTime: number;
  cookTime: number;
  servings: number;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  ingredients: Omit<Ingredient, 'id'>[];
  instructions: string[];
};

const object = (value: unknown): Record<string, unknown> | undefined =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined;
const boundedText = (value: unknown, max: number) =>
  typeof value === 'string' && value.trim() && value.trim().length <= max ? value.trim() : undefined;
const boundedNumber = (value: unknown, min: number, max: number): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : undefined;

function parseDraft(payload: unknown, units: MeasurementUnit[], categories: IngredientCategory[]): Draft {
  const recipe = object(object(payload)?.recipe);
  const title = boundedText(recipe?.title, 160);
  const steps = recipe?.instructions;
  const items = recipe?.ingredients;
  if (!recipe || !title || !Array.isArray(items) || items.length < 1 || items.length > 60 ||
      !Array.isArray(steps) || steps.length < 1 || steps.length > 50) {
    throw new Error('No complete recipe was returned. Try clearer input or enter the recipe manually.');
  }
  const instructions = steps.map(step => boundedText(step, 1_500));
  const ingredients = items.map(value => {
    const item = object(value);
    const name = boundedText(item?.name, 160);
    const amount = boundedNumber(item?.amount, 0, 100_000);
    if (!name || amount === undefined) throw new Error('Some ingredients could not be read. Try clearer input or enter the recipe manually.');
    return {
      name, amount,
      unit: units.find(unit => unit === item?.unit) ?? 'unit',
      category: categories.find(category => category === item?.category) ?? 'Other',
    };
  });
  if (instructions.some(step => step === undefined)) {
    throw new Error('Some steps could not be read. Try clearer input or enter the recipe manually.');
  }
  return {
    title,
    cuisine: boundedText(recipe.cuisine, 80) ?? 'International',
    prepTime: Math.round(boundedNumber(recipe.prepTimeMinutes, 0, 2_880) ?? 15),
    cookTime: Math.round(boundedNumber(recipe.cookTimeMinutes, 0, 2_880) ?? 20),
    servings: Math.round(boundedNumber(recipe.baseServings, 1, 200) ?? 4),
    difficulty: recipe.difficulty === 'Easy' || recipe.difficulty === 'Hard' ? recipe.difficulty : 'Medium',
    ingredients,
    instructions: instructions as string[],
  };
}

async function photoDataUrl(file: File): Promise<string> {
  if (!MIME_TYPES.includes(file.type) || file.size === 0 || file.size > MAX_PHOTO_BYTES) {
    throw new Error('Choose a JPG, PNG, or WebP photo no larger than 3 MB.');
  }
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const jpeg = file.type === 'image/jpeg' && head[0] === 255 && head[1] === 216 && head[2] === 255;
  const png = file.type === 'image/png' && [137,80,78,71,13,10,26,10].every((byte, index) => head[index] === byte);
  const webp = file.type === 'image/webp' && String.fromCharCode(...head.slice(0, 4)) === 'RIFF' &&
    String.fromCharCode(...head.slice(8, 12)) === 'WEBP';
  if (!jpeg && !png && !webp) throw new Error('This file does not match its photo type. Choose a valid JPG, PNG, or WebP.');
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
  const [expanded, setExpanded] = useState(false);
  const [kind, setKind] = useState<'text' | 'photo'>('text');
  const [rawText, setRawText] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const active = useRef<AbortController | null>(null);
  const online = useOnlineStatus();
  useEffect(() => () => { const previous = active.current; active.current = null; previous?.abort(); }, []);

  async function request() {
    if (active.current) return;
    const text = rawText.trim();
    if (kind === 'text' && text.length >= 20 && text.length <= MAX_TEXT) {
      const local = structuredRecipe(text);
      if (local) {
        setError('');
        setDraft(parseDraft({ recipe: local }, units, categories));
        return;
      }
    }
    if (!online) {
      setError('Offline: include a title, an Ingredients heading with measured items, and an Instructions heading with steps.');
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    setPending(true);
    setError('');
    setDraft(null);
    const timeout = window.setTimeout(() => controller.abort(), 20_000);
    try {
      const body = kind === 'photo'
        ? photo ? { imageBase64: await photoDataUrl(photo) } : undefined
        : text.length >= 20 && text.length <= MAX_TEXT ? { rawText: text } : undefined;
      if (!body) throw new Error(kind === 'photo' ? 'Choose a recipe photo first.' : 'Enter 20–12,000 characters of recipe text.');
      const response = await fetch('/.netlify/functions/parse-recipe', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body), signal: controller.signal,
      });
      if (response.status === 429) throw new Error('Recipe extraction is busy. Try again later or enter the recipe manually.');
      if (!response.ok) throw new Error('Recipe extraction is unavailable. You can still enter the recipe manually.');
      const data: unknown = await response.json().catch(() => undefined);
      setDraft(parseDraft(data, units, categories));
    } catch (reason) {
      if (!controller.signal.aborted || active.current === controller) {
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
        setPending(false); setError(''); setDraft(null); setRawText(''); setPhoto(null);
      }
      setExpanded(!expanded);
    }}>Import from text or photo</button>
    {expanded && <div className="mt-3 space-y-3">
      <p className="text-sm">A title, measured ingredients and instructions can be read in this browser. Other text and photos are sent to the AI provider only when you choose Extract a draft. Review and edit the result before saving. Do not include personal information.</p>
      {!online && <p role="status" className="text-sm">Offline: structured text works here. Photos and free-form text need an internet connection.</p>}
      <fieldset disabled={pending} className="min-w-0 space-y-2">
        <legend className="text-sm font-semibold">Import source</legend>
        <div className="flex flex-wrap gap-3">
          <label className="text-sm"><input type="radio" name="recipe-import-source" checked={kind === 'text'} onChange={() => { setKind('text'); setDraft(null); setError(''); }} /> Recipe text</label>
          <label className="text-sm"><input type="radio" name="recipe-import-source" checked={kind === 'photo'} onChange={() => { setKind('photo'); setDraft(null); setError(''); }} /> Recipe photo</label>
        </div>
        {kind === 'text'
          ? <label className="block text-sm">Recipe text to extract<textarea rows={4} maxLength={MAX_TEXT} value={rawText} onChange={event => { setRawText(event.target.value); setDraft(null); setError(''); }} className="mt-1 w-full rounded border border-slate-300 p-2 dark:bg-slate-800" /></label>
          : <label className="block text-sm">Recipe photo to extract (JPG, PNG, WebP; up to 3 MB)<input type="file" accept={MIME_TYPES.join(',')} onChange={event => { setPhoto(event.target.files?.[0] ?? null); setDraft(null); setError(''); }} className="mt-1 block max-w-full" /></label>}
      </fieldset>
      <button type="button" disabled={pending || (!online && kind === 'photo')} onClick={() => void request()} className="rounded bg-culinary-500 px-3 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50">
        {pending ? 'Extracting draft…' : 'Extract a draft'}
      </button>
      {pending && <p role="status" className="sr-only">Extracting recipe draft.</p>}
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
      {draft && <div role="status" className="space-y-2 border-t border-slate-300 pt-2 text-sm dark:border-slate-700">
        <strong>{draft.title}</strong> · {draft.ingredients.length} ingredients · {draft.instructions.length} steps
        <p>Use this draft replaces the recipe fields below without saving. Check quantities and steps.</p>
        <button type="button" className="rounded border border-slate-400 px-3 py-2 font-semibold" onClick={() => { apply(draft); setDraft(null); setRawText(''); setPhoto(null); setExpanded(false); }}>
          Use this draft
        </button>
      </div>}
    </div>}
  </section>;
}
