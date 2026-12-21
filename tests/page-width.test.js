// The page is never wider than the phone screen (phone full test of 0.19.92: issues 583, 585, 1434 failed at 444 × 961 on a
// 390 × 844 phone: the course list, one row of every course, pushed the page's column to 424 px; the browser zoomed out to fit,
// the app's sizes and the test's taps were off). The page's columns never grow to their content; the course list wraps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rule = (sel) => [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter(([, s]) => s.split(',').map((x) => x.trim()).includes(sel)).map(([, , b]) => b).join(';');

test('the page\'s columns do not grow to their content', () => {
  assert.match(rule('.workspace>*'), /min-width:0/);
});
test('the course list wraps instead of making the page wider', () => {
  assert.match(rule('.course-picker'), /flex-wrap:wrap/);
  assert.doesNotMatch(rule('.course-picker'), /nowrap/);
});
