import { chefReferenceNote, chefSafetyNote } from '../../shared/chefGuidance';
export const CHEF_QUESTION_LIMIT = 1200;

const substitutes = [
  { keys: ['heavy cream', 'whipping cream'], substitute: 'unsweetened coconut cream', reasoning: 'For soups or sauces when a coconut note fits. It is not a reliable substitute for whipping or baking.' },
  { keys: ['plain yogurt', 'plain yoghurt', 'greek yogurt', 'greek yoghurt'], substitute: 'plain sour cream', reasoning: 'Useful in a cold dip or topping. Taste before adding acid and do not assume the same result in baking.' },
  { keys: ['pecorino romano', 'pecorino'], substitute: 'Parmesan', reasoning: 'Works as a grated topping where a milder flavour is fine. Taste before adding extra salt.' },
  { keys: ['parmesan cheese', 'parmesan'], substitute: 'Pecorino Romano', reasoning: 'A sharper, often saltier grated topping. Start with less and taste.' },
  { keys: ['guanciale'], substitute: 'pancetta', reasoning: 'A common pork alternative for rendered fat and savoury flavour. It changes the flavour and is not suitable for pork restrictions.' },
  { keys: ['pancetta'], substitute: 'guanciale', reasoning: 'A pork alternative for rendering into a sauce. Its fat content and flavour differ.' },
  { keys: ['butter'], substitute: 'olive oil', reasoning: 'An option for gently sautéing vegetables. It does not replace solid butter in pastry, frosting or creamed batters.' },
  { keys: ['olive oil'], substitute: 'a neutral cooking oil', reasoning: 'Useful when the recipe uses oil for sautéing rather than for its flavour. This does not recreate the taste of olive oil.' },
  { keys: ['lemon juice'], substitute: 'lime juice', reasoning: 'For adjusting a dressing or finishing a sauce to taste, not as a measured replacement in a tested canning recipe.' },
  { keys: ['lime juice'], substitute: 'lemon juice', reasoning: 'For adjusting acidity in a dressing to taste. It will change the citrus flavour.' },
  { keys: ['fresh parsley'], substitute: 'fresh chives', reasoning: 'An optional fresh garnish when a mild onion flavour fits. Use less at first.' },
] as const;

const simplify = (input: string) => input.toLowerCase().normalize('NFKC').replace(/[^a-z0-9]+/g, ' ').trim();

export function findSmartSubstitute(ingredientName: string) {
  if (ingredientName.length > CHEF_QUESTION_LIMIT) return null;
  const clean=simplify(ingredientName);
  if(!clean)return null;
  // Match the whole ingredient, never a word inside compound foods such as
  // peanut butter, cocoa butter or butter beans. Recognize only known simple
  // question forms and optional preparation descriptors.
  const subject=clean
    .replace(/^(?:what can i use instead of|what can i substitute for|what can i replace|can i substitute(?: for)?|can i replace|(?:a )?substitute for|(?:a )?replacement for|(?:an )?alternative to|out of|i don t have)\s+/,'')
    .replace(/\s+(?:substitute|replacement|alternative)$/,'')
    .replace(/^(?:melted|softened|unsalted|salted|chopped|grated|sliced)\s+/,'');
  const found=substitutes.find(item=>item.keys.some(key=>key===subject));
  return found?{substitute:found.substitute,reasoning:found.reasoning}:null;
}

const general = 'I can offer a few built-in cooking tips, not an answer to every question. Try “heavy cream substitute,” “why did my vegetables steam?” or “how to deglaze a pan.” Browse Techniques for more guides.';

export function localChefReply(question: string): string {
  const clean = simplify(question);
  if (!clean || question.length > CHEF_QUESTION_LIMIT) return general;
  // Curated safety/culinary guidance is local and does not make safety guarantees.
  const safety = chefSafetyNote(question);
  if (safety) return safety;
  const reference = chefReferenceNote(question);
  if (reference) return reference;
  if (/\b(deglaz\w*|brown bits)\b/.test(clean)) return 'When the pan is not smoking, move it off the heat and add a small splash of water or stock. Loosen the browned bits with a wooden utensil, then return to low heat if you want to reduce the sauce.';
  if (/\b(steam\w*|soggy|browning|brown)\b/.test(clean) && /\b(vegetable\w*|mushroom\w*|pan)\b/.test(clean)) return 'A crowded pan traps steam. Pat the vegetables dry, leave space between pieces, and cook in batches so moisture can escape. Let one side colour before stirring.';
  if (/\b(sauce|dressing)\b/.test(clean) && /\b(split|separat\w*|emulsi\w*)\b/.test(clean)) return 'For a separated vinaigrette, whisk the watery ingredients first, then drizzle in the oil while whisking. This tip is for dressings, not a way to make a questionable sauce safe.';
  const substituteIntent = /\b(substitut\w*|replac\w*|instead|alternative|swap|out of|don t have)\b/.test(clean);
  const direct = substitutes.some(item => item.keys.some(key => key === clean));
  const parsed = substituteIntent || direct ? findSmartSubstitute(question) : null;
  return parsed ? 'Try ' + parsed.substitute + '. ' + parsed.reasoning : general;
}
