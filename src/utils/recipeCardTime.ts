// Display only values actually present in the recipe model. An explicit
// non-negative zero is meaningful (e.g. no cooking); absent/invalid is not.
export function recipeCardTime(prep: unknown, cook: unknown): string[] {
  const entries: [string, unknown][] = [['Prep',prep],['Cook',cook]];
  const known=entries.filter(([,v])=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=2880);
  return known.length?known.map(([part,v])=>part+' '+v+' min'):['Time not specified'];
}
