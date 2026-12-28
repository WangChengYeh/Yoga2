// The coaches kept as samples under tools/ are not in the app, so tests/coach-ok.test.js does not measure them. Here they are held to the same
// rules, and the README beside each one has to say which it does not meet: a sample that fails never reads as one that is ready.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { loadCharacter } from './helpers/character.js';
import { coachOk } from './helpers/coach-ok.js';
import { chinPatches } from './helpers/face-light.js';

const samples = readdirSync('tools/coach-glb', { recursive: true }).filter(f => f.endsWith('.glb') && f.split(/[\\/]/).includes('baseline')).map(f => join('tools/coach-glb', f)).sort();

for (const path of samples) test(`issue 2924: ${basename(path)}: its README names every rule of glb-ok it does not meet`, async () => {
  const readme = join(dirname(path), 'README.md');
  assert.ok(existsSync(readme), `${readme} is missing`);
  const line = readFileSync(readme, 'utf8').split('\n').find(l => l.startsWith(`| \`${basename(path)}\` |`));
  assert.ok(line, `${readme}: no line for ${basename(path)} in the table of glb-ok`);
  const named = [...line.split('|')[2].matchAll(/`([\w-]+)`/g)].map(m => m[1]).sort();
  const missed = coachOk(await loadCharacter(path), readFileSync(path)).filter(r => !r.ok).map(r => r.id).sort();
  assert.deepEqual(named, missed);
});

test('issue 2924: the ragged patch under the chin of Luna V6 is on the Body, and is seen; the Luna in the app has none', async () => {
  assert.equal(chinPatches(await loadCharacter('public/models/luna-v2.glb')), 0);
  for (const name of ['candidate', 'Luna-arc-v6']) assert.ok(chinPatches(await loadCharacter(`tools/coach-glb/face-lab/baseline/v6/${name}.glb`)) > 20, name);
});
