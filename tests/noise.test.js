// issue 2125: the clouds of the beach were cut by straight lines on the OnePlus. The noise's number for a point was made with
// fract(sin(…)), which the phone's chip works out differently for the same point from two squares.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { NOISE } from '../src/show-kit/noise.js';

const files = d => readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? files(`${d}/${e.name}`) : e.name.endsWith('.js') ? [`${d}/${e.name}`] : []));

test('issue 2125: no shader makes its noise from sin of a point; the one noise is made with whole numbers', () => {
  const root = new URL('../src', import.meta.url).pathname;
  const bad = files(root).filter(f => /fract\(\s*sin\(\s*dot\(/.test(readFileSync(f, 'utf8')));
  assert.deepEqual(bad, []);
  assert.ok(!/sin\(/.test(NOISE) && /uvec2/.test(NOISE));
});

test('issue 2125: the noise is even from 0 to 1 and a point does not follow its neighbour', () => {
  const h = (a, b) => { let x = (Math.imul(a, 1597334677) ^ Math.imul(b, 3812015801)) >>> 0; x = Math.imul(x ^ (x >>> 15), 2246822519) >>> 0; x = (x ^ (x >>> 13)) >>> 0; x = Math.imul(x, 3266489917) >>> 0; return ((x ^ (x >>> 16)) >>> 8) / 16777216; };
  for (const k of ['1597334677u', '3812015801u', '2246822519u', '3266489917u']) assert.ok(NOISE.includes(k), k);
  let s = 0, q = 0, c = 0, k = 0; for (let a = -100; a < 100; a++) for (let b = -100; b < 100; b++) { const v = h(a, b) - .5; s += v; q += v * v; c += v * (h(a + 1, b) - .5); k++; }
  assert.ok(Math.abs(s / k) < .01, `mean ${s / k}`); assert.ok(Math.abs(q / k - 1 / 12) < .004, `spread ${q / k}`); assert.ok(Math.abs(c / q) < .03, `neighbours ${c / q}`);
});
