// 會受傷的提醒畫在她身上 (the person, 2026-12-23: 「膝蓋內扣和樹式踩膝蓋的提醒沒顯示, 有沒有辦法圖示？」): src/coach/body/warning-marks.js,
// which warning holds: src/coach/watch/pose-compare.js createWarningHold. When it comes and goes on the page: pose-panel-evaluation.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { loadCharacter } from './helpers/character.js';
import { lessonCamera, holdMid, ASPECT } from './helpers/lesson-camera.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { motionAt, coachMotionAt, coachTurn } from '../src/coach/lesson/course.js';
import { bodyNow } from '../src/coach/watch/pose-evaluation.js';
import { createPoseCompare, createWarningHold, WARNING_HOLD_MS } from '../src/coach/watch/pose-compare.js';
import { stageBones } from '../src/coach/body/effort.js';
import { createWarningMarks, drawingOf, turnFor, stepBack, ARROW, PUSH, TURN_S } from '../src/coach/body/warning-marks.js';

const see = await lessonCamera(), model = await loadCharacter(), stage = new THREE.Group(); stage.add(model);
const pose = prepareStandingCoach(model), at = stageBones(model, stage), gap = (p, a, b) => Math.abs(p[a][0] - p[b][0]);
/** Luna as she stands in hold n, and what is drawn on her when the person does this. */
function drawn(id, n, move) {
  const t = holdMid(id, n), { data, frame, coach } = see(id, { t, move }), hold = createWarningHold();
  const compared = createPoseCompare({ now: () => 0 }).update(data.landmarks[0], coach, id, 0, ASPECT, null, false, true, bodyNow(data, frame, { aspect: ASPECT }));
  hold.see(compared, true, 0); pose(t, id, coachMotionAt(id, t)); stage.updateMatrixWorld(true);
  return { t, warning: hold.now(1), marks: drawingOf(hold.now(1), at), person: (i) => .5 - data.landmarks[0][i].x };   // his joints across the mirror picture, + right
}
const nearKnee = (mark, limb) => { const k = at(`${limb}Leg`); assert.ok(Math.hypot(...mark.at.map((v, i) => v - k[i])) < .02, `${limb} knee`); };

test('issue 1748: a front knee falling in: ✕ on her front knee, the arrow out to the little toe\'s side of that foot, both sides, on the side of the screen the person sees theirs', () => {
  for (const id of ['y1-warrior-1', 'y1-warrior-2', 'lunge']) for (const n of [0, 1]) {
    const left = motionAt(id, holdMid(id, n)).lunge.front === 'left', knee = left ? 25 : 26, limb = left ? 'Right' : 'Left';   // she is his mirror image
    const r = drawn(id, n, (p) => { p[knee][0] -= Math.sign(p[knee][0]) * .35 * gap(p, 11, 12); }), [arrow, cross] = r.marks;
    assert.deepEqual(r.warning, { key: 'front-knee-in', sides: [limb] }, `${id} ${n}`); assert.deepEqual(r.marks.map((m) => m.kind), ['arrow', 'cross']);
    nearKnee(cross, limb); const out = limb === 'Left' ? 1 : -1, foot = at(`${limb}ToeBase`).map((v, i) => v - at(`${limb}Foot`)[i]);
    // Across the front foot, to its outer side, not along it past the ankle (issue 2060): ahead of her in 戰士一式 and the lunge, to the side in 戰士二式.
    assert.ok(Math.abs(foot[0] * arrow.way[0] + foot[2] * arrow.way[2]) < .01 && arrow.way[1] === 0, `${id} ${n}: ${arrow.way}`); assert.ok((foot[2] * arrow.way[0] - foot[0] * arrow.way[2]) * out > 0, `${id} ${n}: the little toe's side`);
    assert.ok(arrow.way.reduce((s, w, i) => s + w * (arrow.at[i] - cross.at[i]), 0) > ARROW / 2, 'it goes out from the knee');
    // She turns so the arrow is seen across the screen.
    const turn = turnFor(r.warning, at), wide = Math.abs(arrow.way[0] * Math.cos(turn) + arrow.way[2] * Math.sin(turn)); assert.ok(wide > .85, `${id} ${n}: seen ${wide.toFixed(2)} of its length`); assert.equal(turn === 0, id !== 'y1-warrior-2');
    if (id === 'y1-warrior-2') { assert.equal(Math.sign(r.person(left ? 27 : 28) - r.person(left ? 28 : 27)), Math.sign(at(`${limb}Foot`)[0]), 'that leg is on the same side of the screen'); }
  }
});
test('issue 1670: knees caving in: both her knees, each arrow out', () => {
  const r = drawn('y1-squat', 0, (p) => { const c = (p[27][0] + p[28][0]) / 2, half = gap(p, 27, 28) * .7 / 2; p[25][0] = c + half; p[26][0] = c - half; });
  assert.deepEqual(r.warning, { key: 'knees-in', sides: ['Left', 'Right'] }); const arrows = r.marks.filter((m) => m.kind === 'arrow');
  assert.deepEqual(arrows.map((a) => [a.limb, Math.round(a.way[0])]), [['Left', 1], ['Right', -1]]); assert.equal(r.marks.length, 4);
});
test('issue 1464: a sole on the standing knee: a foot and ✕ at her standing knee, one arrow up to the thigh, one down to the calf, both sides', () => {
  for (const n of [0, 1]) {
    const lifted = motionAt('y1-tree', holdMid('y1-tree', n)).tree.left > .5 ? 27 : 28, knee = lifted === 27 ? 26 : 25, limb = lifted === 27 ? 'Left' : 'Right';
    const r = drawn('y1-tree', n, (p) => { const d = p[lifted][1] - p[knee][1] - .065; for (const i of [lifted, lifted + 2, lifted + 4]) p[i][1] -= d; });
    assert.deepEqual(r.warning, { key: 'tree-foot-knee', sides: [limb] }); assert.ok(at(`${limb}Foot`)[1] < at(`${limb === 'Left' ? 'Right' : 'Left'}Foot`)[1] - .3, 'she stands on that leg');
    const [sole, up, down, cross] = r.marks; assert.deepEqual(r.marks.map((m) => m.kind), ['sole', 'arrow', 'arrow', 'cross']); nearKnee(cross, limb);
    assert.ok(up.way[1] > .95 && down.way[1] < -.95); assert.ok(up.at[1] > cross.at[1] && up.at[1] + up.long < at(`${limb}UpLeg`)[1], 'on the thigh'); assert.ok(down.at[1] < cross.at[1] && down.at[1] - down.long > at(`${limb}Foot`)[1] - .02, 'on the calf');
    assert.ok((sole.at[0] - cross.at[0]) * at(`${limb}UpLeg`)[0] < 0, 'the foot on the side of the lifted leg');
  }
  assert.deepEqual(drawingOf(null, at), []);
});
test('issue 1748: a floor lesson is no mirror: her left for the person\'s left', () => {
  const told = (mirrored) => { const h = createWarningHold(); h.see({ mirrored, worst: { warning: true, j: { key: 'front-knee-in', b: 25 } } }, true, 0); return h.now(1).sides; };
  assert.deepEqual(told(true), ['Right']); assert.deepEqual(told(false), ['Left']);
  const { data, coach } = see('y1-down-dog'), c = createPoseCompare({ now: () => 0 }); assert.equal(c.update(data.landmarks[0], coach, 'a', 0, ASPECT, null, true).mirrored, false); assert.equal(c.update(data.landmarks[0], coach, 'b', 0, ASPECT).mirrored, true);
});
test('issue 1748: a warning comes when the words have it, a missed reading is no flicker, and it goes when put right', () => {
  const h = createWarningHold(), bad = { mirrored: true, worst: { warning: true, j: { key: 'knees-in', b: 25, both: true } } }, good = { mirrored: true, worst: { j: { key: 'lel', b: 13 } } };
  h.see(bad, false, 0); assert.equal(h.now(0), null, 'one reading is not enough'); h.see(bad, true, 600); assert.equal(h.now(600).key, 'knees-in');
  h.see(good, false, 900); h.see(null, false, 1200); assert.ok(h.now(1200)); h.see(bad, false, 1500); assert.ok(h.now(1500 + WARNING_HOLD_MS - 1), 'still so: it stays');
  h.see(good, true, 1800); assert.equal(h.now(1500 + WARNING_HOLD_MS), null); h.see(bad, false, 2800); assert.equal(h.now(2800), null, 'again only when it is told again'); h.see(bad, true, 3000); h.reset(); assert.equal(h.now(3000), null);
});
test('issue 1748: drawn over her body, eased in and out, she turns to the front for it, at once gone outside a lesson; still with reduced motion', () => {
  const before = []; model.traverse((o) => before.push(o.uuid)); let still = false;
  const marks = createWarningMarks({ stage, model, still: () => still }), push = marks.marks.material.uniforms.push, w = { key: 'knees-in', sides: ['Left', 'Right'] }, side = coachTurn(motionAt('y1-squat', holdMid('y1-squat')));
  const after = []; model.traverse((o) => after.push(o.uuid)); assert.deepEqual(after, before, 'nothing is added to her model');
  marks.update(null, 0); assert.equal(marks.marks.visible, false); assert.equal(marks.facing(side), side); assert.deepEqual(marks.points(), []);
  marks.update(w, .1); assert.ok(marks.marks.visible && marks.marks.count === 4 && marks.marks.geometry.attributes.what.getY(0) < 1); assert.equal(marks.marks.material.depthTest, false, 'her body does not hide it');
  const pushes = []; for (let t = .2; t < 3; t += .1) { marks.update(w, t); pushes.push(push.value); } assert.ok(Math.max(...pushes) > PUSH * .9 && Math.min(...pushes) < PUSH * .1); assert.ok(Math.abs(marks.facing(side)) < 1e-9);
  still = true; marks.update(w, 3.7); assert.equal(push.value, 0); assert.ok(marks.points().length === 8 && marks.points().every((p) => [p.x, p.y, p.z].every(Number.isFinite)));
  marks.update(null, 3.75); assert.ok(marks.marks.visible, 'going'); marks.update(null, 4); assert.equal(marks.marks.visible, false); assert.deepEqual(marks.shown, []); marks.update(null, 4 + TURN_S); assert.equal(marks.facing(side), side);
  marks.update(w, 5); marks.update(w, 5.01, false); assert.equal(marks.marks.visible, false, 'a show, the town: at once'); assert.equal(marks.facing(side), side); marks.dispose(); assert.equal(marks.marks.parent, null); marks.update(w, 6);
});
test('issue 1748: the glow on the leg warned about steps back; the rest and the loads stay', () => {
  const result = { contacts: [1], muscles: [{ joint: '左膝', muscle: '股四頭肌' }, { joint: '右膝', muscle: '股四頭肌' }, { joint: '左肩', muscle: '三角肌中束' }, { joint: '左踝', muscle: '小腿後側' }, { joint: '腰', muscle: '豎脊肌' }] };
  assert.deepEqual(stepBack(result, { key: 'front-knee-in', sides: ['Left'] }).muscles.map((m) => m.joint), ['右膝', '左肩', '腰']); assert.deepEqual(stepBack(result, { key: 'front-knee-in', sides: ['Left'] }).contacts, [1]);
  assert.equal(stepBack(result, null), result); assert.equal(stepBack(null, { sides: ['Left'] }), null);
});
test('issue 1748: the app draws it in a lesson only, not in a show or the town, whatever the switch 「受力點和肌肉」 says', () => {
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(app, /const inLesson=state\.ready&&\(stageCamera\.source==='lesson'\|\|\(levels\?\.state\.phase==='lesson'&&!levels\.drivesCoach\(\)\)[^&]*\)&&state\.time>0&&state\.time<COURSE_DURATION,warning=inLesson\?posePanel\?\.warning:null;/);
  assert.match(app, /warningMarks\?\.update\(warning,now\/1000,inLesson\)/); assert.match(app, /warningMarks\?\.dispose\(\); warningMarks = null;[^\n]*disposeAvatar\(old\)/, 'gone before her file is freed');
});
test('issue 2060: the warning still there while she comes out of 戰士二式: she turns with it, not 65 degrees in one frame', () => {
  const marks = createWarningMarks({ stage, model, still: () => true }), l = 'y1-warrior-2', out = 32; let was = null;
  for (const side of ['Left', 'Right']) { was = null; for (let t = 28; t < 40; t += 1 / 60) {
    const motion = coachMotionAt(l, t), turn = marks.facing(coachTurn(motion)); stage.rotation.set(0, turn, 0); pose(t, l, motion); stage.updateMatrixWorld(true); marks.update(t < 28.2 || t > out + 3 ? null : { key: 'front-knee-in', sides: [side] }, t);
    if (was !== null) assert.ok(Math.abs(turn - was) * 180 / Math.PI < 6, `${side} ${t.toFixed(2)} s: ${(Math.abs(turn - was) * 180 / Math.PI).toFixed(0)}°`); was = turn; } marks.update(null, 41, false); }
  marks.dispose(); stage.rotation.set(0, 0, 0);
});
