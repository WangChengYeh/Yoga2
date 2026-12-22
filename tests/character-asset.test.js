import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { loadCharacter } from './helpers/character.js';

// #1549 「先把牙齒藏起來，然後才開始講話」: Luna's lips are closed until she speaks.
test('Luna has a mouthClosed morph; the mouth keeps it shut at rest and opens it for a line, easing', async () => {
  const { createMouthMotion, CLOSE_SECONDS } = await import('../src/coach/watch/mouth.js');
  const model = await loadCharacter(); let has = false; model.traverse((o) => { if (o.morphTargetDictionary?.mouthClosed !== undefined) has = true; }); assert.equal(has, true);
  const mouth = createMouthMotion(model); assert.equal(mouth.closed, 1, 'shut at rest');
  mouth.setAmount(0, true, 0); mouth.setAmount(.3, true, CLOSE_SECONDS / 2); assert.ok(mouth.closed > 0 && mouth.closed < 1, 'opening, not at once');
  mouth.setAmount(.4, true, CLOSE_SECONDS * 2); assert.equal(mouth.closed, 0, 'open while she speaks');
  mouth.setAmount(0, true, CLOSE_SECONDS * 2.05); assert.equal(mouth.closed, 0, 'a pause between syllables does not shut it');
  mouth.setAmount(0, false, CLOSE_SECONDS * 3); mouth.setAmount(0, false, CLOSE_SECONDS * 5); assert.equal(mouth.closed, 1, 'shut again after the line');
});

// issue 1747: her recipe ran glb_edit, then recolour …: mouth_open, teeth and mouth_closed were missing, so a rebuild had no
// mouth shapes, no teeth, and no lip sheet (it shows only through mouthClosed).
test('issue 1747: luna-source.json builds with every tools/coach-glb step its modifications name, mouth before colour', () => {
  const src = JSON.parse(readFileSync('public/models/luna-source.json', 'utf8'));
  const steps = [...src.build.matchAll(/tools\/coach-glb\/(\w+)\.py/g)].map(m => m[1]);
  const named = new Set(src.modifications.flatMap(m => [...m.matchAll(/tools\/coach-glb\/(\w+)\.py/g)].map(x => x[1])));
  for (const n of named) if (!['fit_outlines', 'teeth_rays', 'jaw'].includes(n)) assert.ok(steps.includes(n), n);
  const at = n => steps.indexOf(n);
  assert.ok(at('glb_edit') < at('mouth_open') && at('mouth_open') < at('teeth') && at('teeth') < at('mouth_closed') && at('mouth_closed') < at('recolour') && at('recolour') < at('lip_patch'), steps.join(' → '));
  assert.ok(src.modifications.some(m => /issue 1549/.test(m) && /mouth_closed\.py/.test(m)));
});

test('issue 1787: Luna\'s recipe names its source file and that file\'s SHA-256, so the build can be checked elsewhere', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = JSON.parse(await readFile(new URL('../public/models/luna-source.json', import.meta.url), 'utf8'));
  assert.match(src.source_sha256, /^[0-9a-f]{64}$/);
  assert.match(src.source_url, /release_1\.7_rigged_lit\.glb/);
});
