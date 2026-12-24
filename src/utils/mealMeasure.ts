import type { MeasurementUnit } from '../types';

const FRACTIONS: Record<string, string> = {
  '¼': '1/4', '½': '1/2', '¾': '3/4', '⅓': '1/3', '⅔': '2/3',
  '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8',
};

const UNITS: Record<string, MeasurementUnit> = {
  g: 'g', gram: 'g', grams: 'g', kg: 'kg', kilogram: 'kg', kilograms: 'kg',
  oz: 'oz', ounce: 'oz', ounces: 'oz', lb: 'lb', lbs: 'lb', pound: 'lb', pounds: 'lb',
  ml: 'ml', milliliter: 'ml', milliliters: 'ml', l: 'l', liter: 'l', liters: 'l',
  tsp: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp', tbsp: 'tbsp',
  tablespoon: 'tbsp', tablespoons: 'tbsp', cup: 'cup', cups: 'cup',
  can: 'can', cans: 'can', clove: 'clove', cloves: 'clove', slice: 'slice', slices: 'slice',
};

export function readMealMeasure(measure: string): { amount: number; unit: MeasurementUnit } {
  const input = measure.trim().toLowerCase().replace(/[¼½¾⅓⅔⅛⅜⅝⅞]/g, (fraction) => ' ' + FRACTIONS[fraction]).trim();
  const fraction = input.match(/^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)(?![\d/])\s*/);
  const decimal = fraction ? null : input.match(/^(?:\d+(?:\.\d+)?|\.\d+)(?![\d./])\s*/);
  const amount = fraction
    ? Number(fraction[1] ?? 0) + Number(fraction[2]) / Number(fraction[3])
    : decimal ? Number(decimal[0]) : 1;
  const rest = input.slice(fraction?.[0].length ?? decimal?.[0].length ?? 0);
  const token = rest.match(/^[a-z]+/)?.[0] ?? '';
  return { amount: Number.isFinite(amount) && amount > 0 ? amount : 1, unit: Object.hasOwn(UNITS, token) ? UNITS[token] : 'unit' };
}

/** Exact structured quantities only. Source wording remains visible when a
 * quantity is missing, approximate, compound or not representable. */
export function readVerifiedMealMeasure(measure: string): { amount: number; unit: MeasurementUnit } | null {
  const input = measure.trim().toLowerCase().replace(/[¼½¾⅓⅔⅛⅜⅝⅞]/g, fraction => ' ' + FRACTIONS[fraction]).trim();
  const match=input.match(/^(?:(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)|(\d+(?:\.\d+)?|\.\d+))\s*([a-z]+)?$/);
  if(!match)return null;
  const amount=match[4]!==undefined?Number(match[4]):Number(match[1]??0)+Number(match[2])/Number(match[3]);
  const token=match[5]??'';
  if(!Number.isFinite(amount)||amount<=0||amount>1e8||token&&!Object.hasOwn(UNITS,token))return null;
  return {amount,unit:token?UNITS[token]:'unit'};
}

export function splitMealInstructions(text: string): string[] {
  return text.split(/\r?\n/)
    .map((line) => line.trim().replace(/^step\s+\d+(?:\s*[:.)-]\s*|\s+|$)/i, ''))
    .filter(Boolean);
}
