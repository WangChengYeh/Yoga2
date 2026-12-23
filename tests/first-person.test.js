// The person, 2026-12-19: 「把第一人稱視角api建立, 就是從教練眼睛看出去」 — interface 1.7, camera.eyes: from the coach's eyes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { story, at } from '../src/show-kit/story.js';
import { createShowRig, captureRest } from '../src/coach/show/show-rig.js';
import { loadCharacter } from './helpers/character.js';
import { personMayMove } from '../src/flow/stage-rules.js';

async function frames(parts, keys) {
  const model = await loadCharacter(), stage = new THREE.Group(); stage.add(model);
  const rig = createShowRig({ model, stage, rest: captureRest(model) }); rig.begin();
  const show = story({ id: 'eyes-example', venue: 'eyes-example', name: '眼睛', keys, parts });
  return (await show.build({ THREE, rig })).frame;
}

test('a story camera with eyes and no look: straight ahead the way she faces; pos stays for an older app', async () => {
  const frame = await frames([{ from: 0, caption: '前面', camera: { at: [0, 1.5, 4], eyes: true } }, { from: 4, caption: '後面', camera: { at: [0, 1.5, 4], eyes: true } }],
    [at(0, 'stand', { face: 0 }), at(3, 'stand', { face: 0 }), at(4, 'stand', { face: 180 }), at(8, 'stand', { face: 180 })]);
  const front = frame(1, .5).camera, back = frame(6, .5).camera;
  assert.equal(front.eyes, true); assert.equal(front.pos.length, 3, 'pos for an app before 1.7');
  assert.ok(front.look[2] > 5, `facing the camera side, +z: ${front.look}`); assert.ok(back.look[2] < -5, `turned round: ${back.look}`);
  assert.ok(Math.abs(front.look[1] - 1.5) < .6, 'about her eye height');
});

test('a story camera with eyes and a look: that point; without eyes nothing changes', async () => {
  const frame = await frames([{ from: 0, caption: '那邊', camera: { at: [0, 1.5, 4], look: [3, 1, -2], eyes: true } }, { from: 4, caption: '她', camera: { at: [0, 1.5, 4], look: [0, 1, 0] } }],
    [at(0, 'stand'), at(8, 'stand')]);
  assert.deepEqual(frame(1, .5).camera.look, [3, 1, -2]); const plain = frame(6, .5).camera; assert.equal(plain.eyes, undefined); assert.deepEqual(plain.look, [0, 1, 0]);
});

test('issue 1298 (「左右滑動就是轉身，上下滑動就是頭」): the player puts the camera before her face, looking at the show\'s look turned by the person\'s swipe (stageCamera.fromEyes), their pinch the lens', () => {
  const player = readFileSync(new URL('../src/coach/show/player.js', import.meta.url), 'utf8');
  assert.match(player, /if \(c\.eyes\) \{ P\.fromArray\(eyes\)\.addScaledVector\(L\.subVectors\(look, P\)\.normalize\(\), FACE\); const own = stageCamera\.fromEyes\(\{ pos: P\.toArray\(\), target: look\.toArray\(\) \}\); look\.fromArray\(own\.target\); stageCamera\.copyPosition\(P\); stageCamera\.copyTarget\(look\);[^\n]*own\.lens[^\n]*stageCamera\.lookAt\(look\); \}\n\s+else \{/);
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8'); assert.match(app, /stageCamera\.personCanMove = personMayMove\(\{ ready: state\.ready, gliding: kittenLook\?\.gliding, fingersForGame: levels\?\.fingersForGame\(\) \}\);/, 'paused too; only a live game keeps the finger');
  assert.equal(personMayMove({ ready: true, fingersForGame: false }), true, 'a pause does not take the camera from the person');
  assert.match(player, /FACE = \.16/);
  const api = JSON.parse(readFileSync(new URL('../templates/building/api.json', import.meta.url), 'utf8')); assert.deepEqual(api.versions['1.7'], { camera: ['eyes'] });
});

test('a story part from her eyes is not asked to show her face (the 水上樂園, issue 1222)', async () => {
  const { checkStory } = await import('./helpers/story-check.js');
  const show = eyes => story({ id: 'eyes-check', venue: 'eyes-check', name: '眼睛',
    keys: [at(0, 'stand', { x: 0, z: 0, face: 0 }), at(30, 'stand')],
    parts: [{ from: 0, caption: '前面', camera: { at: [0, 1.5, 4], look: 'her' } }, { from: 10, caption: '她看出去', camera: { at: [0, 1.5, 4], look: [0, 1, 14], ...(eyes ? { eyes: true } : {}) } }] });
  assert.match((await checkStory(show(false))).join('\n'), /out of an upright phone's picture/);
  assert.doesNotMatch((await checkStory(show(true))).join('\n'), /out of an upright phone's picture/);
});

test('看東西一律第一人稱 (the person, 2026-12-19): a look over her shoulder at a thing must be eyes; from her eyes she is not drawn', async () => {
  const { checkStory } = await import('./helpers/story-check.js');
  const show = eyes => story({ id: 'look-check', venue: 'look-check', name: '看',
    keys: [at(0, 'stand', { x: 0, z: 0, face: 180 }), at(30, 'stand')],
    parts: [{ from: 0, caption: '前面', camera: { at: [0, 1.5, -4], look: 'her' } }, { from: 10, caption: '看那邊', camera: { at: [0, 1.7, 2.5], look: [0, 1, -14], ...(eyes ? { eyes: true } : {}) } }] });
  assert.match((await checkStory(show(false))).join('\n'), /looks with her from behind/);
  assert.doesNotMatch((await checkStory(show(true))).join('\n'), /looks with her from behind/);
  const player = readFileSync(new URL('../src/coach/show/player.js', import.meta.url), 'utf8'), app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(player, /fromEyes = Boolean\(c\.eyes\)/); assert.match(app, /const ownEyes = Boolean\(kittenLook\?\.inside \|\| levels\?\.fromEyes\)/);
});

// The sound check's frozen-show check (her head, feet and hips at the same place on the screen for 2 s) cannot see her move while the
// camera is her own eyes: 瞭望鐵塔's lift was "frozen" at 10.5 s on every Android run (0.20.1, 0.20.3). It looks only when the camera is not.
test('issue 1895: the sound check does not call a show frozen while the picture is from her own eyes', () => {
  const check = readFileSync(new URL('../scripts/sound-check.mjs', import.meta.url), 'utf8'), levels = readFileSync(new URL('../src/flow/play-levels.js', import.meta.url), 'utf8');
  assert.match(check, /const look=setInterval\(\(\)=>\{const p=L\.showProbe\?\.\(\), s=begun\(\); if\(!p\|\|L\.showWaitsForTap\|\|s==null\)return; if\(L\.fromEyes\)\{same=0;pose=null;return;\}/);
  assert.match(levels, /get fromEyes\(\) \{ return player\.fromEyes; \}/);
});

test('issue 1903: the sound check times the picture from the show\'s own start (its runtime event), not from the tap, and a show that never starts fails', () => {
  const check = readFileSync(new URL('../scripts/sound-check.mjs', import.meta.url), 'utf8'), player = readFileSync(new URL('../src/coach/show/player.js', import.meta.url), 'utf8');
  assert.match(player, /onRuntime\('show', \{ phase: 'start', code: theShow\.id \}\)/);
  assert.match(check, /e\.type==='show'&&e\.phase==='start'&&Date\.parse\(e\.at\)>=window\.__goAt-1000/);
  assert.match(check, /if\(s!=null&&now>s\)\{const dt=now-Math\.max\(last,s\);/, 'only the part of a frame gap after the start counts');
  assert.match(check, /const pictureOk = picture\.started && /);
});
