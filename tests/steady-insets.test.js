import test from 'node:test';
import assert from 'node:assert/strict';
import { steadyInsets, observeStageInsets, INSET_HOLD_MS } from '../src/devices/stage-camera/framing.js';

// Issue 566 「螢幕跟menu 同時在動」: the hint box changed height with every hint and the framing followed.
const inset = bottom => ({ left: 0, right: 0, top: 60, bottom });

test('issue 566: a hint box that flips between one and two lines does not move the framing', () => {
  const since = {}; let current = inset(0), t = 0; const seen = new Set();
  for (let i = 0; i < 40; i++) { t += 400; current = steadyInsets(current, inset(i % 2 ? 180 : 150), since, t); if (i) seen.add(current.bottom); }
  assert.deepEqual([...seen], [180]);
});

test('issue 566: a larger inset is taken at once; a smaller one after it has held', () => {
  const since = {}; let current = steadyInsets(inset(150), inset(220), since, 0);
  assert.equal(current.bottom, 220);
  current = steadyInsets(current, inset(150), since, 1000); assert.equal(current.bottom, 220);
  current = steadyInsets(current, inset(150), since, 1000 + INSET_HOLD_MS - 1); assert.equal(current.bottom, 220);
  current = steadyInsets(current, inset(150), since, 1000 + INSET_HOLD_MS); assert.equal(current.bottom, 150);
});

test('issue 566: growing again restarts the wait', () => {
  const since = {}; let current = inset(220);
  current = steadyInsets(current, inset(150), since, 0);
  current = steadyInsets(current, inset(220), since, 3000);
  current = steadyInsets(current, inset(150), since, 3500);
  current = steadyInsets(current, inset(150), since, 3500 + INSET_HOLD_MS - 1); assert.equal(current.bottom, 220);
});

test('issue 1881: the view buttons in the open ⋯ menu take no room from her; on the stage they do', () => {
  const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
  const box = (r, inMenu) => ({ getClientRects: () => [r], getBoundingClientRect: () => r, closest: s => (inMenu && s === '#practice-settings-content' ? {} : null) });
  const insets = inMenu => observeStageInsets({ Observer: null, later: () => 0, viewport: { getBoundingClientRect: () => rect(0, 0, 390, 700) }, now: () => 0,
    document: { querySelectorAll: () => [box(rect(98, 398, 250, 52), inMenu)] } }).value;
  assert.deepEqual(insets(true), observeStageInsets({ Observer: null, later: () => 0, viewport: { getBoundingClientRect: () => rect(0, 0, 390, 700) }, now: () => 0, document: { querySelectorAll: () => [] } }).value);
  assert.notDeepEqual(insets(false), insets(true));
});

test('issue 566: another size of picture (the camera comes on beside her) has its own margins at once; nothing is held from the old one', () => {
  const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height }); let size = rect(0, 0, 390, 844), bar = rect(8, 640, 374, 196);
  const overlay = { getClientRects: () => [bar], getBoundingClientRect: () => bar, closest: () => null };
  const stage = observeStageInsets({ Observer: null, later: () => 0, now: () => 0, viewport: { getBoundingClientRect: () => size }, document: { querySelectorAll: () => [overlay] } }); const tall = stage.value.bottom;
  size = rect(0, 0, 390, 466); bar = rect(8, 420, 374, 46); stage.refresh(); assert.ok(stage.value.bottom < tall && stage.value.bottom < 80, `${stage.value.bottom} of 466 (${tall} before)`);
});

test('issue 2198: out of a show the lesson has its own bars at once, and the picture laid out for a new size before it is drawn', async () => {
  const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height }); let bar = rect(8, 640, 374, 196);
  const overlay = { getClientRects: () => [bar], getBoundingClientRect: () => bar, closest: () => null };
  const stage = observeStageInsets({ Observer: null, later: () => 0, now: () => 0, viewport: { getBoundingClientRect: () => rect(0, 0, 390, 844) }, document: { querySelectorAll: () => [overlay] } }), show = stage.value.bottom;
  bar = rect(8, 770, 374, 66); stage.refresh([]); assert.equal(stage.value.bottom, show, 'a bar that comes and goes is held steady (an observer passes its entries)');
  stage.refresh(true); assert.ok(stage.value.bottom < show, 'another picture begins: at once');
  const app = (await import('node:fs')).readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(app, /if\(!framedLesson\)autoInsets\?\.refresh\(true\);/); assert.match(app, /new ResizeObserver\(\(\) => \{ resize\(true\);[^\n]*autoFraming\?\.update\(performance\.now\(\)\);[^\n]*picture\.draw\(scene, camera\)/);
});
