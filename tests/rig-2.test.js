import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadCharacter, position, skinCenter } from './helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { CONTACT, restOf, skinLow } from '../src/coach/body/mass.js';
import { oldLuna } from './helpers/old-luna.js';
// The second half of tests/rig.test.js (#1606: one file took over the 5 s limit on a busy machine).

// The belly was skinned partly to the thighs: in the strength squat the lower waist lost a third of
// its front-to-back depth (17.8 → 11.8 cm; the person, 2026-12-12: 「看一下腹部為什麼這麼細」).
test('squat and folds: the waist keeps its depth',{skip:oldLuna}, async () => {
  const model = await loadCharacter(); const pose = prepareStandingCoach(model);
  let body; model.traverse((o) => { if (o.isSkinnedMesh) body = o; });
  const y = (name) => { let b; model.traverse((o) => { if (o.isBone && o.name.endsWith(name) && !b) b = o; }); return b.getWorldPosition(new THREE.Vector3()).y; };
  pose(0); model.updateMatrixWorld(true);
  const v = new THREE.Vector3(), hips = y('Hips'), chest = y('Spine1'), level = hips + (chest - hips) * .25, near = [null, null];
  for (let i = 0; i < body.geometry.attributes.position.count; i++) {
    body.getVertexPosition(i, v).applyMatrix4(body.matrixWorld); if (Math.abs(v.x) > .03 || v.y < hips || v.y > chest) continue;
    const side = v.z > 0 ? 0 : 1; if (near[side] === null || Math.abs(v.y - level) < near[side][1]) near[side] = [i, Math.abs(v.y - level)];
  }
  const depth = () => { model.updateMatrixWorld(true); const [a, b] = near.map(([i]) => body.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(body.matrixWorld)); return a.distanceTo(b); };
  const standing = depth();
  for (const [id, time] of [['y1-power-squat', 12], ['y1-deep-fold', 21.5], ['lunge', 15]]) {
    pose(time, id); const now = depth();
    assert.ok(now > standing * .85, `${id}: waist ${(now * 100).toFixed(1)} cm deep, standing ${(standing * 100).toFixed(1)} cm`);
  }
});

test('issue 217: an arm raised high shares the raise with the collarbone; the hand stays where it was', async () => {
  const { shareShoulder, poseQuat } = await import('../src/coach/show/show-rig.js');
  const THREE = await import('three');
  const X = [1, 0, 0], Z = [0, 0, 1];
  const salute = { LeftArm: [[X, 0], [Z, 55], [X, 0]], RightArm: [[X, 0], [Z, -55], [X, 0]] };
  const s = shareShoulder(salute);
  assert.deepEqual(s.LeftShoulder, [[Z, 20]]); assert.deepEqual(s.RightShoulder, [[Z, -20]]);
  assert.deepEqual(s.LeftArm[1], [Z, 35]); assert.deepEqual(s.RightArm[1], [Z, -35]);
  // Same arm direction: collarbone turn then arm turn = the old arm turn alone.
  const dir = q => new THREE.Vector3(1, 0, 0).applyQuaternion(q);
  const before = dir(poseQuat(salute.LeftArm)), after = dir(poseQuat(s.LeftShoulder).multiply(poseQuat(s.LeftArm)));
  assert.ok(before.distanceTo(after) < 1e-9);
  // Left alone: arms at or below the free raise, poses that turn the collarbone, raises followed by another turn.
  const low = { LeftArm: [[Z, 10]] }; assert.equal(shareShoulder(low), low);
  const own = { LeftShoulder: [[Z, 28]], LeftArm: [[X, -50], [Z, 60]] }; assert.equal(shareShoulder(own), own);
  const fwd = { LeftArm: [[Z, 60], [X, -30]] }; assert.equal(shareShoulder(fwd), fwd);
  assert.equal(shareShoulder({ LeftArm: [[Z, 175]] }).LeftShoulder[0][1], 30, 'at most 30°');
});

test('issue 942: loaded while the stage is turned about out in the town, she stands on it as always', async () => {
  const placed = async turn => { const model = await loadCharacter('public/coaches/orange.glb'), stage = new THREE.Group(), world = new THREE.Group(); world.add(stage); stage.add(model); stage.position.set(turn * 4, 0, -9 * turn); stage.rotation.y = turn * Math.PI; stage.updateMatrixWorld(true); prepareStandingCoach(model); assert.ok(stage.quaternion.angleTo(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn * Math.PI)) < 1e-6 && stage.position.x === turn * 4, 'the stage is where it was'); return model; };
  const a = await placed(0), b = await placed(1); assert.ok(a.position.distanceTo(b.position) < .01, b.position.toArray().join()); assert.ok(a.quaternion.angleTo(b.quaternion) < .01, 'back to front');
});

test('issue 942: the stage is turned with all three of its angles, so it always comes back to the front', async () => {
  const model = await loadCharacter('public/coaches/orange.glb'), stage = new THREE.Group(); stage.add(model); stage.rotation.set(0, Math.PI, 0); prepareStandingCoach(model); // out in the town, about the other way
  stage.rotation.set(0, 0, 0); assert.ok(new THREE.Vector3(0, 0, 1).applyQuaternion(stage.quaternion).z > .999);
  // Put back from a quaternion, half a turn reads (180°, 0, 180°): writing y alone then leaves her back to front in the lesson.
  const { readFileSync, readdirSync } = await import('node:fs'), src = new URL('../src/', import.meta.url);
  for (const f of readdirSync(src, { recursive: true })) if (f.endsWith('.js')) assert.doesNotMatch(readFileSync(new URL(f, src), 'utf8'), /[sS]tage\.rotation\.[xyz] ?=[^=]/, `${f}: stage.rotation.set(0, turn, 0)`);
});

// The person, 2026-12-20: 「雙手向上，手掌朝內，不是朝外」 (Yoga Journal, Upward Salute: arms overhead, palms facing each
// other). The palm's side is the hand's own: fingers × (little → index knuckle), by the side.
test('arms overhead: the palms, not the backs of the hands, face each other', async () => {
  const THREE = await import('three'), { ALL_LESSONS } = await import('../src/courses/index.js');
  const model = await loadCharacter(), pose = prepareStandingCoach(model), at = (n) => model.getObjectByName(n).getWorldPosition(new THREE.Vector3());
  for (const [id, t] of [['reach', 8], ['y1-tree', 11], ['y1-tree', 26]]) {
    pose(t, id, ALL_LESSONS[id]?.motion(t)); model.updateMatrixWorld(true);
    for (const [side, sign] of [['Left', 1], ['Right', -1]]) {
      const wrist = at(`${side}Hand`), fingers = at(`${side}HandMiddle1`).sub(wrist).normalize(), knuckles = at(`${side}HandIndex1`).sub(at(`${side}HandPinky1`));
      knuckles.addScaledVector(fingers, -knuckles.dot(fingers)).normalize();
      const inward = fingers.clone().cross(knuckles).multiplyScalar(sign).normalize().x * -sign;
      assert.ok(inward > .8, `${id} ${t}s: ${side} palm faces the other hand (${inward.toFixed(2)}; −1 is the back of the hand)`);
    }
  }
});

// Issue 1464 (「開始做側面拍的地板四個」): 貓牛式、嬰兒式、眼鏡蛇式、下犬式. All through each lesson her lowest part rests on
// the mat and nothing goes through it, she stays over the mat, and each pose has its shape.
test('floor lessons: hands, knees and feet on the mat, nothing through it, each pose shows', async () => {
  const { ALL_LESSONS } = await import('../src/courses/index.js');
  const model = await loadCharacter(); const pose = prepareStandingCoach(model);
  const floor = Math.min(position(model, 'LeftToeBase').y, position(model, 'RightToeBase').y) - .02, restHips = position(model, 'Hips');
  const bone = (n) => { let o; model.traverse((x) => { if (x.isBone && x.name.endsWith(n)) o = x; }); return o; };
  const parts = CONTACT;   // the one table (body/mass.js), the trunk and head on their skin (#1648)
  const floors = Object.values(ALL_LESSONS).filter((l) => l.side);
  assert.deepEqual(floors.map((l) => l.id).sort(), ['y1-cat-cow', 'y1-child', 'y1-cobra', 'y1-down-dog']);
  for (const lesson of floors) for (let t = 0; t <= lesson.duration; t += .5) {
    pose(t, lesson.id, lesson.motion(t));
    const lows = Object.entries(parts).map(([b, r]) => restOf(b, r, (n) => position(model, n).toArray(), (n) => skinLow(bone(n)), floor).h);   // the trunk and head on their skin (#1648)
    assert.ok(Math.min(...lows) > -.005, `${lesson.id} ${t}s: nothing goes through the mat`);
    assert.ok(Math.min(...lows) < .01, `${lesson.id} ${t}s: she rests on the mat`);
    const hips = position(model, 'Hips');
    assert.ok(Math.hypot(hips.x - restHips.x, hips.z - restHips.z) < .6, `${lesson.id} ${t}s: she stays over the mat`);
  }
  const at = (id, n = 0) => { const l = ALL_LESSONS[id], [s, e] = l.holds[n]; pose((s + e) / 2, id, l.motion((s + e) / 2)); return (b) => position(model, b); };
  const lift = (p, b) => p(b).y - floor;
  let p = at('y1-cat-cow');
  for (const b of ['LeftHand', 'LeftLeg', 'RightLeg']) assert.ok(lift(p, b) < .1, `cat-cow: ${b} on the mat`);
  assert.ok(lift(p, 'Spine') < lift(p, 'Hips') && lift(p, 'Neck') > lift(p, 'Spine1') + .1, 'cow: the belly drops, the chest lifts');
  p = at('y1-cat-cow', 1);
  assert.ok(lift(p, 'Spine1') > lift(p, 'Hips') + .05 && lift(p, 'Spine1') > lift(p, 'Neck') + .05, 'cat: the back rounds up');
  p = at('y1-child'); assert.ok(lift(p, 'Hips') < .3 && lift(p, 'Head') < .2, 'child: hips to the heels, forehead down');
  p = at('y1-cobra'); assert.ok(lift(p, 'Head') - lift(p, 'Hips') > .25 && lift(p, 'LeftLeg') < .12, 'cobra: chest up, legs on the mat');
  p = at('y1-down-dog'); assert.ok(lift(p, 'Hips') > lift(p, 'Head') + .3 && lift(p, 'LeftHand') < .08 && lift(p, 'LeftToeBase') < .08, 'down-dog: hips highest, hands and feet on the mat');
});

// 三角式 (the person, 2026-12-21: 「這人形很奇怪」 at the front hip): the side bend was all at the pelvis, 70°, which pressed
// the lower thigh 99° from the pelvis and the shorts bulged there. The pelvis takes half, the waist the rest.
test('triangle: the side bend is shared by the pelvis and the waist, the hips are not crushed', async () => {
  const { ALL_LESSONS } = await import('../src/courses/index.js');
  const model = await loadCharacter(); const pose = prepareStandingCoach(model), l = ALL_LESSONS['y1-triangle'];
  for (const [a, b] of l.holds) {
    const t = (a + b) / 2; pose(t, l.id, l.motion(t)); model.updateMatrixWorld(true);
    const lr = position(model, 'LeftUpLeg').sub(position(model, 'RightUpLeg')).normalize(), down = position(model, 'Hips').sub(position(model, 'Spine')).normalize();
    const tilt = Math.asin(Math.abs(lr.y)) * 180 / Math.PI;
    assert.ok(tilt > 25 && tilt < 45, `${t}s: the pelvis tilts ${tilt.toFixed(0)}°`);
    for (const s of ['Left', 'Right']) { const thigh = position(model, `${s}Leg`).sub(position(model, `${s}UpLeg`)).normalize().angleTo(down) * 180 / Math.PI; assert.ok(thigh < 75, `${t}s: ${s} thigh ${thigh.toFixed(0)}° from the pelvis`); }
    const hand = Math.min(position(model, 'LeftHand').y, position(model, 'RightHand').y), knee = Math.min(position(model, 'LeftLeg').y, position(model, 'RightLeg').y);
    assert.ok(hand < knee + .1, `${t}s: the lower hand reaches the shin`);
  }
});

// #1486 「三角腳有離地？」: the tilted pelvis lifted the upper foot 13 cm. Both feet stay on the floor all through.
test('triangle: both feet stay on the floor', async () => {
  const { ALL_LESSONS } = await import('../src/courses/index.js');
  const model = await loadCharacter(); const pose = prepareStandingCoach(model), l = ALL_LESSONS['y1-triangle'];
  const rest = ['LeftFoot', 'RightFoot'].map((n) => position(model, n).y);
  for (let t = 0; t <= l.duration; t += .5) {
    pose(t, l.id, l.motion(t));
    for (const [i, n] of ['LeftFoot', 'RightFoot'].entries()) assert.ok(Math.abs(position(model, n).y - rest[i]) < .01, `${t}s: ${n} ${((position(model, n).y - rest[i]) * 100).toFixed(1)} cm off the floor`);
  }
});

// #1484 「腳掌的方向錯了」: in 樹式 the lifted foot's sole is on the inner standing thigh, between its knee and hip,
// toes down (Yoga Journal, Tree Pose; the original page's skeleton). It floated 12 cm in front, toes up.
test('tree: the lifted foot is on the inner standing thigh, toes down', async () => {
  const { ALL_LESSONS } = await import('../src/courses/index.js');
  const model = await loadCharacter(); const pose = prepareStandingCoach(model), l = ALL_LESSONS['y1-tree'];
  for (const [a, b] of l.holds) {
    const t = (a + b) / 2, m = l.motion(t).tree, up = m.left > m.right ? 'Left' : 'Right', st = up === 'Left' ? 'Right' : 'Left'; pose(t, l.id, l.motion(t));
    const ankle = position(model, `${up}Foot`), toe = position(model, `${up}ToeBase`), hip = position(model, `${st}UpLeg`), knee = position(model, `${st}Leg`), kneeUp = position(model, `${up}Leg`);
    assert.ok(ankle.y > knee.y + .1 && ankle.y < hip.y - .05, `${t}s: the foot is above the knee, below the hip (${ankle.y.toFixed(2)})`);
    assert.ok(Math.hypot(ankle.x - hip.x, ankle.z - hip.z) < .14, `${t}s: the foot is at the standing thigh`);
    assert.ok(toe.y < ankle.y - .05, `${t}s: the toes point down`);
    assert.ok(Math.abs(kneeUp.x - hip.x) > .3, `${t}s: the knee opens out to the side`);
  }
});

// #1487, #1488 「手掌不對」: in the floor poses the palms lie flat on the floor, fingers ahead (they lay on their side, fingers out).
test('floor poses: palms down, fingers ahead', async () => {
  const { ALL_LESSONS } = await import('../src/courses/index.js');
  const model = await loadCharacter(); const pose = prepareStandingCoach(model);
  const bone = (n) => { let b; model.traverse((o) => { if (o.isBone && o.name.endsWith(n) && !b) b = o; }); return b; };
  for (const id of ['y1-down-dog', 'y1-cobra', 'y1-cat-cow', 'y1-child']) {
    const l = ALL_LESSONS[id], [a, b] = l.holds[0], t = (a + b) / 2; pose(t, id, l.motion(t)); model.updateMatrixWorld(true);
    for (const s of ['Left', 'Right']) {
      const index = position(model, `${s}HandIndex1`), pinky = position(model, `${s}HandPinky1`), wrist = position(model, `${s}Hand`), mid = position(model, `${s}HandMiddle1`);
      assert.ok(Math.abs(index.y - pinky.y) < .025, `${id} ${s}: the palm is flat (index and little knuckles ${((index.y - pinky.y) * 100).toFixed(1)} cm apart in height)`);
      const fingers = mid.clone().sub(wrist).normalize(), forward = new THREE.Vector3(0, 0, 1).applyQuaternion(model.parent ? model.parent.quaternion : new THREE.Quaternion());
      assert.ok(Math.abs(fingers.x) < .5, `${id} ${s}: the fingers point ahead, not out (${fingers.toArray().map((v) => v.toFixed(2))})`);
      const palm = bone(`${s}HandMiddle1`); assert.ok(palm, 'knuckle');
    }
  }
});

// Issue 1496 (「你每個姿勢都要 chrome 去查正確的姿勢，找到圖，比對，手腳的角度都要對」): each pose against its photo.
test('issue 1496: feet, knees and hands as in the reference photos', async () => {
  const { ALL_LESSONS } = await import('../src/courses/index.js');
  const model = await loadCharacter(); const pose = prepareStandingCoach(model);
  const floor = Math.min(position(model, 'LeftToeBase').y, position(model, 'RightToeBase').y) - .02;
  const at = (id, n = 0) => { const l = ALL_LESSONS[id], [s, e] = l.holds[n]; pose((s + e) / 2, id, l.motion((s + e) / 2)); return (b) => position(model, b); };
  const toes = (p, side) => { const v = p(`${side}ToeBase`).sub(p(`${side}Foot`)); return Math.atan2(v.x, v.z) * 180 / Math.PI; };  // 0 = forward, ±90 = to a side
  const straight = (p, side) => { const a = p(`${side}UpLeg`), k = p(`${side}Leg`), f = p(`${side}Foot`); return k.clone().sub(a).angleTo(f.clone().sub(k)) * 180 / Math.PI; };
  let p = at('y1-warrior-2');
  assert.ok(Math.abs(Math.abs(toes(p, 'Right')) - 90) < 15, `warrior 2: front toes to the side (${toes(p, 'Right').toFixed(0)}°)`);
  assert.ok(Math.abs(toes(p, 'Left')) < 30, 'warrior 2: back foot a little in');
  assert.ok(straight(p, 'Left') < 12, `warrior 2: back leg straight (${straight(p, 'Left').toFixed(0)}°)`);
  assert.ok(straight(p, 'Right') > 60 && Math.abs(p('RightLeg').x - p('RightFoot').x) < .08, 'warrior 2: front knee bent over the ankle');
  p = at('y1-warrior-1');
  assert.ok(Math.abs(Math.abs(toes(p, 'Left')) - 45) < 15, `warrior 1: back toes out about 45° (${toes(p, 'Left').toFixed(0)}°)`);
  assert.ok(straight(p, 'Right') > 60 && Math.abs(p('RightLeg').z - p('RightFoot').z) < .08, 'warrior 1: front knee bent over the ankle');
  for (const [n, front] of [[0, 'Right'], [1, 'Left']]) { p = at('y1-triangle', n); assert.ok(Math.abs(Math.abs(toes(p, front)) - 90) < 15, `triangle: front toes to the side (${toes(p, front).toFixed(0)}°)`); }
  p = at('y1-fold'); { const t = p('Neck').sub(p('Hips')); assert.ok(Math.abs(Math.atan2(t.z, t.y) * 180 / Math.PI - 90) < 15, 'half fold: the back level'); }
  p = at('y1-deep-fold'); { const tip = p('RightHandMiddle3').y - floor; assert.ok(tip > -.005 && tip < .06, `deep fold: fingertips at the floor, not through it (${tip.toFixed(2)})`); }
  p = at('y1-child');
  assert.ok(p('RightLeg').y - floor < .08 && p('RightFoot').y - floor < .09, 'child: knees and feet on the mat');
  assert.ok(Math.abs(p('Hips').z - p('RightFoot').z) < .12, 'child: hips back over the heels');
  p = at('y1-cobra'); assert.ok(Math.abs(p('RightHand').z - p('RightArm').z) < .06 && p('RightForeArm').z < p('RightArm').z, 'cobra: hands under the shoulders, elbows bent back');
  for (const id of ['y1-squat', 'y1-twist']) { p = at(id); const h = p('RightHand').y - p('RightArm').y, w = p('LeftHand').distanceTo(p('RightHand')); assert.ok(Math.abs(h) < .06 && w < .55, `${id}: arms straight ahead at shoulder height (${h.toFixed(2)}, ${w.toFixed(2)})`); }
});

// 地心引力檢查 (the person, 2026-12-21: 「SOP 要做地心引力檢查！」「有些都漂浮半空中！」, #1496): every lesson, every half
// second, moving or holding: something rests on the floor, nothing goes into it, and her weight is over what touches it.
test('issue 1496 gravity: every lesson, every half second, rests on the floor with her weight over it', async () => {
  const { gravity, EDGE } = await import('./helpers/gravity.js');
  const { ALL_LESSONS } = await import('../src/courses/index.js');
  const model = await loadCharacter(); const pose = prepareStandingCoach(model);
  const floor = Math.min(position(model, 'LeftToeBase').y, position(model, 'RightToeBase').y) - .02, bad = [];
  for (const l of Object.values(ALL_LESSONS)) for (let t = 0; t <= l.duration; t += .5) {
    pose(t, l.id, l.motion(t)); const g = gravity(model, floor);
    if (g.lowest > .03) bad.push(`${l.id} ${t}s floats ${g.lowest.toFixed(2)} m`);
    else if (g.lowest < -.01) bad.push(`${l.id} ${t}s goes ${(-g.lowest).toFixed(2)} m into the floor`);
    else if (g.off > EDGE) bad.push(`${l.id} ${t}s weight ${g.off.toFixed(2)} m outside ${g.touching.join(',')}`);
  }
  assert.deepEqual(bad, []);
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
    assert.ok(far / rest > .9, `${id}: the knee's front keeps ${(far / rest).toFixed(2)} of its depth`);
  }
});
