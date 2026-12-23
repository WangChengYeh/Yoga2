// Issue 2019 (the person, 2026-12-23, 仙人掌手臂: 「手拉起來的過程裡面是需要旋轉的」): on the way up the upper arm turns out about its own length.
// Sources: Orthobullets, Glenohumeral Joint (abduction requires external rotation to clear the greater tuberosity); UW Orthopaedics, Humeroscapular
// Positions and Motion; CommonSpirit, Goalpost stretch (elbows at 90° at shoulder height, the backs of the hands on the floor: standing, palms to the front).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadCharacter } from './helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { ALL_LESSONS } from '../src/courses/index.js';

const find = (model, name) => { let b; model.traverse((o) => { if (o.isBone && o.name === name) b = o; }); return b; }, at = (b) => b.getWorldPosition(new THREE.Vector3());
/** Which way her arm is: up (degrees from hanging), elbow (its bend), palm (where it faces: x to her left, y up, z to the front), crease (off: degrees the elbow bends beside its crease). */
function arms(model, side) {
  const [arm, fore, hand, mid, index, little] = ['Arm', 'ForeArm', 'Hand', 'HandMiddle1', 'HandIndex1', 'HandPinky1'].map((n) => find(model, side + n)), sign = side === 'Left' ? 1 : -1;
  const rest = arm.getWorldQuaternion(new THREE.Quaternion()).invert(), forward = new THREE.Vector3(0, 0, 1).applyQuaternion(rest); // at rest, arms out and palms down, the crease of the elbow faces the front
  return () => {
    const a = at(fore).sub(at(arm)).normalize(), f = at(hand).sub(at(fore)).normalize(), w = at(hand);
    const palm = mid && index && little ? at(mid).sub(w).cross(at(index).sub(at(little))).multiplyScalar(sign).normalize() : null, crease = forward.clone().applyQuaternion(arm.getWorldQuaternion(new THREE.Quaternion()));
    crease.addScaledVector(a, -crease.dot(a)).normalize(); const way = f.clone().addScaledVector(a, -f.dot(a)), bend = a.angleTo(f) * 180 / Math.PI;
    return { up: Math.acos(-a.y) * 180 / Math.PI, bend, palm, off: bend > 1 ? crease.angleTo(way.normalize()) * 180 / Math.PI : 0 };
  };
}
const coaches = { Luna: undefined, 阿中: 'public/coaches/man.glb', 阿橘: 'public/coaches/orange.glb' }; // only Luna has finger bones, which say where a palm faces

for (const [name, path] of Object.entries(coaches)) test(`issue 2019: ${name}, 仙人掌: the elbow bends to its crease all the way up and down, and the palms come to face the front`, async () => {
  const model = await loadCharacter(path), look = ['Left', 'Right'].map((s) => [s, arms(model, s)]), pose = prepareStandingCoach(model), l = ALL_LESSONS.cactus;
  for (let t = 0; t <= l.duration; t += .25) { pose(t, 'cactus', l.motion(t)); model.updateMatrixWorld(true);
    for (const [side, now] of look) { const s = now(); if (s.bend > 50) assert.ok(s.off < 12, `${side} ${t} s: the elbow bends ${s.off.toFixed(0)}° beside its crease (0.20.23: 90°)`); } }
  pose(9, 'cactus', l.motion(9)); model.updateMatrixWorld(true);
  for (const [side, now] of look) { const s = now(); if (s.palm) assert.ok(s.palm.z > .85, `${side}: the palm faces the front (${s.palm.toArray().map((x) => x.toFixed(2))}; 0.20.23: outward)`); }
});

test('issue 2019: an arm raised past the shoulder turns out: the palm goes by the front, never by the back', async () => {
  const model = await loadCharacter(), look = { Left: arms(model, 'Left'), Right: arms(model, 'Right') }, pose = prepareStandingCoach(model);
  for (const id of ['alternate', 'reach', 'side']) { const l = ALL_LESSONS[id]; let front = 0;
    for (let t = 0; t <= l.duration; t += .1) { pose(t, id, l.motion(t)); model.updateMatrixWorld(true);
      for (const [side, now] of Object.entries(look)) { const s = now(); if (s.up < 100 || s.up > 165) continue; front = Math.max(front, s.palm.z); assert.ok(s.palm.z > -.45, `${id} ${side} ${t.toFixed(1)} s, arm ${s.up.toFixed(0)}°: the palm faces the back (${s.palm.z.toFixed(2)}; 0.20.23: -0.98)`); } }
    assert.ok(front > .8, `${id}: at some point the palm faces the front (${front.toFixed(2)})`);
  }
});

// The first try wrung her left arm into a knot half way up (the turn read as 280° instead of -80°): a width no pose test looks at.
test('issue 2019: the upper arm is not wrung on the way: never thinner than .6 of what it is hanging down', async () => {
  const model = await loadCharacter(), pose = prepareStandingCoach(model), v = new THREE.Vector3();
  const skins = []; model.traverse((o) => { if (o.isSkinnedMesh) skins.push(o); });
  /** Mean distance of the skin from the upper arm's bone, in slices 2 cm long from 3 cm past the shoulder to 5 cm before the elbow. */
  const widths = (side) => {
    const a = at(find(model, side + 'Arm')), b = at(find(model, side + 'ForeArm')), way = b.clone().sub(a), long = way.length(); way.normalize(); const n = Math.floor((long - .08) / .02), sum = new Array(n).fill(0), count = new Array(n).fill(0);
    for (const mesh of skins) { const names = mesh.skeleton.bones.map((x) => x.name), own = new Set(names.map((x, i) => (x === side + 'Arm' || x === side + 'ArmSlim' ? i : -1)).filter((i) => i >= 0)), { position, skinIndex, skinWeight } = mesh.geometry.attributes; if (!own.size) continue;
      for (let i = 0; i < position.count; i += 2) { let w = 0; for (let k = 0; k < 4; k++) if (own.has(skinIndex.getComponent(i, k))) w += skinWeight.getComponent(i, k); if (w < .8) continue;
        mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).sub(a); const t = v.dot(way), s = Math.floor((t - .03) / .02); if (s < 0 || s >= n) continue; sum[s] += v.addScaledVector(way, -t).length(); count[s]++; } }
    return sum.map((x, i) => (count[i] > 8 ? x / count[i] : null));
  };
  pose(0, 'cactus', ALL_LESSONS.cactus.motion(0)); model.updateMatrixWorld(true); const rest = { Left: widths('Left'), Right: widths('Right') };
  for (const id of ['cactus', 'alternate']) { const l = ALL_LESSONS[id]; for (let t = .5; t < l.duration; t += .5) { pose(t, id, l.motion(t)); model.updateMatrixWorld(true);
    for (const side of ['Left', 'Right']) widths(side).forEach((w, i) => { if (w && rest[side][i]) assert.ok(w > rest[side][i] * .6, `${id} ${side} ${t} s, ${3 + 2 * i} cm from the shoulder: ${(w * 100).toFixed(1)} cm, hanging ${(rest[side][i] * 100).toFixed(1)}`); }); } }
});
