import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadCharacter, position, skinCenter } from './helpers/character.js';
import { prepareStandingCoach, FOLD_FLAT } from '../src/coach/lesson/rig.js';
// issue 1606: the rig's lessons, squat and lunge; the startup, facing and the three skins are in tests/rig.test.js (each under the 5 s limit).


test('open skin: hands spread sideways and slightly back without moving feet or head', async () => {
  const model = await loadCharacter(); const pose = prepareStandingCoach(model);
  const head = skinCenter(model, 'Head');
  const feet = ['LeftFoot', 'RightFoot'].map((part) => skinCenter(model, part));
  pose(10, 'open');
  const left = skinCenter(model, 'LeftHand'), right = skinCenter(model, 'RightHand');
  assert.ok(left.x > .5 && right.x < -.5, 'visible hands extend to either side');
  assert.ok(Math.abs(left.y - right.y) < .05, 'arms stay level');
  assert.ok(left.z < head.z && right.z < head.z, 'hands open slightly behind torso');
  assert.ok(skinCenter(model, 'Head').distanceTo(head) < 1e-5, 'chest opening does not tip the head backwards');
  for (const time of [0, 3, 6, 10, 14, 17, 20]) {
    pose(time, 'open');
    for (const [index, part] of ['LeftFoot', 'RightFoot'].entries()) assert.ok(skinCenter(model, part).distanceTo(feet[index]) < 1e-5);
  }
});

test('transitions: all three displayed skins return to the same neutral standing pose', async () => {
  const model = await loadCharacter(); const pose = prepareStandingCoach(model);
  const parts = ['Head', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot'];
  const neutral = parts.map((part) => skinCenter(model, part));
  for (const [movement, duration] of [['reach', 16], ['side', 32], ['open', 20]]) {
    pose(duration / 2, movement); pose(duration, movement);
    for (const [index, part] of parts.entries()) assert.ok(skinCenter(model, part).distanceTo(neutral[index]) < 1e-5, `${movement} ends neutral`);
    pose(0, movement);
    for (const [index, part] of parts.entries()) assert.ok(skinCenter(model, part).distanceTo(neutral[index]) < 1e-5, `${movement} begins neutral`);
  }
});

test('replay and scrubbing return to the same standing skin without drift', async () => {
  const model = await loadCharacter(); const pose = prepareStandingCoach(model);
  const before = ['Head', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot'].map((part) => skinCenter(model, part));
  for (let repeat = 0; repeat < 3; repeat++) {
    for (const time of [6, 16, 3, 10, 0]) pose(time);
  }
  for (const [index, part] of ['Head', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot'].entries()) {
    assert.ok(skinCenter(model, part).distanceTo(before[index]) < 1e-5, 'replay returns skin to the original standing pose');
  }
});

test('Yoga 1 standing lessons: feet stay on the mat, back stays straight, each pose shows', async () => {
  const { ALL_LESSONS } = await import('../src/courses/index.js');
  const model = await loadCharacter(); const pose = prepareStandingCoach(model);
  const restFeet = ['Left', 'Right'].map((side) => position(model, `${side}Foot`));
  const restHips = position(model, 'Hips'), restHead = position(model, 'Head');
  const mid = restFeet[0].clone().add(restFeet[1]).multiplyScalar(.5);
  for (const lesson of Object.values(ALL_LESSONS).filter((l) => l.id.startsWith('y1-') && !l.side)) { // floor lessons: the test below
    for (let t = 0; t <= lesson.duration; t += .5) { // her whole skin against the mat: tests/slow/mat.test.js
      pose(t, lesson.id, lesson.motion(t));
      const feet = ['Left', 'Right'].map((side) => position(model, `${side}Foot`));
      const low = Math.min(feet[0].y, feet[1].y), now = feet[0].clone().add(feet[1]).multiplyScalar(.5);
      assert.ok(Math.abs(low - Math.min(restFeet[0].y, restFeet[1].y)) < .01, `${lesson.id} ${t}s: a foot stays on the mat`);
      // 樹式 (issue 1464): she stands on one foot, which stays where it stood; the other is up at her thigh.
      const up = lesson.motion(t).tree, lifted = up && (up.left > .01 ? 0 : up.right > .01 ? 1 : -1);
      if (lifted >= 0) { const stand = feet[1 - lifted], rest = restFeet[1 - lifted]; assert.ok(Math.hypot(stand.x - rest.x, stand.z - rest.z) < .01 && Math.abs(stand.y - rest.y) < .01, `${lesson.id} ${t}s: the standing foot stays`); }
      else assert.ok(Math.hypot(now.x - mid.x, now.z - mid.z) < .03, `${lesson.id} ${t}s: the coach does not slide`);
      // 「人不能駝背」: the three spine bones stay in one line, the bend is at the hips, up to FOLD_FLAT. A deep fold
      // (深度前彎, the person: 「深度前彎 3D 讓上身垂下」; #1782 「上身垂向腿」) hangs past it: only that hang may round the back.
      const s = ['Spine', 'Spine1', 'Spine2', 'Neck'].map((b) => position(model, b));
      const a = s[1].clone().sub(s[0]).normalize(), b = s[3].clone().sub(s[1]).normalize();
      const hang = Math.max(0, (lesson.motion(t).fold || 0) - FOLD_FLAT) * .75;
      assert.ok(a.angleTo(b) < .35 + hang * 1.8, `${lesson.id} ${t}s: the back is not rounded`);
    }
  }
  const at = (id, t) => { pose(t, id, ALL_LESSONS[id].motion(t)); return { hips: position(model, 'Hips'), head: position(model, 'Head') }; };
  const [hold] = ALL_LESSONS['y1-squat'].holds, squat = at('y1-squat', (hold[0] + hold[1]) / 2);
  assert.ok(restHips.y - squat.hips.y > .15, 'squat: the hips go down');
  const [fh] = ALL_LESSONS['y1-fold-flex'].holds, fold = at('y1-fold-flex', (fh[0] + fh[1]) / 2);
  // A deep fold hangs (#1782 「上身垂向腿」): the head goes far down, in front of where it stood, by the legs.
  assert.ok(fold.head.z - restHead.z > 0 && restHead.y - fold.head.y > .8, 'fold: the head hangs down in front of the legs');
  const [wh] = ALL_LESSONS['y1-warrior-2'].holds; at('y1-warrior-2', (wh[0] + wh[1]) / 2);
  assert.ok(Math.abs(position(model, 'LeftFoot').x - position(model, 'RightFoot').x) > .7, 'warrior 2: the feet are wide apart');
  const [th] = ALL_LESSONS['y1-twist'].holds; at('y1-twist', (th[0] + th[1]) / 2);
  const shoulders = position(model, 'LeftArm').sub(position(model, 'RightArm'));
  assert.ok(Math.abs(shoulders.z) > .1, 'twist: the shoulders turn');
});

test('the older lessons are posed exactly as before the Yoga 1 fields', async () => {
  const model = await loadCharacter(); const pose = prepareStandingCoach(model);
  const snap = () => ['Head', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot', 'Hips'].map((b) => position(model, b).toArray()).flat();
  pose(8, 'side'); const before = snap();
  const { ALL_LESSONS } = await import('../src/courses/index.js');
  const { motionAt } = await import('../src/coach/lesson/course.js');
  pose(8, 'side', { ...motionAt('side', 8), fold: 0, twist: 0, knee: 0, lunge: null }); 
  assert.deepEqual(snap(), before);
});

// The person, 2026-12-12 「不同方向要確認站姿正確」 with a training sheet: 深蹲「膝蓋順腳尖方向、不內夾」.
// From the front each squatting knee is over its own ankle, not inside it.
test('squat: knees over the feet, not caving in', async () => {
  const model = await loadCharacter(); const pose = prepareStandingCoach(model);
  const at = (name) => { let b; model.traverse((o) => { if (o.isBone && o.name.endsWith(name) && !b) b = o; }); return b.getWorldPosition(new THREE.Vector3()); };
  for (const id of ['y1-squat', 'y1-squat-strength', 'y1-power-squat']) {
    pose(13, id); model.updateMatrixWorld(true);
    for (const side of ['Left', 'Right']) {
      const knee = at(`${side}Leg`), ankle = at(`${side}Foot`), out = side === 'Left' ? 1 : -1;
      assert.ok((knee.x - ankle.x) * out > -.04, `${id} ${side} knee is ${((ankle.x - knee.x) * out * 100).toFixed(1)} cm inside the ankle`);
    }
  }
});

// The training sheet's 向前馬步 (2026-12-12): the back knee bends toward the floor and the back heel
// lifts, with the ball of the back foot still on the floor, level with the front foot's.
test('forward lunge: back knee toward the floor, both feet on the floor', async () => {
  const model = await loadCharacter(); const pose = prepareStandingCoach(model);
  const at = (name) => { let b; model.traverse((o) => { if (o.isBone && o.name.endsWith(name) && !b) b = o; }); return b.getWorldPosition(new THREE.Vector3()); };
  pose(0, 'lunge'); model.updateMatrixWorld(true); const floor = at('LeftToeBase').y, hip = at('Hips').y;
  for (const [time, front, back] of [[15, 'Right', 'Left'], [45, 'Left', 'Right']]) {
    pose(time, 'lunge'); model.updateMatrixWorld(true);
    const frontToe = at(`${front}ToeBase`).y, backToe = at(`${back}ToeBase`).y;
    assert.ok(Math.abs(frontToe - floor) < .02, `${front} (front) foot ${((frontToe - floor) * 100).toFixed(1)} cm off the floor`);
    assert.ok(Math.abs(backToe - floor) < .03, `${back} (back) toes ${((backToe - floor) * 100).toFixed(1)} cm off the floor`);
    assert.ok(at(`${back}Foot`).y > floor + .04, 'back heel lifts');
    assert.ok(at(`${back}Leg`).y < at(`${front}Leg`).y, 'back knee lower than the front knee');
    assert.ok(at('Hips').y < hip - .2, 'hips go down');
  }
});

test('issue 1820: 樹式 — the raised foot rests on the inner standing thigh: not in it, not off it, above the knee', async () => {
  const { treeFoot } = await import('./helpers/tree-foot.js');
  const model = await loadCharacter(), pose = prepareStandingCoach(model), { ALL_LESSONS } = await import('../src/courses/index.js');
  const lesson = ALL_LESSONS['y1-tree'];
  for (const [a, b] of lesson.holds) {
    const t = (a + b) / 2, up = lesson.motion(t).tree, side = up.left > .5 ? 'left' : 'right';
    pose(t, lesson.id, lesson.motion(t));
    const { inside, lowest } = treeFoot(model, side);
    assert.ok(inside < .005, `${side}: the sole is not in the standing leg (${(inside * 100).toFixed(1)} cm in)`);
    assert.ok(inside > -.02, `${side}: the sole touches the thigh (${(-inside * 100).toFixed(1)} cm off)`);
    assert.ok(lowest > .08, `${side}: the toes are well above the knee (${(lowest * 100).toFixed(1)} cm), 避開膝蓋關節`);
  }
});

test('issue 1819: 三角式 — a straight leg turned out takes half the turn at the hip, half below the knee; 戰士二式 the knee over the toes', async () => {
  const { TURN_OUT_THIGH } = await import('../src/coach/lesson/rig.js');
  assert.ok(TURN_OUT_THIGH > .3 && TURN_OUT_THIGH < .7, 'a straight leg shares its turn');
  const model = await loadCharacter(), pose = prepareStandingCoach(model), { ALL_LESSONS } = await import('../src/courses/index.js');
  // The thigh's own turn about the vertical, from its knee's direction seen from above against where it was at rest.
  const kneeDir = (side) => { const h = position(model, `${side}UpLeg`), k = position(model, `${side}Leg`), f = position(model, `${side}Foot`), toe = position(model, `${side}ToeBase`); return { knee: Math.atan2(k.x - h.x, k.z - h.z), toe: Math.atan2(toe.x - f.x, toe.z - f.z) }; };
  const tri = ALL_LESSONS['y1-triangle'], [th] = tri.holds; pose((th[0] + th[1]) / 2, tri.id, tri.motion((th[0] + th[1]) / 2));
  // the toes still point out to the side (a straight-legged triangle: front foot 90° out)
  const front = tri.motion((th[0] + th[1]) / 2).feet.right ? 'Right' : 'Left', toe = position(model, `${front}ToeBase`).sub(position(model, `${front}Foot`));
  assert.ok(Math.abs(toe.x) > Math.abs(toe.z), `triangle: the front toes point out to the side (${toe.x.toFixed(2)}, ${toe.z.toFixed(2)})`);
  const w = ALL_LESSONS['y1-warrior-2'], [wh] = w.holds; pose((wh[0] + wh[1]) / 2, w.id, w.motion((wh[0] + wh[1]) / 2));
  const wf = w.motion((wh[0] + wh[1]) / 2).lunge.front === 'right' ? 'Right' : 'Left', d = kneeDir(wf);
  assert.ok(Math.abs(Math.sin(d.knee - d.toe)) < .35, 'warrior 2: the bent knee is over the toes');
});

// #1819 measured on her skin: in 三角式 the front thigh's inner side keeps its round by the groin (tests/helpers/groin-fold.js).
// All the turn at the hip sank it to 0.67 of its thickness at rest on Luna and 0.63 on 阿橘; shared with the shin, 0.86 and 0.80.
test('issue 1819, issue 1826: 三角式 and 戰士二式 — the front thigh\'s inner side by the groin does not sink in (Luna and 阿橘)', async () => {
  const { groinRest, groinDent } = await import('./helpers/groin-fold.js'), { ALL_LESSONS } = await import('../src/courses/index.js');
  for (const path of ['public/models/luna-v2.glb', 'public/coaches/orange.glb']) {
    const model = await loadCharacter(path), pose = prepareStandingCoach(model);
    pose(0, 'y1-mountain', ALL_LESSONS['y1-mountain'].motion(0)); const rest = groinRest(model);
    assert.ok(rest.Left.length > 20 && rest.Right.length > 20, `${path}: the inner thighs are found`);
    for (const l of [ALL_LESSONS['y1-triangle'], ALL_LESSONS['y1-warrior-2']]) for (const [a, b] of l.holds) {
      const t = (a + b) / 2, m = l.motion(t), front = (m.lunge?.front ?? (m.feet.right ? 'right' : 'left')) === 'right' ? 'Right' : 'Left'; pose(t, l.id, m);
      const share = groinDent(model, rest)[front];
      assert.ok(share > .75, `${path} ${t}s: the front inner thigh keeps ${share.toFixed(2)} of its thickness by the groin`);
    }
  }
});
