// The person, 2026-12-19: 「換場景就歸零」 — one rule, in one place: the person's turn and zoom go to zero when the scene shown
// changes (stageCamera.scene); nothing else resets them but their own double tap.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three';
import { createStageCamera } from '../src/devices/stage-camera/index.js';

const stage = () => { const camera = new THREE.PerspectiveCamera(45, .5, .1, 400); return createStageCamera({ camera, controls: { target: new THREE.Vector3(), update() {} } }); };

test('a new scene name: to zero; the same name, or the first one (the view kept from the last visit, issue 1185): kept', () => {
  const s = stage(); s.person.set({ turnDeg: 40, zoom: 2 });
  assert.equal(s.scene('hall||page'), false); assert.equal(s.person.value.turnDeg, 40, 'the first frame keeps what was restored');
  assert.equal(s.scene('hall||page'), false); assert.equal(s.person.value.turnDeg, 40);
  assert.equal(s.scene('town||page'), true); assert.deepEqual(s.person.value, { turnDeg: 0, upDeg: 0, zoom: 1 });
});

test('put aside and back (a kitten, a check\'s own drag) is not a reset', () => {
  const s = stage(); s.person.set({ turnDeg: 25, upDeg: 5, zoom: 1.5 }); const back = s.person.aside();
  assert.deepEqual(s.person.value, { turnDeg: 0, upDeg: 0, zoom: 1 }); s.person.add({ turnDeg: 60 }); back();
  assert.deepEqual(s.person.value, { turnDeg: 25, upDeg: 5, zoom: 1.5 });
});

// Found by a tracer, 2026-12-25: 「重設視角」 was 「正面」 once more: pinched too near, she stayed cut off at the waist while 「好，視角已重設」 was said.
test('issue 305: 「重設視角」 (the ⋯ menu, or said) puts back how near too, as the double tap does', () => {
  assert.match(readFileSync(new URL('../src/app.js', import.meta.url), 'utf8'), /\$\('reset-view'\)\.addEventListener\('click', \(\) => \{[^\n]*setView\('front'\); stageCamera\.person\.set\(\{ zoom: 1 \}\);/);
  const s = stage(); s.person.set({ turnDeg: 40, zoom: .5 }); s.person.set({ turnDeg: 0, upDeg: 0 }); s.person.set({ zoom: 1 }); assert.equal(s.person.none, true);
});

// Round 69: said while a kitten was looked at, she answered 「好，視角已重設。」 and the picture stayed the kitten's, the lesson held.
test('issue 305: 「重設視角」 or a side of her, said while a kitten is looked at, ends the look first', () => {
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(app, /\$\('reset-view'\)\.addEventListener\('click', \(\) => \{ kittenLook\?\.giveBack\(\);/); assert.match(app, /'\[data-view\]'\)\.forEach\(\(b\) => b\.addEventListener\('click', \(\) => \{ kittenLook\?\.giveBack\(\); setView\(b\.dataset\.view\);/);
});

test('nobody else resets it: only stageCamera.scene and the double tap', () => {
  const root = new URL('../src/', import.meta.url), files = readdirSync(root, { recursive: true }).filter(f => f.endsWith('.js'));
  const having = re => files.filter(f => re.test(readFileSync(new URL(f, root), 'utf8'))).sort();
  assert.deepEqual(having(/person\.reset\(\)/), ['devices/stage-camera/index.js', 'devices/touch/camera-gestures.js']);
  assert.deepEqual(having(/resetAdjust/), []);
  const app = readFileSync(new URL('app.js', root), 'utf8');
  assert.equal((app.match(/stageCamera\.scene\(/g) || []).length, 1, 'asked in one place, each frame');
  assert.match(app, /const sceneNow = \(\) => sceneName\(\{ town: playMode\?\.active\(\), level: levels\?\.scene\(\), course: COURSE\.id \}\);/); // the name: flow/stage-rules.js (tests/app-wiring.test.js)
  const levels = readFileSync(new URL('flow/play-levels.js', root), 'utf8');
  assert.match(levels, /scene: \(\) => `\$\{\{ 'to-mat': 'lesson', result: 'lesson' \}\[state\.phase\] \|\| state\.phase\}:\$\{state\.level \|\| ''\}`/, 'the show\'s glide to the mat, the lesson and its result: one scene (a touch in the glide is kept)');
});
