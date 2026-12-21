import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const source = await readFile(new URL('../src/utils/kitchenTimer.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } });
const { remainingAt, timerProgress } = await import(`data:text/javascript,${encodeURIComponent(outputText)}`);

test('uses the deadline when browser time advances without interval callbacks', () => {
  assert.equal(remainingAt(300_000, 131_000), 169);
  assert.equal(remainingAt(300_000, 299_999), 1);
  assert.equal(remainingAt(300_000, 310_000), 0);
});

test('progress stays within bounds after adding time or completing', () => {
  assert.equal(timerProgress(300, 420), 0);
  assert.equal(timerProgress(300, 150), 50);
  assert.equal(timerProgress(300, 0), 100);
});
