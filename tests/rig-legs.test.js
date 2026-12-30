// The rig's legs: knees that stay round, the tree's foot, the hips turned out in 三角式 and 戰士二式. Apart from tests/rig-lessons.test.js and
// tests/rig-3.test.js (the gravity check), each under the 5 s limit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { loadCharacter, position } from './helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';

// The one Luna who is in the app though her bent knees do not pass here (ChengYeh, 2026-12-31: 「Luna GLB 直接過，ChatGPT 要負責」; issue 2949): how much of
// the knee each hold keeps, as measured. The limits stay, she may get no worse than this, and the next GLB is measured like any other.
const KNEES = createHash('sha256').update(readFileSync('public/models/luna-v2.glb')).digest('hex').startsWith('16155caaf272') ? { 'y1-down-dog 18': .77, 'y1-child 28': .16, 'y1-squat 10': .66, 'y1-warrior-2 15': .88 } : {};

// Issue 1822 (the person: 下犬式 on hands and knees, the back of the knee caved in, the calf as if sunk into the thigh): 7 cm
// from a bent knee the calf and the thigh keep their backs (it had been 0.64–0.79 of the reach at rest: a V toward the bone).
test('issue 1822: a bent knee keeps the backs of the calf and the thigh, no V behind it', async () => {
  const { ALL_LESSONS } = await import('../src/courses/index.js');
  const { kneeBack, kneeBackRest } = await import('./helpers/knee-back.js');
  const model = await loadCharacter(); const pose = prepareStandingCoach(model);
  pose(0, 'y1-mountain', ALL_LESSONS['y1-mountain'].motion(0));
  const rest = { Left: kneeBackRest(model, 'Left'), Right: kneeBackRest(model, 'Right') };
  for (const [id, t] of [['y1-down-dog', 13], ['y1-down-dog', 18], ['y1-child', 28], ['y1-squat', 10]]) {
    pose(t, id, ALL_LESSONS[id].motion(t));
    for (const side of ['Left', 'Right']) { const k = kneeBack(model, side, rest[side]); assert.ok(k > (KNEES[`${id} ${t}`] ?? .8), `${id} ${t} s ${side}: the back of the knee keeps ${k.toFixed(2)}`); }
  }
});

// Issue 1494 (「膝蓋邊的弧度GLB有問題」): a bent knee stays round. The skin in front of the knee, out along the bend's
// corner, keeps the knee's depth at rest (it had sunk to 0.7 at a right angle and 0.5 in a squat: a flat corner).
test('issue 1494: a bent knee keeps its round front', async () => {
  const { ALL_LESSONS } = await import('../src/courses/index.js');
  const model = await loadCharacter(); const pose = prepareStandingCoach(model);
  const skin = () => { const out = [], v = new THREE.Vector3(); model.updateMatrixWorld(true); model.traverse((m) => { if (m.isSkinnedMesh) for (let i = 0; i < m.geometry.attributes.position.count; i++) out.push(m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).clone()); }); return out; };
  pose(0, 'y1-mountain', ALL_LESSONS['y1-mountain'].motion(0));
  const K0 = position(model, 'RightLeg'); let rest = 0;
  for (const p of skin()) if (Math.abs(p.y - K0.y) < .015 && Math.abs(p.x - K0.x) < .02) rest = Math.max(rest, p.z - K0.z);
  for (const [id, t] of [['y1-warrior-2', 15], ['y1-squat', 10], ['y1-warrior-1', 10]]) {
    pose(t, id, ALL_LESSONS[id].motion(t));
    const K = position(model, 'RightLeg'), u = position(model, 'RightUpLeg').sub(K).normalize(), d = position(model, 'RightFoot').sub(K).normalize();
    const out = u.clone().add(d).normalize().negate(); let far = 0;
    for (const p of skin()) { const r = p.sub(K); if (r.length() > .12) continue; const a = r.dot(out); if (r.addScaledVector(out, -a).length() < .02) far = Math.max(far, a); }
    assert.ok(far / rest > (KNEES[`${id} ${t}`] ?? .9), `${id}: the knee's front keeps ${(far / rest).toFixed(2)} of its depth`);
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
    assert.ok(inside < .017 /* the whole sole is pressed on it (issue 2060) */, `${side}: the sole is not in the standing leg (${(inside * 100).toFixed(1)} cm in)`);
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
// Luna's is held against real women's since #2949, not against her own at rest, which is 102 mm there, her hip joints being 3 cm too far out: theirs is 71 to 84 mm
// from the bone in 三角式 and 戰士二式 (real-outlines.js, 4 legs), and 5 mm are allowed for reading a photograph.
test('issue 1819, issue 1826: 三角式 and 戰士二式 — the front thigh\'s inner side by the groin does not sink in (Luna and 阿橘)', async () => {
  const { groinRest, groinDent } = await import('./helpers/groin-fold.js'), { ALL_LESSONS } = await import('../src/courses/index.js');
  for (const path of ['public/models/luna-v2.glb', 'public/coaches/orange.glb']) {
    const model = await loadCharacter(path), pose = prepareStandingCoach(model);
    pose(0, 'y1-mountain', ALL_LESSONS['y1-mountain'].motion(0)); const rest = groinRest(model);
    assert.ok(rest.Left.length > 20 && rest.Right.length > 20, `${path}: the inner thighs are found`);
    for (const l of [ALL_LESSONS['y1-triangle'], ALL_LESSONS['y1-warrior-2']]) for (const [a, b] of l.holds) {
      const t = (a + b) / 2, m = l.motion(t), front = (m.lunge?.front ?? (m.feet.right ? 'right' : 'left')) === 'right' ? 'Right' : 'Left'; pose(t, l.id, m);
      if (/luna/.test(path)) { const mm = groinDent(model, rest, 'mm')[front]; assert.ok(mm > 66, `${t}s: the front inner thigh is ${mm.toFixed(0)} mm from the bone by the groin`); continue; }
      const share = groinDent(model, rest)[front];
      assert.ok(share > .75, `${path} ${t}s: the front inner thigh keeps ${share.toFixed(2)} of its thickness by the groin`);
    }
  }
});
