import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

// v0.17.18: practice-scene.js imported './coach-look.js' without ?v=, so a phone kept the cached old coach-look.js,
// the new import `lookForCoach` was missing and the practice room did not start (「練習空間未能啟動」).
// Every relative module import carries the release's ?v= (scripts/prepare-release.mjs rewrites it each release).
test('every relative JS import in src carries ?v= so a release never mixes cached old modules with new ones', () => {
  const files = [], walk = d => readdirSync(d).forEach(n => { const p = join(d, n); statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') && files.push(p); });
  walk('src');
  const bare = [];
  for (const f of files) for (const m of readFileSync(f, 'utf8').matchAll(/(?:from|import\()\s*'(\.{1,2}\/[^'?]+\.js)'/g)) bare.push(`${f}: ${m[1]}`);
  assert.deepEqual(bare, []);
});
