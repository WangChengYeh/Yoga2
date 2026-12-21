// issue 1601: one name for one thing on the screen (docs/TERMS.md). English eyebrows, 「練習空間」 beside 「瑜伽館」, and 「下載 Luna」
// in apps where Luna is built in, are gone; Tour and Yoga stay: the person named them (issues 1389, 1394).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
test('issue 1601: the page uses the terms in docs/TERMS.md', () => {
  const html = read('src/index.html'), app = read('src/app.js').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(html, /class="eyebrow">[A-Z][A-Z ]+</, 'no English eyebrow');
  assert.doesNotMatch(html + app, /練習空間/); assert.doesNotMatch(html + app, /下載 Luna|角色已下載/);
  assert.match(read('docs/TERMS.md'), /\| Yoga \|[^\n]*純瑜伽 -> yoga/);
});
