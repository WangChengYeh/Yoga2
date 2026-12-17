import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { createShowPlayer } from '../src/coach/show/player.js';
import { createStageCamera } from '../src/devices/stage-camera/index.js';
import { createPracticeMat } from '../src/devices/display/stage.js';
import { captureRest } from '../src/coach/show/show-rig.js';

function skeleton() {
  const root = new THREE.Group(), stage = new THREE.Group(); stage.add(root);
  const bone = (name, parent, [x, y, z]) => { const b = new THREE.Bone(); b.name = name; b.position.set(x, y, z); (parent || root).add(b); return b; };
  const hips = bone('Hips', null, [0, 1, 0]), spine = bone('Spine', hips, [0, .1, 0]), s1 = bone('Spine1', spine, [0, .1, 0]), s2 = bone('Spine2', s1, [0, .1, 0]);
  const neck = bone('Neck', s2, [0, .2, 0]); bone('Head', neck, [0, .1, 0]);
  const down = a => [Math.cos(a), -Math.sin(a), 0], a = THREE.MathUtils.degToRad(70);
  for (const [side, sx] of [['Left', 1], ['Right', -1]]) {
    const sh = bone(`${side}Shoulder`, s2, [sx * .05, .15, 0]), arm = bone(`${side}Arm`, sh, [sx * .1, 0, 0]);
    const fa = bone(`${side}ForeArm`, arm, down(a).map((v, i) => (i === 0 ? sx * v : v) * .25)); bone(`${side}Hand`, fa, down(a).map((v, i) => (i === 0 ? sx * v : v) * .25));
    const up = bone(`${side}UpLeg`, hips, [sx * .1, 0, 0]), leg = bone(`${side}Leg`, up, [0, -.45, 0]), foot = bone(`${side}Foot`, leg, [0, -.45, 0]); bone(`${side}ToeBase`, foot, [0, -.05, .12]);
  }
  return { root, stage };
}

function setUp() {
  globalThis.document ||= { documentElement: { dataset: {} }, getElementById: () => null };
  const scene = new THREE.Scene(), mat = createPracticeMat(), { root, stage } = skeleton(), coach = { model: root, stage, rest: captureRest(root) }; scene.add(mat, stage);
  const camera = new THREE.PerspectiveCamera(12, .5, .1, 40), stageCamera = createStageCamera({ camera });
  // Like the shows in src/shows: it hides the mat while it builds, and puts back what it found when it goes.
  let ready; const theShow = { id: 'x', seconds: 9, build: () => { const was = mat.visible; mat.visible = false; return new Promise(done => { ready = () => done({ frame: () => ({}), dispose() { mat.visible = was; } }); }); } };
  const player = createShowPlayer({ document: globalThis.document, scene, camera, stageCamera, getCoach: () => coach, show: () => theShow, venue: () => null, onRuntime() {}, changed() {}, sayInTurn() {} });
  return { mat, player, ready: () => ready() };
}

test('the mat: skipped while the show still loads, the lesson has it, and keeps it when the show comes in late', async () => {
  const { mat, player, ready } = setUp(); let mine = true;
  const started = player.start(() => mine); assert.equal(mat.visible, false, 'put away for the show');
  mine = false; player.stop(); player.settleAt({ end: null }); assert.equal(mat.visible, true, 'it lies there in the lesson');
  ready(); await started; assert.equal(mat.visible, true, 'the late show took it away for good');
});

test('the mat: gone during a show, back after it', async () => {
  const { mat, player, ready } = setUp(), started = player.start(() => true); ready(); await started;
  assert.equal(mat.visible, false); player.stop(); assert.equal(mat.visible, true);
});

test('the picture goes down to the edge of the screen in the lesson; the framing keeps her above the bars', () => {
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.match(css, /body\.practice-fullscreen \.studio:not\(:has\(\.camera-debug-visible:not\(\[hidden\]\)\)\) #viewport\{bottom:0\}/);
  assert.match(css, /\.stage-course-panel\{bottom:calc\(100% \+ 18px \+ var\(--bar-line,0px\)\)\}/);
});
