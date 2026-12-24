// The second of the two gates for Luna's face (docs/GLB_CHANGE.md, step 5): who changed the model measured its outline and recorded it
// (node scripts/coach-outline.mjs --record); here the GLB in the pull request is measured again. No browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BEFORE_THE_RULE, RECORD, SAME_FACE, VIEWS, HOLLOW, JAW, apart, corner, failures, hollow, measure, nameOf, shaOf } from '../scripts/coach-outline.mjs';

const GLB = new URL('../public/models/luna-v2.glb', import.meta.url), record = JSON.parse(readFileSync(RECORD, 'utf8'));

test('the outline of the Luna in the app was measured by who made her, and is the same measured here', async () => {
  const glb = shaOf(readFileSync(GLB));
  assert.equal(record.glb, glb, 'her GLB changed and its outline was not recorded: node scripts/coach-outline.mjs --record');
  const now = await measure(GLB);
  if (!BEFORE_THE_RULE.includes(glb)) assert.deepEqual(failures(now), []);
  for (const v of VIEWS) assert.ok(apart(now.views[nameOf(v)], record.views[nameOf(v)]).mm <= .05, `${nameOf(v)} is not the outline in the record`);
});

// 「下次叫他在送 GLB 的時候，也順便把兩張影像產生的參照一起放進來」 (ChengYeh, 2026-12-25)
test('a face that changed comes with the two pictures it was made after', () => {
  if (BEFORE_THE_RULE.includes(record.glb) || record.moved <= SAME_FACE) return;
  assert.equal(record.pictures.length, 2, 'node scripts/coach-outline.mjs --record --pictures 45.png,side.png');
  for (const { file, sha256 } of record.pictures) { assert.match(file, /^tools\/coach-glb\/[\w-]+\/[\w.-]+\.(png|jpe?g|webp)$/); assert.equal(shaOf(readFileSync(new URL('../' + file, import.meta.url))), sha256, file); }
});

test('the record has every view, whole', () => {
  assert.deepEqual(Object.keys(record.views), VIEWS.map(nameOf));
  for (const v of VIEWS) assert.ok(record.views[nameOf(v)].points.length > 40 && record.views[nameOf(v)].points.every(Number.isFinite), nameOf(v));
});

test('a corner in the jaw is found where it is; a round jaw and the lips above it are not corners', () => {
  const top = -55, step = .5, line = f => Float64Array.from({ length: 340 }, (_, i) => f(top + i * step));
  const bent = corner(line(y => y < 95 ? 0 : (y - 95) * Math.tan(45 * Math.PI / 180)), top, step);
  assert.ok(Math.abs(bent.turn - 45) < 1 && Math.abs(bent.at - 95) <= .5, JSON.stringify(bent));
  assert.ok(corner(line(y => 60 - Math.sqrt(Math.max(0, 60 ** 2 - (y - 60) ** 2))), top, step).turn < JAW.limit);
  assert.equal(corner(line(y => y < 80 ? 0 : 5), top, step).turn, 0);
});

test('the hollow beside the eye: one, at the eye, soft; and a wrong or missing number never passes', () => {
  const step = .5, line = f => Float64Array.from({ length: (HOLLOW.bottom - HOLLOW.top) / step + 1 }, (_, i) => f(HOLLOW.top + i * step)), dip = at => y => 3 * Math.exp(-(((y - at) / 12) ** 2));
  const good = { at: 1, deep: 2, second: .1, turn: 9 }, views = over => ({ views: Object.fromEntries(VIEWS.map(v => [nameOf(v), { eye: { ...good, ...over }, jaw: { turn: 9, at: 95, ...over?.jaw } }])) });
  assert.equal(hollow(line(dip(0)), step).at, 0); assert.equal(hollow(line(dip(11)), step).at, 11);
  assert.ok(hollow(line(y => dip(-8)(y) + dip(14)(y) - 2 * Math.exp(-(((y - 3) / 5) ** 2))), step).second > HOLLOW.second);
  assert.deepEqual(failures(views()), []);
  for (const wrong of [{ at: 11 }, { at: -5.5 }, { deep: .2 }, { second: 1.3 }, { turn: 30 }, { at: undefined }, { turn: NaN }]) assert.equal(failures(views(wrong)).length, 6, JSON.stringify(wrong));
  for (const jaw of [{ turn: JAW.limit + .1 }, { turn: NaN }]) assert.equal(failures(views({ jaw })).length, 18);
  assert.ok(failures({ views: {} }).length > 0);
});
