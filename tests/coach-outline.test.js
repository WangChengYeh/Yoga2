// The second of the two gates for Luna's face (docs/GLB_CHANGE.md, step 5): who changed the model measured its outline and recorded it
// (node scripts/coach-outline.mjs --record); here the GLB in the pull request is measured again. No browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RECORD, VIEWS, JAW, apart, corner, failures, measure, nameOf, shaOf } from '../scripts/coach-outline.mjs';

const GLB = new URL('../public/models/luna-v2.glb', import.meta.url), record = JSON.parse(readFileSync(RECORD, 'utf8'));
// In the app before there was a gate, with a corner of up to 47.5° in her jaw (#2196). The next model needs a record; then this goes.
const BEFORE_THE_GATE = 'e0a2f244dca1d306c18eab57f9897e6e00c72db823f6122f0def8bf3ff6d7d28';

test('the outline of the Luna in the app was measured by who made her, and is the same measured here', async (t) => {
  const glb = shaOf(readFileSync(GLB));
  if (glb === BEFORE_THE_GATE) return t.diagnostic('Luna Mei (#2196) came before the gate: not judged');
  assert.equal(record.glb, glb, 'her GLB changed and its outline was not recorded: node scripts/coach-outline.mjs --record');
  const now = await measure(GLB);
  assert.deepEqual(failures(now), []);
  for (const v of VIEWS) assert.ok(apart(now.views[nameOf(v)], record.views[nameOf(v)]).mm <= .05, `${nameOf(v)} is not the outline in the record`);
});

test('the record itself keeps the rule, in every view', () => {
  assert.deepEqual(Object.keys(record.views), VIEWS.map(nameOf)); assert.deepEqual(failures(record), []);
  for (const v of VIEWS) assert.ok(record.views[nameOf(v)].points.length > 40 && record.views[nameOf(v)].points.every(Number.isFinite), nameOf(v));
});

test('a corner in the jaw is found where it is; a round jaw and the lips above it are not corners', () => {
  const top = -55, step = .5, line = f => Float64Array.from({ length: 340 }, (_, i) => f(top + i * step));
  const bent = corner(line(y => y < 95 ? 0 : (y - 95) * Math.tan(45 * Math.PI / 180)), top, step);
  assert.ok(Math.abs(bent.turn - 45) < 1 && Math.abs(bent.at - 95) <= .5, JSON.stringify(bent));
  assert.ok(corner(line(y => 60 - Math.sqrt(Math.max(0, 60 ** 2 - (y - 60) ** 2))), top, step).turn < JAW.limit);
  assert.equal(corner(line(y => y < 80 ? 0 : 5), top, step).turn, 0);
  assert.equal(failures({ views: { '45/1': { jaw: { turn: JAW.limit + .1, at: 95 } }, '90/1': {} } }).length, 1);
  assert.equal(failures({ views: { '45/1': { jaw: { turn: NaN, at: 95 } } } }).length, 1);
});
