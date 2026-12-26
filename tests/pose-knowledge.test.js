// 每個姿勢照瑜伽教學說的做 (the person, 2026-12-24: 「slides 中所使用的知识都有很多问题。」「知识 pose」; issue 2060). What the guides say and a
// joint angle alone does not show: what the hands hold, how wide she stands, which way the feet, the palms and the face point. All three
// coaches, on their own skin. The sources, pose by pose: docs/POSE_REVIEW.md「結果」.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadCharacter } from './helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { coachMotionAt } from '../src/coach/lesson/course.js';
import { ALL_LESSONS } from '../src/courses/index.js';

const DEG = 180 / Math.PI, v3 = () => new THREE.Vector3(), mid = (id, n = 0) => { const [a, b] = ALL_LESSONS[id].holds[n]; return (a + b) / 2; };
const COACHES = [['Luna'], ['阿中', 'public/coaches/man.glb'], ['阿橘', 'public/coaches/orange.glb']];
const coaches = await Promise.all(COACHES.map(async ([who, file]) => {
  const model = await loadCharacter(file), pose = prepareStandingCoach(model), B = {}; model.traverse((o) => { if (o.isBone) B[o.name.replace(/^(.*:|mixamorig)/, '')] ??= o; });
  // Each part's skin: the vertices that follow its bones most.
  const parts = {}; model.traverse((mesh) => { if (!mesh.isSkinnedMesh) return; const names = mesh.skeleton.bones.map((b) => b.name.replace(/^(.*:|mixamorig)/, '').replace(/(Half|Slim)$/, '')), { skinIndex: si, skinWeight: sw } = mesh.geometry.attributes;
    for (let i = 0; i < si.count; i++) { let k = 0; for (let c = 1; c < 4; c++) if (sw.getComponent(i, c) > sw.getComponent(i, k)) k = c; const n = names[si.getComponent(i, k)], part = /^(Left|Right)Hand/.exec(n)?.[0] ?? n; (parts[part] ??= []).push([mesh, i]); } });
  const at = (n) => B[n].getWorldPosition(v3()), way = (a, b) => at(b).sub(at(a)).normalize(), skin = (names, every = 1) => names.flatMap((n) => (parts[n] || []).filter((_, i) => i % every === 0)).map(([mesh, i]) => mesh.getVertexPosition(i, v3()).applyMatrix4(mesh.matrixWorld));
  /** The hand's skin to the other part's, cm: the nearest point, and how far a quarter of the hand is at most. */
  const touch = (hand, names) => { const other = skin(names, 2), d = skin([hand], 9).map((p) => { let best = Infinity; for (const q of other) { const e = p.distanceToSquared(q); if (e < best) best = e; } return Math.sqrt(best) * 100; }).sort((a, b) => a - b); return [d[0], d[Math.floor(d.length / 4)]]; };
  const bend = (a, b, c) => way(a, b).angleTo(way(b, c)) * DEG, up = (d) => Math.asin(THREE.MathUtils.clamp(d.y, -1, 1)) * DEG, leg = () => at('LeftUpLeg').distanceTo(at('LeftLeg')) + at('LeftLeg').distanceTo(at('LeftFoot')), feet = () => at('LeftFoot').distanceTo(at('RightFoot')) / leg();
  model.updateMatrixWorld(true); const face0 = v3().set(0, 0, 1).applyQuaternion(B.Head.getWorldQuaternion(new THREE.Quaternion()).invert());
  const face = () => up(face0.clone().applyQuaternion(B.Head.getWorldQuaternion(new THREE.Quaternion()))), low = (names) => Math.min(...skin(names, 3).map((p) => p.y)), wide = (names) => Math.max(...skin(names, 3).map((p) => Math.abs(p.x)));
  return { who, at, way, touch, bend, up, feet, face, low, wide, show(id, n) { const t = mid(id, n); pose(t, id, coachMotionAt(id, t)); model.updateMatrixWorld(true); return coachMotionAt(id, t); } };
}));
const SIDES = ['Left', 'Right'], each = (fn) => { const wrong = []; for (const c of coaches) fn(c, (ok, what) => { if (!ok) wrong.push(`${c.who}: ${what}`); }); assert.deepEqual(wrong, []); };

test('issue 2060: folding forward the hands hold her: on the shins, or in a deep fold on the mat beside the feet, palms or fingertips, never in the air; the knees soft', () => {
  each((c, must) => {
    for (const id of ['y1-fold', 'wide-fold']) { c.show(id); for (const s of SIDES) { const [near, most] = c.touch(`${s}Hand`, [`${s}Leg`, `${s}UpLeg`]); must(near < 1.2 && most < 3.5, `${id}: the ${s} hand ${near.toFixed(1)} / ${most.toFixed(1)} cm off the leg`); } const knee = c.bend('LeftUpLeg', 'LeftLeg', 'LeftFoot'); must(knee > 4 && knee < 25, `${id}: knee ${knee.toFixed(0)}°`); }
    for (const id of ['y1-fold-flex', 'y1-deep-fold']) { c.show(id); const mat = c.low(['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase']);
      if (c.who !== '阿橘') for (const s of SIDES) { const off = (c.low([`${s}Hand`]) - mat) * 100; must(Math.abs(off) < 2.5, `${id}: the ${s} hand ${off.toFixed(1)} cm off the mat`); } // his arms end at the shins
      must(c.at('Head').z - c.at('LeftLeg').z > .02, `${id}: the head in front of the legs, not between them`); }
  });
});
test('issue 2060: how wide she stands: 星星式 and 寬腿前彎 about a leg\'s length or more, and in the narrow poses the feet under the hips', () => {
  each((c, must) => { for (const [id, least, most] of [['star', .9, 1.35], ['wide-fold', .95, 1.35], ['y1-mountain', 0, .42], ['y1-fold', 0, .42]]) { c.show(id); must(c.feet() > least && c.feet() < most, `${id}: feet ${c.feet().toFixed(2)} of a leg apart`); } });
});
test('issue 2060: 戰士一式、戰士二式、向前馬步: the front thigh near level with the knee over the ankle, the lunge\'s back knee under her', () => {
  each((c, must) => { for (const [id, most] of [['y1-warrior-1', 25], ['y1-warrior-2', 19], ['lunge', 24]]) for (const n of [0, 1]) {
    const F = c.show(id, n).lunge.front === 'left' ? 'Left' : 'Right', O = F === 'Left' ? 'Right' : 'Left', thigh = -c.up(c.way(`${F}UpLeg`, `${F}Leg`)), k = c.at(`${F}Leg`), a = c.at(`${F}Foot`), across = id === 'y1-warrior-2' ? k.z - a.z : k.x - a.x;
    must(thigh > 0 && thigh < most, `${id} ${n}: the thigh ${thigh.toFixed(0)}° above level`); must(Math.abs(across) < .035, `${id} ${n}: the knee ${(across * 100).toFixed(1)} cm to the side of the foot`);
    if (id === 'lunge') { const back = 90 + c.up(c.way(`${O}UpLeg`, `${O}Leg`)); const knee = c.bend(`${O}UpLeg`, `${O}Leg`, `${O}Foot`), ankle = c.bend(`${O}Leg`, `${O}Foot`, `${O}ToeBase`); must(back < 25 && knee > 52, `lunge ${n}: the back thigh ${back.toFixed(0)}° behind her, the knee bent ${knee.toFixed(0)}°`); must(ankle < 95, `lunge ${n}: the back ankle folded ${ankle.toFixed(0)}°`); }
  } });
});
test('issue 2060: 手後背接觸: both hands on her back, near the spine, one from above and one from below, reaching for each other', () => {
  each((c, must) => { for (const n of [0, 1]) { const m = c.show('reach-behind', n), top = m.behind.left > 0 ? 'Left' : 'Right', low = top === 'Left' ? 'Right' : 'Left', x = c.at('Spine2').x; for (const h of [top, low]) { const wrist = c.way(`${h}ForeArm`, `${h}Hand`).angleTo(c.way(`${h}Hand`, `${h}HandMiddle1`)) * DEG; must(wrist < 48, `reach behind ${n}: the ${h} wrist bent ${wrist.toFixed(0)}°`); }
    for (const s of [top, low]) { const off = Math.abs(c.at(`${s}HandMiddle1`).x - x) * 100, [near] = c.touch(`${s}Hand`, ['Spine', 'Spine1', 'Spine2', 'Hips', 'LeftShoulder', 'RightShoulder', 'Neck']); must(off < 6, `${n}: the ${s} hand ${off.toFixed(0)} cm from the spine`); must(near < (c.who === '阿橘' ? 5 : 2), `${n}: the ${s} hand ${near.toFixed(1)} cm off the back`); }
    must(c.who === '阿橘' || c.way(`${top}Hand`, `${top}HandMiddle1`).y < -.6 && c.way(`${low}Hand`, `${low}HandMiddle1`).y > .42, `${n}: fingers toward each other`);
    const gap = (c.at(`${top}HandMiddle1`).y - c.at(`${low}HandMiddle1`).y) * 100; must(gap > 0 && gap < 32, `${n}: the knuckles ${gap.toFixed(0)} cm apart`); } });
});
test('issue 2060: 三角式 from the hips: the pelvis tips with the trunk; 眼鏡蛇式: hips down, elbows bent; 下犬式: the hips highest', () => {
  each((c, must) => {
    c.show('y1-triangle'); const tip = Math.abs(c.up(c.way('RightUpLeg', 'LeftUpLeg'))); must(tip > (c.who === '阿橘' ? 28 : 36), `triangle: the pelvis tips ${tip.toFixed(0)}°`); if (c.who !== '阿橘') { const [near, most] = c.touch('LeftHand', ['LeftLeg', 'LeftUpLeg']); must(near < 1.2 && most < 3, `triangle: the lower hand ${near.toFixed(1)} to ${most.toFixed(1)} cm off the shin`); }
    c.show('y1-cobra'); const hips = c.up(c.way('Hips', 'Spine')), elbow = c.bend('LeftArm', 'LeftForeArm', 'LeftHand'); must(hips < 36, `cobra: the pelvis ${hips.toFixed(0)}° off the mat`); must(elbow > 18, `cobra: elbow ${elbow.toFixed(0)}°`);
    c.show('y1-down-dog'); const slope = -c.up(c.way('Hips', 'Neck')); must(slope > (c.who === '阿橘' ? 26 : 34), `down-dog: the trunk ${slope.toFixed(0)}° down from the hips`); const lean = 90 + c.up(c.way('LeftUpLeg', 'LeftFoot')); must(lean > 17 && lean < 36, `down-dog: the legs ${lean.toFixed(0)}° off upright`);
  });
});
test('issue 2060: 三角式: the lower arm nearly straight and upright over the hand, the wrist as the forearm goes, the palm below the knee, on both sides', () => {
  each((c, must) => { for (const n of [0, 1]) {
    const s = c.show('y1-triangle', n).tilt < 0 ? 'Left' : 'Right', wrist = c.bend(`${s}ForeArm`, `${s}Hand`, `${s}HandMiddle1`), elbow = c.bend(`${s}Arm`, `${s}ForeArm`, `${s}Hand`), arm = c.way(`${s}Arm`, `${s}Hand`), aside = Math.abs(Math.atan2(arm.x, -arm.y)) * DEG;
    must(wrist < 15, `${s}: the wrist ${wrist.toFixed(0)}°`); must(elbow < 10, `${s}: the elbow ${elbow.toFixed(0)}°`); must(aside < 10, `${s}: the arm ${aside.toFixed(0)}° aside`); must(c.at(`${s}HandMiddle1`).y < c.at(`${s}Leg`).y - .03, `${s}: the palm on the knee`);
    if (c.who !== '阿橘') { const [near, most] = c.touch(`${s}Hand`, [`${s}Leg`, `${s}UpLeg`]); must(near < 1.2 && most < 3, `${s}: the hand ${near.toFixed(1)} to ${most.toFixed(1)} cm off the shin`); }
  } });
});
test('issue 2060: 下犬式、嬰兒式: both hands on the mat, not past its edge', () => {
  each((c, must) => { for (const id of ['y1-down-dog', 'y1-child']) { c.show(id); for (const side of SIDES) { const x = c.wide([`${side}Hand`]); must(x < .375, `${id}: the ${side} hand ${(x * 100).toFixed(0)} cm out, the mat 36`); } } });
});
test('issue 2060: 前彎 and 手後背接觸: no wrist bends further than a hand goes, and the thumb lies beside the hand, not out in the air or in the back', () => {
  each((c, must) => { for (const [id, most] of [['y1-fold', 40], ['y1-fold-flex', 40], ['wide-fold', 40], ['reach-behind', 30]]) { c.show(id); for (const side of SIDES) {
    const wrist = c.bend(`${side}ForeArm`, `${side}Hand`, `${side}HandMiddle1`); must(wrist < most, `${id}: the ${side} wrist ${wrist.toFixed(0)}°`);
    if (c.who !== '阿橘' && /flex|behind/.test(id)) { const out = c.way(`${side}HandThumb1`, `${side}HandThumb2`).angleTo(c.way(`${side}Hand`, `${side}HandMiddle1`)) * DEG; must(out < 45, `${id}: the ${side} thumb ${out.toFixed(0)}° out`); } } } });
});
test('issue 2060: 深蹲: toes a little out, as the knees go, and the face ahead; 展臂開胸: the palms ahead', () => {
  each((c, must) => {
    c.show('y1-squat'); for (const s of SIDES) { const toe = c.way(`${s}Foot`, `${s}ToeBase`), out = Math.atan2(toe.x, toe.z) * DEG * (s === 'Left' ? 1 : -1); must(out > 8 && out < 30, `squat: ${s} toes ${out.toFixed(0)}° out`); } must(Math.abs(c.face()) < 12, `squat: the face ${c.face().toFixed(0)}° from level`);
    if (c.who === '阿橘') return; c.show('open'); for (const s of SIDES) { const across = c.way(`${s}HandPinky1`, `${s}HandIndex1`); must(across.y > .8, `open: the ${s} palm ahead, thumb up (${across.y.toFixed(2)})`); }
  });
});
