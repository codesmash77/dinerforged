// Recognize only clearly labelled recipes. Ambiguous quantities remain the
// provider/manual workflow rather than being silently guessed.
const units: Record<string, string> = {
  g: 'g', gram: 'g', grams: 'g', kg: 'kg', oz: 'oz', lb: 'lb', ml: 'ml', l: 'l',
  tsp: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp', tbsp: 'tbsp',
  tablespoon: 'tbsp', tablespoons: 'tbsp', cup: 'cup', cups: 'cup',
  clove: 'clove', cloves: 'clove', slice: 'slice', slices: 'slice',
  can: 'can', cans: 'can', piece: 'piece', pieces: 'piece',
};
const fractions: Record<string, string> = { '¼': '1/4', '½': '1/2', '¾': '3/4', '⅓': '1/3', '⅔': '2/3', '⅛': '1/8' };

export function structuredRecipe(input: string) {
  const lines = input.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (lines.length < 5 || lines.length > 112) return null;
  const ingredientsAt = lines.findIndex(line => /^ingredients\s*:?$/i.test(line));
  const stepsAt = lines.findIndex(line => /^(instructions|method|directions|steps)\s*:?$/i.test(line));
  if (ingredientsAt !== 1 || stepsAt < 3 || stepsAt === lines.length - 1) return null;
  const title = lines[0].replace(/^(?:#+\s+|recipe(?: title)?\s*(?:is|:)\s*)/i, '').trim();
  if (!title || title.length > 160) return null;
  const ingredients = [];
  for (const line of lines.slice(ingredientsAt + 1, stepsAt)) {
    const ingredient = line.replace(/^[-*•]\s+/, '').replace(/[¼½¾⅓⅔⅛]/g, ch => ' ' + fractions[ch]).trim();
    const match = ingredient.match(/^(?:(?:(\d+) +)?(\d+)\s*\/\s*(\d+)|(\d+(?:\.\d+)?|\.\d+))\s+(.+)$/);
    if (!match) return null;
    const amount = match[4] ? Number(match[4]) : Number(match[1] || 0) + Number(match[2]) / Number(match[3]);
    const [first, ...rest] = match[5].split(/\s+/);
    const known = Object.hasOwn(units, first.toLowerCase());
    // Reject ranges, negative quantities, and adjacent numeric tokens.
    if (!Number.isFinite(amount) || amount <= 0 || amount > 100_000 || !/^[\p{L}]/u.test(first) || /^(?:to|or)$/i.test(first) || /^(?:to|or|[-–])\s*\d/i.test(rest.join(' '))) return null;
    const name = (known ? rest.join(' ') : match[5]).replace(/^of\s+/i,'').trim();
    if (!name || name.length > 160) return null;
    ingredients.push({ name, amount, unit: known ? units[first.toLowerCase()] : 'unit', category: 'Other' });
  }
  const instructions = lines.slice(stepsAt + 1).map(line => line.replace(/^(?:[-*•]|(?:step\s+)?\d+[.):])\s+/i, ''));
  if (ingredients.length > 60 || instructions.length > 50 || instructions.some(line => !line || line.length > 1_500)) return null;
  return { title, ingredients, instructions };
}
