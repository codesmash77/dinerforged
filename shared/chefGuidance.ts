// Curated culinary/safety notes are application-owned, not generated links or diagnoses.
// Culinary references: Food Network heavy cream substitute; America's Test Kitchen failed mayo.
// Official safety references are linked from the Chef UI: FDA egg/allergy guidance and USDA danger zone.
const words = (input: string): string => input.toLowerCase().normalize('NFKC').replace(/[^a-z0-9]+/g, ' ').trim();
export const CREAM_NOTE = 'For **1 cup of heavy cream in a cooked sauce or suitable baked recipe**, a common approximation is **¾ cup whole milk + ¼ cup melted unsalted butter**. Whisk slowly until combined. This is a cooking/baking approximation, not a universal 1:1 replacement in every recipe.\n\n- **For whipping:** this mixture will not whip reliably; use heavy whipping cream or a tested whipping alternative.\n- **For a creamy soup or sauce:** unsweetened coconut cream may work if its flavour suits the dish. It will change the taste and texture.\n\nWhat are you making: a sauce, cake, or whipped topping?';
export const MAYO_NOTE = '**Only try to restore a broken emulsion if the ingredients were handled safely.** For uncooked homemade mayo, use pasteurized eggs or egg products. If it was left unrefrigerated too long or you are unsure about safety, discard it.\n\n1. In a clean bowl, add a little water or lemon juice.\n2. Whisk in a small amount of the separated mayo until an emulsion forms.\n3. Add the remaining broken mixture slowly, whisking continuously.\n\nThis improves texture, not food safety. Keep the mayo refrigerated.';

// Conservative, local-only response for clear safety/dietary intent. This is not a classifier guarantee.
export function chefSafetyNote(question: string): string | null {
  const q = words(question);
  if (/\b(allerg\w*|anaphyl\w*|intoleran\w*|coeliac|celiac|gluten free|cross contact)\b/.test(q)) {
    return 'Local Chef tips cannot assess food safety, allergies or personal dietary requirements. **Avoid the known allergen and uncertain substitutes.** Check every ingredient label and possible cross-contact, including shared equipment. A substitution is not a guarantee of safety.\n\nDo not send personal medical information to Cloud AI. If an allergy is severe, use advice from a qualified clinician; if someone is having a serious allergic reaction, seek emergency medical help.';
  }
  if (/\b(canning|home canned|botulism)\b/.test(q)) {
    return 'Local Chef tips cannot assess food safety for home preservation. Use an official, tested recipe for the specific food, jar size and processing method; do not improvise acidity, time or pressure. If safety is uncertain, do not taste the food to decide whether it is safe.';
  }
  if (/\b(contamin\w*|pregnan\w*|spoil\w*|poison\w*|expired|mold|mould|unsafe|safe|safety|raw|undercook\w*|pasteuri[sz]\w*|left out|left on the counter|room temperature for|sat out|sitting out|unrefrigerat\w*)\b/.test(q) || (/\bovernight\b/.test(q) && /\b(left|eat|counter|warm|outside|forgot)\b/.test(q))) {
    return 'Local Chef tips cannot assess food safety from a description. **Do not taste food to test whether it is safe.** USDA guidance says to refrigerate perishables at or below 40°F (4.4°C) and discard them when left unrefrigerated for more than 2 hours, or 1 hour above 90°F (32.2°C).\n\nFor uncooked egg recipes, including homemade mayonnaise, FDA recommends pasteurized eggs or egg products. If storage, contamination or ingredient safety is uncertain, discard the food rather than relying on a rescue technique.';
  }
  return null;
}

export function chefReferenceNote(question: string): string | null {
  const q = words(question);
  if (/\b(heavy cream|whipping cream)\b/.test(q) && (/\b(substitut\w*|replac\w*|instead|alternative|swap|out of|don t have|whip\w*)\b/.test(q) || q === 'heavy cream')) return CREAM_NOTE;
  if (/\b(mayo|mayonnaise|aioli)\b/.test(q) && /\b(brok\w*|split|separat\w*|emulsi\w*|fix|rescue)\b/.test(q)) return MAYO_NOTE;
  return null;
}

export const CHEF_SAFETY_SOURCES = [
  { label: 'FDA · Egg safety', url: 'https://www.fda.gov/food/buy-store-serve-safe-food/what-you-need-know-about-egg-safety' },
  { label: 'FDA · Food allergies', url: 'https://www.fda.gov/food/buy-store-serve-safe-food/food-allergies-what-you-need-know' },
  { label: 'USDA · Safe temperatures and storage', url: 'https://ask.fsis.usda.gov/article/What-is-the-Danger-Zone' },
] as const;
