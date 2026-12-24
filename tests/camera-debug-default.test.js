// Issues 1415, 1421 (the person: 「把相機/骨架除錯變成一個標準的module, 什麼時候開，什麼時候關，menu可以force打開」): debug-view.js
// alone decides: open in a lesson, closed out of it, open everywhere when the menu forces it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createDebugView } from '../src/coach/watch/debug-view.js';

const page = () => {
  const box = Object.assign(new EventTarget(), { checked: false }), classes = new Set(), attrs = {};
  const preview = { classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) }, setAttribute: (k, v) => { attrs[k] = v; } };
  return { document: { getElementById: id => (id === 'camera-debug' ? box : null), querySelector: () => null }, box, preview, classes, attrs };
};

test('issues 1415, 1421: open in a lesson, closed when it is left, open everywhere when forced', () => {
  const p = page(); let lesson = false, changes = 0; const ticks = [];
  const view = createDebugView({ document: p.document, preview: p.preview, practicing: () => lesson, onChange: () => changes++, setInterval: f => { ticks.push(f); return null; } });
  assert.equal(view.shown, false, 'on the map: closed'); assert.equal(p.attrs['aria-hidden'], 'true');
  lesson = true; ticks[0](); assert.equal(view.shown, true, 'a lesson: open by itself'); assert.ok(p.classes.has('camera-debug-visible'));
  lesson = false; ticks[0](); assert.equal(view.shown, false, 'the lesson left: closed (1421)');
  p.box.checked = true; p.box.dispatchEvent(new Event('change')); assert.equal(view.shown, true, 'forced in the menu: open anywhere');
  p.box.checked = false; p.box.dispatchEvent(new Event('change')); assert.equal(view.shown, false);
  assert.equal(changes, 5, 'told at the start and only when it changes'); assert.deepEqual(view.diagnostics, { shown: false, forced: false, lesson: false, camera: true });
});

test('issue 1421: nobody else opens or closes it; the menu switch is 強制打開, off by default', () => {
  assert.match(readFileSync('src/index.html', 'utf8'), /<input id="camera-debug" type="checkbox">強制打開相機／骨架畫面/);
  const panel = readFileSync('src/coach/watch/pose-panel.js', 'utf8');
  assert.match(panel, /debugView=createDebugView\(/); assert.match(panel, /enabled:\(\)=>Boolean\(debugView\?\.shown\)/);
  for (const f of ['src/coach/watch/pose-panel.js', 'src/app.js', 'src/flow/report-panel.js']) assert.doesNotMatch(readFileSync(f, 'utf8'), /classList\.toggle\('camera-debug-visible'/, `${f} leaves it to debug-view.js`);
});

test('issue 1427: the release test checks the view is open by itself in a lesson', () => {
  assert.match(readFileSync('scripts/release-test.mjs', 'utf8'), /issue 1427: in a lesson the camera\/skeleton view is open by itself/);
});

test('issue 1434: in a lesson with the camera closed it is closed; the camera open again, open; forced, open anyway', () => {
  const p = page(); let camera = false; const ticks = [];
  const view = createDebugView({ document: p.document, preview: p.preview, practicing: () => true, cameraOn: () => camera, setInterval: f => { ticks.push(f); return null; } });
  assert.equal(view.shown, false, 'a lesson, the camera closed: nothing to show');
  camera = true; ticks[0](); assert.equal(view.shown, true);
  camera = false; ticks[0](); assert.equal(view.shown, false, 'the camera turned off: closed (1434)');
  p.box.checked = true; p.box.dispatchEvent(new Event('change')); assert.equal(view.shown, true, 'forced: open anyway');
  assert.match(readFileSync('src/coach/watch/pose-panel.js', 'utf8'), /cameraOn:\(\)=>Boolean\(session\.stream\)/);
});

test('issue 2154: the level\'s phase changes: looked at that moment, with no half second in between', () => {
  const p = page(); let lesson = true, told = null, seen = null; p.document.documentElement = {};
  class Observer { constructor(f) { told = f; } observe(node, options) { seen = [node, options]; } }
  const view = createDebugView({ document: p.document, preview: p.preview, practicing: () => lesson, setInterval: () => null, Observer });
  assert.equal(view.shown, true); assert.equal(seen[0], p.document.documentElement); assert.deepEqual(seen[1], { attributes: true, attributeFilter: ['data-level-phase', 'data-play-mode'] });
  lesson = false; told(); assert.equal(view.shown, false, 'back on the map: closed'); assert.ok(!p.classes.has('camera-debug-visible'));
  const css = readFileSync('src/style.css', 'utf8'); assert.match(css, /html\[data-play-mode="on"\]\[data-level-phase="map"\] :is\(\.stage-playback/, 'and these are what hide the course bar');
});
