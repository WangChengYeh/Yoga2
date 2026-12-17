// From a pet's photo to a coach (the person, 2026-12-18: 「改善放入照片就生成GLb的code」): what can be checked without Blender and a photo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { COLORS, PATTERNS, SHAPE } from '../scripts/coach/recipe.mjs';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), run = (...args) => spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/coach-photo.mjs', import.meta.url)), ...args], { encoding: 'utf8' });
test('it says how to use it, and takes no places outside the picture', () => {
  assert.match(run().stderr, /usage: npm run coach-photo/); assert.match(run('cat.jpg', 'Big Cat', '阿橘').stderr, /usage/);
  assert.match(run('cat.jpg', 'orange', '阿橘', '--eyes', '.4,.3', '1.7,.3').stderr, /--eyes: 2/); assert.match(run('no-such-cat.jpg', 'nobody-has-this-id', '阿橘').stderr, /No such photo/);
});
test('what it reads is what a recipe may say', () => {
  const reader = read('scripts/coach/read_photo.py'), colors = reader.match(/'colors': \{([^}]*)\}/)[1]; for (const k of Object.keys(COLORS)) assert.match(colors, new RegExp(`'${k}': `), k);
  for (const k of Object.keys(SHAPE)) assert.ok(reader.includes(`'${k}'`) || new RegExp(`\\b${k}=`).test(reader), k); for (const p of PATTERNS) assert.ok(reader.includes(`'${p}'`), p);
});
test('the photo stays out of the repository and of the network', () => {
  for (const f of ['scripts/coach-photo.mjs', 'scripts/coach/read_photo.py', 'scripts/coach/compare_photo.py', 'scripts/coach/find_pet.swift']) assert.doesNotMatch(read(f), /https?:|fetch\(|urllib|URLSession|requests/, f);
  const ignored = read('.gitignore'); for (const kind of ['jpg', 'jpeg', 'png', 'heic']) assert.match(ignored, new RegExp(`^coaches/\\*\\.${kind}$`, 'm')); assert.match(ignored, /^test-results\/$/m);
});
test('two coaches made at the same time do not draw each other: free ports', () => { const made = read('scripts/coach.mjs'); assert.match(made, /server\.listen\(0,/); assert.match(made, /remote-debugging-port=0/); });
