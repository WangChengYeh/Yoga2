// 受力點和用力的肌肉畫在她身上 (the person, 2026-12-23: 「要」「有施力肌肉？」「文字遠遠看不到！」): src/coach/body/marks.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { loadCharacter } from './helpers/character.js';
import { bonesOf } from '../src/show-kit/bones.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { ALL_LESSONS } from '../src/courses/index.js';
import { simulate, STRENGTH } from '../src/coach/body/simulator.js';
import { createEffort, stageBones, standFloor, EFFORT_MS } from '../src/coach/body/effort.js';
import { createBodyMarks, loadPoints, workingMuscles, musclesUnder, radiusOf, rememberSwitch, MARKS_KEY, MUSCLES, REGIONS } from '../src/coach/body/marks.js';

const model = await loadCharacter(), stage = new THREE.Group(); stage.add(model);
const pose = prepareStandingCoach(model), at = stageBones(model, stage), rest = standFloor(at);
const hold = (id, time) => { pose(time, id, ALL_LESSONS[id].motion(time)); stage.updateMatrixWorld(true); return simulate(at, { floor: rest }); };
const names = new Map(Object.entries(bonesOf(model)).map(([n, b]) => [b, n]));

test('issue 1498: load points: one circle for each limb, all her weight in them, the area its share', () => {
  const tree = loadPoints(hold('y1-tree', 15)); assert.deepEqual(Object.keys(tree), ['RightFoot']); assert.ok(tree.RightFoot.percent > 97);
  const dog = loadPoints(hold('y1-down-dog', 34)); assert.deepEqual(Object.keys(dog).sort(), ['LeftFoot', 'LeftHand', 'RightFoot', 'RightHand']);
  const sum = Object.values(dog).reduce((s, l) => s + l.percent, 0); assert.ok(Math.abs(sum - 100) < 3, `${sum}`);
  assert.ok(Math.abs(radiusOf(100) ** 2 / radiusOf(25) ** 2 - 4) < 1e-9, 'four times the weight, four times the area');
  // Palm 21 %, fingers 4 %: the circle lies between them, nearer the palm.
  const two = loadPoints({ contacts: [{ bone: 'LeftHand', at: [0, 0, 0], percent: 30 }, { bone: 'LeftHandMiddle1', at: [0, 0, 1], percent: 10 }, { bone: 'Head', at: [0, 0, 0], percent: 1 }] });
  assert.deepEqual(two, { LeftHand: { at: [0, 0, .25], percent: 40 } });
  assert.deepEqual(loadPoints(null), {});
});

test('issue 1498: working muscles: the side that works, the trunk on both sides, the ones that hardly work left out; every muscle the simulator names has its place', () => {
  assert.deepEqual(workingMuscles({ muscles: [{ joint: '右膝', muscle: '股四頭肌', percent: 58 }, { joint: '腰', muscle: '豎脊肌', percent: 25 }, { joint: '左肘', muscle: '肱二頭肌', percent: 6 }, { joint: '左髖', muscle: '臀中肌', percent: 140 }] }),
    { 'Right 股四頭肌': 58, 'Left 豎脊肌': 25, 'Right 豎脊肌': 25, 'Left 臀中肌': 100 });
  assert.deepEqual(Object.keys(STRENGTH).filter((m) => !REGIONS[m]), []);
  const side = workingMuscles(hold('side', 10)); assert.ok(side['Left 腹斜肌'] > 15 && !side['Right 腹斜肌'], 'bending to her right, only her left side glows');
});

test('issue 1498: each muscle lies on her where it is: thigh in front, hamstrings behind, the deltoid whole over the shoulder (the rig\'s own bones counted)', () => {
  let body; model.traverse((o) => { if (o.isSkinnedMesh && (!body || o.geometry.attributes.wear || o.geometry.attributes.position.count > 18000 && o.geometry.attributes.position.count < 20000)) body = o; });
  const under = musclesUnder(body, names), { position } = body.geometry.attributes, v = new THREE.Vector3(), J = {};
  body.skeleton.bones.forEach((b, i) => { J[names.get(b)] = new THREE.Vector3().setFromMatrixPosition(body.skeleton.boneInverses[i].clone().invert()); });
  const middle = (key) => { const k = MUSCLES.indexOf(key), sum = new THREE.Vector3(); let n = 0; for (let i = 0; i < position.count; i++) for (let j = 0; j < 4; j++) if (under.index[i * 4 + j] === k && under.share[i * 4 + j] > .4) { sum.add(v.fromBufferAttribute(position, i).applyMatrix4(body.bindMatrix)); n++; } assert.ok(n > 5, `${key}: ${n} points`); return sum.divideScalar(n); };
  assert.ok(middle('Left 股四頭肌').z > J.LeftUpLeg.z + .02); assert.ok(middle('Left 腿後肌群').z < J.LeftUpLeg.z - .02); assert.ok(middle('Left 小腿後側').z < J.LeftLeg.z - .01);
  assert.ok(middle('Left 股四頭肌').x > 0 && middle('Right 股四頭肌').x < 0, 'left is her left');
  assert.ok(middle('Left 內收肌').x < middle('Left 臀中肌').x - .05, 'inside and outside of the hip');
  assert.ok(middle('Left 胸大肌').z > middle('Left 豎脊肌').z + .1); assert.ok(middle('Left 肱二頭肌').z > middle('Left 肱三頭肌').z + .02);
  const all = MUSCLES.filter((m) => !/頸/.test(m)); for (const m of all) middle(m);
  // Seen first in the picture: a hole in the deltoid's middle, where the rig's slim bone holds her arm.
  const arm = J.LeftForeArm.clone().sub(J.LeftArm), long = arm.length(), k = MUSCLES.indexOf('Left 三角肌中束'); arm.normalize(); let best = 0;
  for (let i = 0; i < position.count; i++) { v.fromBufferAttribute(position, i).applyMatrix4(body.bindMatrix).sub(J.LeftArm); const t = v.dot(arm) / long; if (t > .2 && t < .32) for (let j = 0; j < 4; j++) if (under.index[i * 4 + j] === k) best = Math.max(best, under.share[i * 4 + j]); }
  assert.ok(best > .6, `the deltoid's middle: ${best}`);
});

test('issue 1498: drawn: her own points and skeleton, nothing of hers changed; it comes and goes smoothly, at once gone outside a lesson', () => {
  const before = []; model.traverse((o) => before.push(o.uuid));
  const marks = createBodyMarks({ stage, model }), meshes = marks.group.children.filter((c) => c.isSkinnedMesh), after = []; model.traverse((o) => after.push(o.uuid));
  assert.deepEqual(after, before, 'nothing is added to her model'); assert.ok(meshes.length >= 2);
  for (const m of meshes) { assert.equal(m.skeleton, m.userData.on.skeleton); assert.equal(m.geometry.attributes.position, m.userData.on.geometry.attributes.position); assert.ok(m.geometry.index.count < m.userData.on.geometry.index.count); }
  const war = hold('y1-warrior-2', 15); marks.update(war, 0); assert.equal(marks.group.visible, false);
  marks.update(war, .1); const early = marks.shown.loads.RightFoot; marks.update(war, 3); const { loads, muscles } = marks.shown;
  assert.ok(early > 5 && early < loads.RightFoot * .6, `${early} on the way to ${loads.RightFoot}`); assert.ok(loads.RightFoot > loads.LeftFoot, 'the bent leg carries more');
  assert.equal(Object.entries(muscles).sort((a, b) => b[1] - a[1])[0][0], 'Right 股四頭肌'); assert.equal(marks.loads.count, 2);
  const p = marks.points(); assert.equal(p.length, 12); assert.ok(p.every((q) => [q.x, q.y, q.z].every(Number.isFinite)));
  // What shows through her: the same work, but not the back of her neck, whose stripes lay on her chin (issue 2150).
  const [through, own] = ['farSide', 'nearSide'].map((_, i) => meshes[i].material.uniforms.work.value), neck = MUSCLES.indexOf('Left 頸後肌群'), thigh = MUSCLES.indexOf('Right 股四頭肌');
  marks.update(war, 5); marks.update({ ...war, muscles: [...war.muscles, { joint: '頸', muscle: '頸後肌群', percent: 40 }] }, 8); assert.ok(own[neck] > .05); assert.equal(through[neck], 0); assert.equal(through[thigh], own[thigh]);
  marks.update(null, 6.02); assert.equal(marks.group.visible, false); assert.deepEqual(marks.shown, { loads: {}, muscles: {} }); assert.deepEqual(marks.points(), []);
  marks.dispose(); assert.equal(marks.group.parent, null); marks.update(war, 4);
});

test('issue 1498: the words and the drawing share one working-out of the simulator', () => {
  let time = 0, asked = 0; hold('y1-warrior-2', 15); const count = Object.assign((n) => { if (n === 'Head') asked++; return at(n); }, { skin: at.skin });
  const effort = createEffort({ positions: count, floor: () => rest, now: () => time }); effort(); const once = asked; assert.ok(once > 0);
  assert.ok(effort.result().contacts.length); assert.equal(asked, once); time += EFFORT_MS; effort.result(); assert.equal(asked, once * 2);
  assert.equal(createEffort({ positions: () => { throw new Error('gone'); }, floor: () => 0 }).result(), null);
});

test('issue 1498: the switch: on until turned off, and remembered', () => {
  const kept = {}, storage = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } }, make = () => { const on = {}; return { checked: true, addEventListener: (n, f) => { on[n] = f; }, turn(v) { this.checked = v; on.change(); } }; };
  const a = make(), isOn = rememberSwitch(a, storage); assert.equal(isOn(), true); a.turn(false); assert.equal(isOn(), false); assert.equal(kept[MARKS_KEY], 'off');
  assert.equal(rememberSwitch(make(), storage)(), false); a.turn(true); assert.equal(rememberSwitch(make(), storage)(), true);
  assert.equal(rememberSwitch(make(), { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } })(), true);
});

test('issue 1498: the app draws them in the lesson only, and says in the menu that it is Luna, not the person', () => {
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8'), html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
  assert.match(app, /inLesson=state\.ready&&\(stageCamera\.source==='lesson'\|\|\(levels\?\.state\.phase==='lesson'&&!levels\.drivesCoach\(\)\)[^&]*\)&&state\.time>0&&state\.time<COURSE_DURATION,/); assert.match(app, /coachMarks\?\.update\(inLesson&&marksOn\(\)\?stepBack\(coachEffort\?\.result\(\),warning\):null/);
  assert.match(app, /coachMarks\?\.dispose\(\); coachMarks = null; disposeAvatar\(old\)/, 'they go before her file is freed');
  assert.match(html, /id="body-marks-toggle" type="checkbox" checked/); assert.match(html, /不是量你的身體/);
});

test('issue 1498: the switch is in the three lists of what the menu and the voice can do, and can be said', async () => {
  const doc = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), { classifyControl } = await import('../src/coach/talk/voice-controls.js');
  assert.match(doc('README.md'), /\| 教練與畫面 \|[^\n]*受力點和肌肉/); assert.match(doc('docs/FEATURES.md'), /\| 教練與畫面 \| 受力點和肌肉 \|/); assert.match(doc('docs/FEATURES.md'), /打開／關閉：[^\n]*受力點和肌肉/); assert.match(doc('docs/VOICE.md'), /「關閉受力點」/);
  assert.equal(classifyControl('關閉受力點').id, 'body-marks-toggle');
});
test('issue 2039: 阿橘: her tail is no muscle; her back, her seat and the back of her thighs still are', async () => {
  const cat = await loadCharacter('public/coaches/orange.glb'), of = new Map(Object.entries(bonesOf(cat)).map(([n, b]) => [b, n])), v = new THREE.Vector3(), seen = new Set(); let tail = 0, glow = 0;
  cat.updateMatrixWorld(true); cat.traverse(o => {
    if (!o.isSkinnedMesh) return; const under = musclesUnder(o, of); if (!under) return; const J = {}; o.skeleton.bones.forEach((b, i) => { J[of.get(b)] = new THREE.Vector3().setFromMatrixPosition(o.skeleton.boneInverses[i].clone().invert()); });
    const hips = J.LeftUpLeg.clone().add(J.RightUpLeg).multiplyScalar(.5), wide = J.LeftArm.distanceTo(J.RightArm) / 2, { position } = o.geometry.attributes;
    for (let i = 0; i < position.count; i++) { let k = 0; for (let j = 0; j < 4; j++) if (under.share[i * 4 + j] > .1) { k++; seen.add(MUSCLES[under.index[i * 4 + j]]); } if (v.fromBufferAttribute(position, i).applyMatrix4(o.bindMatrix).z < hips.z - wide * 1.05) { tail++; if (k) glow++; } }
  });
  assert.ok(tail > 1000, `${tail} points of a tail`); assert.equal(glow, 0); for (const m of ['Left 豎脊肌', 'Right 臀大肌', 'Left 腿後肌群', 'Right 背闊肌']) assert.ok(seen.has(m), m);
});
test('issue 2042: a glow that has begun stays while her breathing moves it up and down; it begins at 11 % and goes under 5 %', () => {
  const at = (percent) => ({ contacts: [], muscles: [{ joint: '左肩', muscle: '三角肌前束', percent }] }), key = 'Left 三角肌前束', lit = (k) => k === key;
  assert.deepEqual(workingMuscles(at(9)), {}); assert.deepEqual(workingMuscles(at(9), lit), { [key]: 9 }); assert.deepEqual(workingMuscles(at(4), lit), {}); assert.deepEqual(workingMuscles(at(12)), { [key]: 12 });
  const marks = createBodyMarks({ stage, model }); let time = 0, changes = 0, was = false; const step = (p) => { marks.update(p === null ? null : at(p), time += .1); const now = key in marks.shown.muscles; if (now !== was) changes++; was = now; };
  for (let i = 0; i < 300; i++) step(7.5 + 2.4 * Math.sin(i / 8)); assert.equal(changes, 0, 'never strong enough to begin');
  for (let i = 0; i < 300; i++) step(9 + 3.5 * Math.sin(i / 8)); assert.equal(changes, 1, 'on once, and it stays');
  for (let i = 0; i < 40; i++) step(3); assert.equal(changes, 2); step(12); step(12); step(null); step(9); assert.deepEqual(marks.shown.muscles, {}, 'a new lesson begins anew'); marks.dispose();
});
test('issue 2060: in a hold her breath does not switch a load on or off, nor a glowing muscle off, for all three coaches; hanging in a fold, 阿橘 stands on both feet alike', async () => {
  for (const file of [undefined, 'public/coaches/man.glb', 'public/coaches/orange.glb']) {
    const who = await loadCharacter(...(file ? [file] : [])), own = new THREE.Group(); own.add(who); const poseWho = prepareStandingCoach(who), bones = stageBones(who, own);
    const put = (id, t) => { poseWho(t, id, ALL_LESSONS[id].motion(t)); own.updateMatrixWorld(true); }; put('y1-mountain', 0); const floor = standFloor(bones);
    for (const id of ['y1-fold-flex', 'y1-deep-fold', 'y1-triangle', 'y1-warrior-2', 'y1-tree']) {
      const [from, to] = ALL_LESSONS[id].holds[0]; let was = null, lit = {};
      for (let t = from + 1; t < to; t += .5) {
        put(id, t); const r = simulate(bones, { floor }), loads = Object.keys(loadPoints(r)).sort().join(); const now = workingMuscles(r, (k) => k in lit);
        if (was) { assert.equal(loads, was, `${file || 'Luna'} ${id} ${t.toFixed(1)} s`); assert.deepEqual(Object.keys(lit).filter((k) => !(k in now)), [], `${file || 'Luna'} ${id} ${t.toFixed(1)} s: went off`); } was = loads; lit = now;
        if (/fold/.test(id)) { const side = (s) => r.contacts.filter((c) => c.bone.startsWith(s)).reduce((n, c) => n + c.percent, 0); assert.ok(Math.abs(side('Left') - side('Right')) < 6 && !r.contacts.some((c) => c.bone === 'Head'), `${file || 'Luna'} ${id}: left ${side('Left').toFixed(0)}, right ${side('Right').toFixed(0)}`); }
      }
    }
  }
});

test('issue 2148: where her muscles are is looked up once for each point of her skin, not once for each muscle, when a coach comes', () => {
  let skin = null; model.traverse((o) => { if (o.isSkinnedMesh && (!skin || o.geometry.attributes.position.count > skin.geometry.attributes.position.count)) skin = o; });
  const { skinIndex, position } = skin.geometry.attributes, own = Object.getOwnPropertyDescriptor(skinIndex, 'getComponent'), read = skinIndex.getComponent; let asked = 0;
  skinIndex.getComponent = function (...a) { asked++; return read.apply(this, a); };
  try { assert.ok(musclesUnder(skin, names)); } finally { if (own) Object.defineProperty(skinIndex, 'getComponent', own); else delete skinIndex.getComponent; }
  assert.ok(asked <= position.count * 4, `${(asked / position.count).toFixed(1)} looks a point (up to 160 before)`);
});

test('issue 2148: changing the coach does her clothes, her pose and her marks each in a turn of its own', () => {
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8'), wear = app.slice(app.indexOf('wearCoach = async'));
  const order = ['clothes.arrive(model, name); await stepAside()', 'model.visible = false; coachStage.add(model)', 'prepareStandingCoach(model, { life: lifeClock }); await stepAside()', 'createAvatarEnvelope(model); await stepAside()', 'await stepAside(); if (coachModel !== model) return;', 'coachMarks=createBodyMarks(', 'model.visible = true' /* seen last, in her clothes (clothes.test.js) */].map((t) => wear.indexOf(t));
  assert.ok(order.every((at, i) => at > (order[i - 1] ?? -1)), order.join());
});
test('issue 2150: down to the mat and up again the circles go with her feet, knees and hands, though they are worked out twice a second: they lay half a metre away on the bare mat', () => {
  for (const id of ['y1-cat-cow', 'y1-cobra', 'y1-warrior-2']) {
    const marks = createBodyMarks({ stage, model }), bones = bonesOf(model), v = new THREE.Vector3(), m = new THREE.Matrix4(), c = new THREE.Vector3(), l = ALL_LESSONS[id]; let result = null, worst = 0, where = '', n = 0;
    for (let t = 8; t < Math.min(l.duration, 60); t += 1 / 15) {
      pose(t, id, l.motion(t)); stage.updateMatrixWorld(true); if (n++ % 8 === 0) result = simulate(at, { floor: rest }); marks.update(result, t);
      for (let i = 0; i < marks.loads.count; i++) { marks.loads.getMatrixAt(i, m); c.setFromMatrixPosition(m); const off = Math.min(...['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase', 'LeftLeg', 'RightLeg', 'LeftHand', 'RightHand', 'LeftUpLeg', 'RightUpLeg', 'Hips', 'Spine2', 'Head'].filter((k) => bones[k]).map((k) => { stage.worldToLocal(bones[k].getWorldPosition(v)); return Math.hypot(v.x - c.x, v.z - c.z) - (k === 'Head' ? .15 : 0) /* her forehead, from the joint at the top of the neck */; })); if (off > worst) { worst = off; where = `${id} ${t.toFixed(1)} s`; } }
    }
    assert.ok(worst < .13, `${where}: ${(worst * 100).toFixed(0)} cm from her nearest joint`); marks.dispose();
  }
});
test('issue 2150: put somewhere else at once (the slider behind the menu), what is drawn is worked out anew: the circles lay 70 cm from her feet for a second', () => {
  let time = 0, now = 'y1-tree'; const l = (id, t) => { now = id; pose(t, id, ALL_LESSONS[id].motion(t)); stage.updateMatrixWorld(true); }, effort = createEffort({ positions: at, floor: () => rest, now: () => time });
  const near = (result) => Object.entries(loadPoints(result)).every(([limb, p]) => { const b = at(limb); return Math.hypot(b[0] - p.at[0], b[2] - p.at[2]) < .15; });
  l('y1-child', 34); assert.ok(near(effort.result())); time += 100; const held = effort.result(); time += 100; assert.equal(effort.result(), held, 'as she is: twice a second');
  l('y1-down-dog', 34); time += 100; effort(); /* the words, first */ assert.ok(near(effort.result()), `${now}: drawn where she is`);
});
