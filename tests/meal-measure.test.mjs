import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const source = await readFile(new URL('../src/utils/mealMeasure.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } });
const { readMealMeasure, splitMealInstructions } = await import(`data:text/javascript,${encodeURIComponent(outputText)}`);

test('reads mixed fractions, Unicode fractions and complete unit names', () => {
  assert.deepEqual(readMealMeasure('1 1/2 cups'), { amount: 1.5, unit: 'cup' });
  assert.deepEqual(readMealMeasure('2½ tbsp'), { amount: 2.5, unit: 'tbsp' });
  assert.deepEqual(readMealMeasure('0.5kg'), { amount: 0.5, unit: 'kg' });
  assert.deepEqual(readMealMeasure('2 large'), { amount: 2, unit: 'unit' });
  assert.deepEqual(readMealMeasure('1/0 cups'), { amount: 1, unit: 'cup' });
});
test('keeps the cooking instruction after a step label', () => {
  assert.deepEqual(splitMealInstructions('STEP 1\nChop onions.\r\nStep 2: Add broth.'), ['Chop onions.', 'Add broth.']);
});
