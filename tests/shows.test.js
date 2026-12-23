import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { createShowRig, captureRest, poseQuat } from '../src/coach/show/show-rig.js';
import { SHOWS, VENUES } from '../src/levels/index.js';
import { SECONDS, CUTS, cutAt, KEYS, POSE, makeShots } from '../src/shows/athlete/timeline.js';

// A small A-pose skeleton (arms 70° down, like Luna), facing +z, x her left.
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
const dir = (rig, a, b) => rig.where(b).sub(rig.where(a)).normalize();

test('show rig: an A-pose coach is aimed into the Avatar T-pose, then a pose turns from there', () => {
  const { root, stage } = skeleton(), rest = captureRest(root), rig = createShowRig({ model: root, stage, rest });
  rig.begin();
  const T = rig.compile({ t: {}, down: { LeftArm: [[[0, 0, 1], -75]] } });
  rig.stand(T, 't', 't', 0, 0, 0, 0, 0, 0);
  assert.ok(dir(rig, 'LeftArm', 'LeftForeArm').x > .99, 'T-pose: the left arm points to her left (+x)');
  assert.ok(dir(rig, 'RightArm', 'RightForeArm').x < -.99, 'and the right arm to -x');
  rig.stand(T, 'down', 'down', 0, 0, 0, 0, 0, 0);
  const d = dir(rig, 'LeftArm', 'LeftForeArm');
  assert.ok(Math.abs(d.x - Math.cos(75 * Math.PI / 180)) < .03 && Math.abs(d.y + Math.sin(75 * Math.PI / 180)) < .03, `arms(-75): ${d.toArray()}`);
});

test('show rig: stand puts the lowest point on the floor; end puts every bone and the stage back', () => {
  const { root, stage } = skeleton(), rest = captureRest(root), rig = createShowRig({ model: root, stage, rest });
  root.traverse(o => { if (o.name === 'LeftArm') o.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), .3); });
  const before = []; root.traverse(o => o.isBone && before.push(o.quaternion.clone()));
  rig.begin();
  const P = rig.compile({ a: {} });
  const lift = rig.stand(P, 'a', 'a', 0, 2, -1, 90, 0, 0); rig.lift(lift);
  const toe = rig.where('LeftToeBase');
  assert.ok(Math.abs(toe.y - .02) < .03, `toe on the floor: ${toe.y}`);
  assert.ok(Math.abs(rig.where('Hips').x - 2) < 1e-6 && Math.abs(rig.where('Hips').z + 1) < 1e-6, 'hips over (2, -1)');
  rig.end();
  const after = []; root.traverse(o => o.isBone && after.push(o.quaternion.clone()));
  after.forEach((q, i) => assert.ok(q.angleTo(before[i]) < 1e-6, `bone ${i}: ${q.angleTo(before[i])}`));
  assert.deepEqual([stage.position.toArray(), stage.quaternion.toArray()], [[0, 0, 0], [0, 0, 0, 1]]);
});

test('athlete show: 30 s from the routine cuts, keys in time order, every key a known pose', () => {
  assert.equal(SECONDS, 30);
  assert.equal(cutAt(0), 0); assert.equal(cutAt(4), 6); assert.equal(cutAt(29.99).toFixed(2), '59.99');
  for (let i = 1; i < KEYS.length; i++) assert.ok(KEYS[i].t >= KEYS[i - 1].t, `key ${i} out of order`);
  for (const k of KEYS) assert.ok(POSE[k.pose], k.pose);
  assert.ok(CUTS.every(([a, b]) => b > a));
  const shots = makeShots(new THREE.Vector3(0, 1.5, 0));
  assert.ok(shots.length > 10 && shots.every(([t, f]) => Number.isFinite(t) && typeof f === 'function'));
  assert.ok(poseQuat([[[0, 0, 1], 90]]).angleTo(new THREE.Quaternion()) > 1.5);
});

// The app may grow to at most twice its size (the person, 2026-12-11); the smallest app, the
// iPhone's (69 MB in 0.14.5), sets the room for everything packed with it.
const BUNDLED_BUDGET_BYTES = 69e6;
test('packed show assets: every manifest file is there with its checksum, inside the size budget', async () => {
  let total = 0;
  const ids = (await readdir('public/shows', { withFileTypes: true })).filter(d => d.isDirectory() && d.name !== 'pool').map(d => d.name);
  for (const id of ids) {
    const m = JSON.parse(await readFile(`public/shows/${id}/manifest.json`, 'utf8'));
    assert.ok(SHOWS[id] || VENUES[id], `manifest for unknown ${id}`);
    for (const f of m.files) {
      const bytes = await readFile(`public/shows/${f.file}`);
      assert.equal(createHash('sha256').update(bytes).digest('hex'), f.sha256, f.file);
      assert.equal((await stat(`public/shows/${f.file}`)).size, f.bytes);
      // Every picture has its phone-size copy (scripts/pack-small.mjs), checked the same way.
      if (/\.jpe?g$/i.test(f.file)) {
        assert.equal(f.small?.file, f.file.replace(/\.jpe?g$/i, '.s.jpg'), `${f.file}: no phone-size copy`);
        const sb = await readFile(`public/shows/${f.small.file}`);
        assert.equal(createHash('sha256').update(sb).digest('hex'), f.small.sha256, f.small.file);
        assert.equal(sb.length, f.small.bytes);
        assert.ok(f.small.bytes < f.bytes, `${f.small.file} not smaller`);
      }
    }
    if (m.bundled) total += m.bytes;
  }
  assert.ok(total < BUNDLED_BUDGET_BYTES, `${(total / 1e6).toFixed(1)} MB packed`);
});

test('yoga show: a caption never comes from a part of the class that was cut out', async () => {
  const yoga = (await import('../src/shows/yoga.js')).default, Y = await import('../src/shows/yoga/timeline.js');
  const { root, stage } = skeleton(), rig = createShowRig({ model: root, stage, rest: captureRest(root) });
  rig.begin(); const player = await yoga.build({ THREE, rig });
  for (let s = 0; s < Y.SECONDS; s += .05) {
    const { caption, banner } = player.frame(s, 9 / 19), t = Y.cutAt(s), [from] = Y.CUTS.find(([a, b]) => t >= a && t < b);
    if (caption) assert.ok(Y.CUES.some(([at, text]) => text === caption && at >= from && at <= t), `${s.toFixed(2)} s: 「${caption}」`);
    assert.ok(caption || banner, `${s.toFixed(2)} s: nothing on screen`);
  }
  // The person's case: just after the cut bends she is in T, and 「吸氣，後彎」 is not shown (only the pose name).
  const at = Y.CUTS.slice(0, 2).reduce((n, [a, b]) => n + b - a, 0) + .05;
  const f = player.frame(at, 9 / 19); assert.equal(f.caption, ''); assert.ok(f.banner);
});

test('workout show (issue 207): the gym\'s own equipment, keys in order, a caption every frame, props removed after', async () => {
  const W = await import('../src/shows/workout.js'), show = W.default;
  assert.equal((await import('../src/levels/gym-1.js')).default.show, 'workout');
  for (let i = 1; i < W.KEYS.length; i++) assert.ok(W.KEYS[i].t > W.KEYS[i - 1].t, `key ${i} out of order`);
  for (const K of W.KEYS) assert.ok(W.POSE[K.pose], `unknown pose ${K.pose}`);
  assert.deepEqual(W.PARTS.map(p => p.caption).slice(0, 4), ['引體向上', '壺鈴擺盪', '跳箱 90 公分', '藥球砸地']);
  const { root, stage } = skeleton(), world = new THREE.Group(); world.add(stage);
  const rig = createShowRig({ model: root, stage, rest: captureRest(root) });
  rig.begin(); const player = await show.build({ THREE, rig });
  const added = world.children.length;
  assert.ok(added > 1, 'the kettlebell and the ball are in the room');
  for (let s = 0; s < show.seconds; s += .1) { const f = player.frame(s, 9 / 19); assert.ok(f.caption, `${s.toFixed(1)} s: no caption`); assert.ok(f.camera.pos.every(Number.isFinite)); }
  player.dispose(); rig.end();
  assert.equal(world.children.length, 1, 'props left in the room');
});

test('issue 704: the box jump: she comes down facing forward, never backwards, and turns on her feet', async () => {
  const { KEYS, BOX } = await import('../src/shows/workout.js');
  for (let i = 1; i < KEYS.length; i++) {
    const A = KEYS[i - 1], B = KEYS[i]; if (!(A.on === BOX.top && B.on === 0 && B.fly)) continue;
    const way = Math.atan2(B.x - A.x, B.z - A.z) * 180 / Math.PI, off = Math.abs(((B.yaw - way) % 360 + 540) % 360 - 180);
    assert.ok(off < 15, `${B.t}s: ${off} degrees off the way she goes`); assert.notEqual(B.pose, 'crouch');
  }
  const on = KEYS.filter(q => q.t >= 15.5 && q.t < 22.5);
  for (let i = 1; i < on.length; i++) { const turn = on[i].yaw - on[i - 1].yaw; assert.ok(turn >= 0 && turn <= 60, 'one way round, in steps'); if (on[i].fly) assert.equal(turn, 0, 'no turning in the air'); }
});

test('issue 906: pull-ups: the hands hold the gym\'s own bar, and nothing of the rack goes through her', async () => {
  const { BAR, RACK } = await import('../src/show-kit/gym-spots.js'), W = await import('../src/shows/workout.js'), { loadCharacter } = await import('./helpers/character.js');
  assert.deepEqual(W.BAR, BAR, 'the show has no bar of its own');
  const model = await loadCharacter(), stage = new THREE.Group(), world = new THREE.Group(); stage.add(model); world.add(stage); world.updateMatrixWorld(true);
  const rig = createShowRig({ model, stage, rest: captureRest(model) }); rig.begin(); const player = await W.default.build({ THREE, rig });
  const p = new THREE.Vector3(), body = [];
  model.traverse(m => { if (!m.isSkinnedMesh) return; const g = m.geometry.attributes, names = m.skeleton.bones.map(b => b.name);
    for (let i = 0; i < g.position.count; i += 7) { let hand = 0; for (let j = 0; j < 4; j++) if (/Hand/.test(names[g.skinIndex.getComponent(i, j)])) hand += g.skinWeight.getComponent(i, j); if (hand < .3) body.push([m, i]); } });
  const far = { bar: 9, beam: 9 };
  for (const t of [1.6, 2, 2.4, 2.8, 4, 5.2, 6, 6.6]) {
    player.frame(t, .5);
    for (const side of ['Left', 'Right']) { rig.where(`${side}HandMiddle1`, p); assert.ok(Math.hypot(p.y - BAR.y, p.z - BAR.z) < .05, `${t} s: ${side} hand ${p.toArray()}`); assert.ok(p.x > BAR.from + .05 && p.x < BAR.to - .05, `${t} s: between the posts`); }
    for (const [m, i] of body) { m.getVertexPosition(i, p).applyMatrix4(m.matrixWorld); far.bar = Math.min(far.bar, Math.hypot(p.y - BAR.y, p.z - BAR.z) - BAR.r); far.beam = Math.min(far.beam, Math.hypot(p.y - RACK.beam, p.z - RACK.z - RACK.deep) - .053); }
  }
  player.dispose(); rig.end();
  assert.ok(far.bar > .03, `her body is ${(far.bar * 100).toFixed(1)} cm from the bar`); assert.ok(far.beam > .03, `and ${(far.beam * 100).toFixed(1)} cm from the beam`);
});

test('issue 910: pull-ups: the hands stay where they took the bar, closed round it, with every coach of the app', async () => {
  const { BAR } = await import('../src/show-kit/gym-spots.js'), W = await import('../src/shows/workout.js'), { loadCharacter } = await import('./helpers/character.js');
  for (const path of ['public/models/luna-v2.glb', 'public/coaches/man.glb', 'public/coaches/orange.glb']) {
    const model = await loadCharacter(path), stage = new THREE.Group(), world = new THREE.Group(); stage.add(model); world.add(stage); world.updateMatrixWorld(true);
    const rig = createShowRig({ model, stage, rest: captureRest(model) }); rig.begin(); const player = await W.default.build({ THREE, rig }), w = n => rig.where(n, new THREE.Vector3()), took = {};
    for (let t = 1.1; t < 6.95; t += .13) {
      player.frame(t, .5);
      for (const side of ['Left', 'Right']) {
        const k = w(`${side}HandMiddle1`), at = `${path} ${t.toFixed(2)} s ${side}`; assert.ok(Math.hypot(k.y - BAR.y, k.z - BAR.z) < .05, `${at}: the palm on the bar, ${Math.hypot(k.y - BAR.y, k.z - BAR.z).toFixed(3)}`);
        took[side] ??= k.x; assert.ok(Math.abs(k.x - took[side]) < .03, `${at}: slid ${(k.x - took[side]).toFixed(3)} m`);
        const wrist = w(`${side}Hand`), bend = k.clone().sub(wrist).angleTo(wrist.clone().sub(w(`${side}ForeArm`))) * 180 / Math.PI; assert.ok(bend < 60, `${at}: the wrist bends ${bend.toFixed(0)} degrees`);
        if (!rig.BONES[`${side}HandMiddle3`]) continue;
        const tip = w(`${side}HandMiddle3`); assert.ok(tip.z > BAR.z && Math.hypot(tip.y - BAR.y, tip.z - BAR.z) < .05, `${at}: the fingers go over it to the front`);
      }
    }
    player.dispose(); rig.end();
  }
});
test('issue 910: fists and grips are written in show-kit/hands.js only', async () => {
  for (const f of await readdir(new URL('../src/shows/', import.meta.url), { recursive: true })) if (f.endsWith('.js')) assert.doesNotMatch(await readFile(new URL(`../src/shows/${f}`, import.meta.url), 'utf8'), /Hand(Thumb|Index|Ring|Pinky)\d?/, f);
});

test('issue 914: every coach of the app has all the bones that the shows move', async () => {
  const { loadCharacter } = await import('./helpers/character.js'), { bonesOf } = await import('../src/show-kit/bones.js');
  const need = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', ...['Left', 'Right'].flatMap(s => ['Shoulder', 'Arm', 'ForeArm', 'Hand', 'HandMiddle1', 'UpLeg', 'Leg', 'Foot', 'ToeBase'].map(n => s + n))];
  for (const path of ['public/models/luna-v2.glb', 'public/coaches/man.glb', 'public/coaches/orange.glb']) { const bones = bonesOf(await loadCharacter(path)); assert.deepEqual(need.filter(n => !bones[n]), [], path); }
  for (const f of await readdir(new URL('../src/', import.meta.url), { recursive: true })) if (f.endsWith('.js') && !f.endsWith('bones.js')) assert.ok(!(await readFile(new URL(`../src/${f}`, import.meta.url), 'utf8')).includes('[:|]'), `${f}: names its bones by itself`);
});

// Every check here had only Luna: the legs of the two others stood still in every show, and nothing said so.
test('issue 914: in every show, every coach of the app moves arms and legs as Luna does', async () => {
  const { loadCharacter } = await import('./helpers/character.js'), { COACHES } = await import('../src/coach/model/coaches.js');
  const LIMBS = ['Left', 'Right'].flatMap(s => [['UpLeg', 'Leg'], ['Leg', 'Foot'], ['Arm', 'ForeArm'], ['ForeArm', 'Hand']].map(([a, b]) => [s + a, s + b]));
  const had = globalThis.document, brush = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => ({ addColorStop() {}, width: 1, data: [] })), set: (o, k, v) => { o[k] = v; return true; } });
  globalThis.document = { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => brush }) };
  try {
    for (const id of Object.keys(SHOWS)) {
      const show = (await import(`../src/shows/${id}.js`)).default; let luna = null; const times = Array.from({ length: 12 }, (_, i) => (i + .5) / 12 * Math.min(60, show.seconds || 30));
      for (const c of COACHES) {
        const model = await loadCharacter(c.file ? `public/coaches/${c.file}` : undefined), stage = new THREE.Group(), world = new THREE.Group(); stage.add(model); world.add(stage); world.updateMatrixWorld(true);
        const rig = createShowRig({ model, stage, rest: captureRest(model) }); rig.begin(); const player = await show.build({ THREE, rig });
        assert.deepEqual(rig.missing, [], `${id}, ${c.name}: bones that the show turns`);
        const seen = times.map(t => { player.frame(t, .5); stage.updateMatrixWorld(true); return LIMBS.map(([a, b]) => dir(rig, a, b)); });
        player.dispose?.(); rig.end(); if (!luna) { luna = seen; continue; }
        // Most of the time the same way as Luna's (a cat's short arms reach for a hold in another way, for a moment).
        LIMBS.forEach(([a], i) => { const off = times.map((_, n) => seen[n][i].angleTo(luna[n][i]) * 180 / Math.PI).sort((x, y) => x - y)[6]; assert.ok(off < 25, `${id}, ${c.name}: ${a} is ${off.toFixed(0)} degrees from Luna's`); });
      }
    }
  } finally { globalThis.document = had; }
});

test('issue 921: every coach of the app stands straight in a show: feet, hips and neck over each other', async () => {
  const { loadCharacter } = await import('./helpers/character.js'), { COACHES } = await import('../src/coach/model/coaches.js'), { POSES } = await import('../src/show-kit/poses.js');
  for (const c of COACHES) {
    const model = await loadCharacter(c.file ? `public/coaches/${c.file}` : undefined), stage = new THREE.Group(), world = new THREE.Group(); stage.add(model); world.add(stage);
    const rig = createShowRig({ model, stage, rest: captureRest(model) }); rig.begin(); rig.stand(rig.compile({ a: { ...POSES.stand } }), 'a', 'a', 0, 0, 0, 0);
    for (const [from, to] of [['LeftFoot', 'Neck'], ['LeftFoot', 'LeftUpLeg'], ['Hips', 'Neck']]) { const d = dir(rig, from, to), lean = Math.atan2(d.z, d.y) * 180 / Math.PI; assert.ok(Math.abs(lean) < 5, `${c.name}: ${from} to ${to} leans ${lean.toFixed(0)} degrees`); }
    rig.end();
  }
});

test('issue 1338: the medicine ball: held with both palms on its sides, thrown to the floor, picked up from there, with every coach', async () => {
  const W = await import('../src/shows/workout.js'), { loadCharacter } = await import('./helpers/character.js');
  for (const path of ['public/models/luna-v2.glb', 'public/coaches/man.glb', 'public/coaches/orange.glb']) {
    const model = await loadCharacter(path), stage = new THREE.Group(), world = new THREE.Group(); stage.add(model); world.add(stage); world.updateMatrixWorld(true);
    const rig = createShowRig({ model, stage, rest: captureRest(model) }); rig.begin(); const player = await W.default.build({ THREE, rig });
    const ball = world.children.find(o => o.geometry?.parameters?.radius === W.BALL), w = n => rig.where(n, new THREE.Vector3());
    let lying = null;
    for (let t = 22.5; t < 27.3; t += .05) {
      player.frame(t, .5); const at = `${path} ${t.toFixed(2)} s`, key = W.KEYS.filter(K => K.t <= t).pop(), next = W.KEYS[W.KEYS.indexOf(key) + 1];
      assert.ok(ball.position.y >= W.BALL - 1e-6, `${at}: the ball is not in the floor`);
      const held = key.pose === 'over' && next.pose === 'over' || key.pose === 'scoop';
      if (held) for (const side of ['Left', 'Right']) { const d = w(`${side}HandMiddle1`).distanceTo(ball.position); assert.ok(Math.abs(d - W.BALL - .012) < .02, `${at}: ${side} palm ${d.toFixed(3)} m from its middle`); }
      // On the floor it lies still until her hands are on it.
      if (key.pose === 'slam' && next.pose === 'scoop') { lying ??= ball.position.clone(); assert.ok(ball.position.distanceTo(lying) < 1e-6, `${at}: it lies still`); assert.ok(Math.abs(ball.position.y - W.BALL) < 1e-6, `${at}: on the floor`); }
      else lying = null;
    }
    player.frame(23.9 - 1e-3, .5); const before = ball.position.clone(); player.frame(23.9 + 1e-3, .5);
    assert.ok(ball.position.distanceTo(before) < .01, `${path}: her hands take it where it lies, ${ball.position.distanceTo(before).toFixed(3)} m`);
    player.dispose(); rig.end();
  }
});

// Issue 2070: how far the skin of the bones named is from a thing's middle, at the nearest.
const nearest = (model, bones, at, squash = 1) => {
  const v = new THREE.Vector3(); let near = Infinity;
  model.traverse(m => { if (!m.isSkinnedMesh) return; const { skinIndex, skinWeight } = m.geometry.attributes, mine = m.skeleton.bones.map(b => bones.test(b.name));
    for (let i = 0; i < skinIndex.count; i += 2) { let b = 0; for (let k = 1; k < 4; k++) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, b)) b = k; if (!mine[skinIndex.getComponent(i, b)]) continue; m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).sub(at); v.y /= squash; near = Math.min(near, v.length()); } });
  return near;
};
const COACH_FILES = ['public/models/luna-v2.glb', 'public/coaches/man.glb', 'public/coaches/orange.glb'];
test('issue 2070: the kettlebell: both hands on its handle, down between her thighs and up again, and neither hands, arms nor bell go into her body, with every coach', async () => {
  const W = await import('../src/shows/workout.js'), { loadCharacter } = await import('./helpers/character.js'), { inside } = await import('./helpers/inside.js');
  for (const path of COACH_FILES) {
    const model = await loadCharacter(path), stage = new THREE.Group(), world = new THREE.Group(); stage.add(model); world.add(stage); world.updateMatrixWorld(true);
    const rig = createShowRig({ model, stage, rest: captureRest(model) }); rig.begin(); const player = await W.default.build({ THREE, rig }), bell = world.getObjectByName('Yoga2Kettlebell'), w = n => rig.where(n, new THREE.Vector3());
    player.frame(9.3, .5); const foot = w('LeftFoot');
    for (const t of [9.3, 9.6, 9.7, 9.76, 9.8, 9.85, 9.92, 10.05, 10.2, 10.35]) {
      player.frame(t, .5); world.updateMatrixWorld(true); const at = `${path} ${t} s`, bar = bell.localToWorld(new THREE.Vector3(0, .16, 0));
      const { inside: hidden, of } = inside(model, /ForeArm|Hand/, /Arm|Hand|Shoulder|Neck|Head/); assert.ok(of > 300 && !hidden, `${at}: ${hidden} of ${of} points of her hands and forearms are in her body`);
      const gap = nearest(model, /Leg|Hips|Spine/, bell.position) - W.BELL; assert.ok(gap > .02, `${at}: ${(gap * 100).toFixed(1)} cm between the bell and her`); assert.ok(bell.position.y > W.BELL, `${at}: the bell is over the floor`);
      for (const side of ['Left', 'Right']) { const far = w(`${side}HandMiddle1`).distanceTo(bar); assert.ok(far < .06, `${at}: ${side}: ${(far * 100).toFixed(1)} cm from the handle`); }
      assert.ok(Math.hypot(w('LeftFoot').x - foot.x, w('LeftFoot').z - foot.z) < .03, `${at}: her feet stay where they are`);
    }
    player.frame(10.05, .5); assert.ok(w('LeftHandMiddle1').y < w('LeftUpLeg').y - .1, `${path}: at the bottom her hands are under her hips`);
    player.dispose(); rig.end();
  }
});
test('issue 2070: 機器人訓練館: the egg is in her hands: in one as she takes it, between both palms after, with every coach', async () => {
  const { loadCharacter } = await import('./helpers/character.js'), brush = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => ({ addColorStop() {}, width: 1, data: [] })), set: (o, k, v) => { o[k] = v; return true; } }), was = globalThis.document;
  globalThis.document = { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => brush }) };
  try {
    const R = (await import('../src/shows/robots.js')).default;
    for (const path of COACH_FILES) {
      const model = await loadCharacter(path), stage = new THREE.Group(), world = new THREE.Group(); stage.add(model); world.add(stage); world.updateMatrixWorld(true);
      const rig = createShowRig({ model, stage, rest: captureRest(model) }); rig.begin(); const player = await R.build({ THREE, rig }), egg = world.getObjectByName('Yoga2EggHers'), r = egg.geometry.parameters.radius;
      for (const [t, sides] of [[17.4, ['Left']], [18.1, ['Left', 'Right']], [20.8, ['Left', 'Right']], [24, ['Left', 'Right']], [26.6, ['Left', 'Right']], [28, ['Left', 'Right']], [29.2, ['Left', 'Right']]]) {
        player.frame(t, .5); world.updateMatrixWorld(true); const at = egg.getWorldPosition(new THREE.Vector3());
        for (const side of sides) { const gap = nearest(model, new RegExp(`${side}Hand`), at, 1.3) - r; assert.ok(gap < .005, `${path} ${t} s: ${side}: ${(gap * 100).toFixed(1)} cm from the egg`); }
      }
      player.dispose(); rig.end();
    }
  } finally { globalThis.document = was; }
});
test('issue 2070: 夜市格鬥: at the win her raised hands are in the picture, on every shape of screen, with every coach', async () => {
  const { loadCharacter } = await import('./helpers/character.js'), brush = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => ({ addColorStop() {}, width: 1, data: [] })), set: (o, k, v) => { o[k] = v; return true; } }), was = globalThis.document;
  globalThis.document = { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => brush }) };
  try {
    const F = (await import('../src/shows/fighter.js')).default;
    for (const path of COACH_FILES) {
      const model = await loadCharacter(path), stage = new THREE.Group(), world = new THREE.Group(); stage.add(model); world.add(stage); world.updateMatrixWorld(true);
      const rig = createShowRig({ model, stage, rest: captureRest(model) }); rig.begin(); const player = await F.build({ THREE, rig, quality: 'high', loadGLB: async () => null });
      for (let t = 27; t < 30; t += .25) for (const aspect of [926 / 428, 1440 / 900, 428 / 926]) {
        const { camera: c } = player.frame(t, aspect); world.updateMatrixWorld(true); const cam = new THREE.PerspectiveCamera(c.fov, aspect, .05, 300); cam.position.set(...c.pos); cam.lookAt(...c.look); cam.updateMatrixWorld(true);
        for (const side of ['Left', 'Right']) { const at = rig.where(`${side}HandMiddle1`, new THREE.Vector3()); at.y += .1; assert.ok(at.project(cam).y < .82, `${path} ${t} s ${aspect.toFixed(2)}: ${side} ${at.y.toFixed(2)}`); }
      }
      player.dispose(); rig.end();
    }
  } finally { globalThis.document = was; }
});
