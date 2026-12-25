// #1593 「手機預設用 2048² 軟陰影」: phones and a lowered picture draw the 1024² shadow; only a big computer the 2048².
import test from 'node:test';
import assert from 'node:assert/strict';
import { setShadowQuality, STAGE_LIGHTS } from '../src/devices/display/lighting.js';
import { createPacing } from '../src/devices/gpu/pacing.js';

const lights = () => { const mapSize = { x: 2048, y: 2048, set(a, b) { this.x = a; this.y = b; } }; let gone = 0; return { key: { shadow: { mapSize, map: { dispose: () => gone++ } } }, gone: () => gone }; };

test('setShadowQuality sets the size once and lets the old map go', () => {
  const l = lights();
  assert.equal(setShadowQuality(l, 'low'), true); assert.equal(l.key.shadow.mapSize.x, STAGE_LIGHTS.key.lowShadowMap); assert.equal(l.gone(), 1); assert.equal(l.key.shadow.map, null);
  assert.equal(setShadowQuality(l, 'low'), false, 'nothing to do the second time');
  assert.equal(setShadowQuality(l, 'high'), true); assert.equal(l.key.shadow.mapSize.x, STAGE_LIGHTS.key.shadowMap);
});

function pacingOn({ ios = false, coarse = false, memory = 8, saving = false, screen = 2 } = {}, ask = p => p.shadow()) {
  const listeners = { addEventListener() {}, removeEventListener() {} };
  const window = { ...listeners, devicePixelRatio: screen, navigator: { deviceMemory: memory }, matchMedia: (q) => ({ matches: coarse && /coarse/.test(q) }) };
  const document = { ...listeners, hidden: false, visibilityState: 'visible', getElementById: () => ({ value: '', checked: false, textContent: '', hidden: false, dataset: {}, style: {}, classList: { toggle() {}, add() {}, remove() {} }, addEventListener() {}, setAttribute() {}, querySelectorAll: () => [] }), querySelector: () => null, querySelectorAll: () => [] };
  const p = createPacing({ document, window, powerSaving: () => saving, iosWeb: ios, onRuntime() {}, onTask() {}, onChange() {}, onSetting() {}, completion: () => null });
  try { return ask(p); } finally { p.dispose(); }
}

test('pacing.shadow: low on an iPhone, a touch phone, 4 GB, or in power saving; high on a computer', () => {
  assert.equal(pacingOn(), 'high');
  assert.equal(pacingOn({ ios: true }), 'low');
  assert.equal(pacingOn({ coarse: true }), 'low');
  assert.equal(pacingOn({ memory: 4 }), 'low');
  assert.equal(pacingOn({ saving: true }), 'low');
});

test('issue 2400: the 3D is drawn at 1.25 at most on an iPhone, 1.75 elsewhere, 1 in power saving; never above the screen itself', () => {
  const both = p => [p.maxPixelRatio(), p.pixelRatio()];
  assert.deepEqual(pacingOn({ ios: true, screen: 3 }, both), [1.25, 1.25]);
  assert.deepEqual(pacingOn({ screen: 3 }, both), [1.75, 1.75]);
  assert.equal(pacingOn({ screen: 3, saving: true }, p => p.pixelRatio()), 1);
  assert.equal(pacingOn({ ios: true, screen: 3, saving: true }, p => p.pixelRatio()), 1);
  assert.deepEqual(pacingOn({ screen: 1 }, both), [1, 1]);
});
