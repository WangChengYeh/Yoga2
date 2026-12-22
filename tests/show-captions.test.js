// Report 700 (the person, 2026-12-16: 「文字跟動作不一致，是Luna」): a show's move caption says who does it, and is
// kept apart from the score line before it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { createShowRig, captureRest } from '../src/coach/show/show-rig.js';
import { CALLS, KA, KB, HERO, FOE } from '../src/shows/wrestle/timeline.js';
import { CALLS as FIGHT_CALLS, HERO as FIGHT_HERO, FOE as FIGHT_FOE, SECONDS as FIGHT_SECONDS } from '../src/shows/fighter/timeline.js';

const MOVE = { '金臂勾': 'lariat', '飛身雙腳踢': 'dropkick', '抱摔': 'slam', '後翻摔': 'arch', '飛身壓制': 'splash' };
const does = (keys, pose, t) => keys.some(([at, p]) => p === pose && at >= t - 1 && at <= t + 1.5);

test('report 700: 擂台: each named move is put on the one who does it in the timeline', () => {
  for (const [t, name, by] of CALLS) {
    if (!MOVE[name]) { assert.equal(by, '', `${name}: both`); continue; }
    const [mine, theirs] = by === 'A' ? [KA, KB] : [KB, KA];
    assert.ok(does(mine, MOVE[name], t), `${name} at ${t}: ${by === 'A' ? HERO : FOE} does ${MOVE[name]}`);
    assert.ok(!does(theirs, MOVE[name], t), `${name}: not the other one`);
  }
  assert.equal(CALLS.find(c => c[1] === '飛身壓制')[2], 'A', 'the flying press is Luna\'s');
});
// A small skeleton to build the real shows on (issue 1751: the captions were checked as source text).
function skeleton() {
  const root = new THREE.Group(), stage = new THREE.Group(), world = new THREE.Group(); stage.add(root); world.add(stage);
  const bone = (name, parent, [x, y, z]) => { const b = new THREE.Bone(); b.name = name; b.position.set(x, y, z); (parent || root).add(b); return b; };
  const hips = bone('Hips', null, [0, 1, 0]), spine = bone('Spine', hips, [0, .1, 0]), s1 = bone('Spine1', spine, [0, .1, 0]), s2 = bone('Spine2', s1, [0, .1, 0]);
  bone('Head', bone('Neck', s2, [0, .2, 0]), [0, .1, 0]);
  for (const [side, sx] of [['Left', 1], ['Right', -1]]) {
    const arm = bone(`${side}Arm`, bone(`${side}Shoulder`, s2, [sx * .05, .15, 0]), [sx * .1, 0, 0]);
    bone(`${side}Hand`, bone(`${side}ForeArm`, arm, [sx * .1, -.2, 0]), [sx * .1, -.2, 0]);
    const foot = bone(`${side}Foot`, bone(`${side}Leg`, bone(`${side}UpLeg`, hips, [sx * .1, 0, 0]), [0, -.45, 0]), [0, -.45, 0]); bone(`${side}ToeBase`, foot, [0, -.05, .12]);
  }
  const rig = createShowRig({ model: root, stage, rest: captureRest(root) }); rig.begin(); return rig;
}
const built = async id => (await import(`../src/shows/${id}.js`)).default.build({ THREE, rig: skeleton(), venue: {} });

test('issue 1751 (report 700): 擂台: each named move\'s caption names the one who does it', async () => {
  const player = await built('wrestle');
  for (const [at, name, by] of CALLS) assert.equal(player.frame(at + .7, 16 / 9).caption, by ? `${by === 'A' ? HERO : FOE}：${name}` : name, `${name} at ${at}`);
});

test('issue 1751 (report 700): 格鬥: each named move\'s caption names the one who does it', async () => {
  // Its floor and signs are drawn on canvases: a stand-in that draws nothing (the captions are what is read here).
  const ink = new Proxy(() => ink, { get: (f, k) => (k === Symbol.toPrimitive ? () => 0 : ink), apply: () => ink, set: () => true });
  const was = globalThis.document; globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ink }) };
  let player; try { player = await built('fighter'); } finally { globalThis.document = was; }
  // Played through, the move captions come in the timeline's order, each with its own doer (掃堂腿 is done by both, in turn).
  const names = new Set(FIGHT_CALLS.map(([, name]) => name)), shown = [];
  for (let t = 0; t < FIGHT_SECONDS; t += .02) {
    const caption = player.frame(t, 16 / 9).caption || '';
    if (names.has(caption.split('：')[1]) && shown.at(-1) !== caption) shown.push(caption);
  }
  assert.deepEqual(shown, FIGHT_CALLS.map(([, name, , by]) => `${by === 'B' ? FIGHT_FOE : FIGHT_HERO}：${name}`));
});

test('issue 1751 (report 700): the bar keeps the score and the move apart', () => {
  assert.match(readFileSync('src/coach/show/player.js', 'utf8'), /\[banner, caption\]\.filter\(Boolean\)\.join\('　｜　'\)/);
});
