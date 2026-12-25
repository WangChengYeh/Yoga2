// Luna in every lesson pose: a torn or folded surface shows as mesh edges
// drawn out. The person, 2026-12-12: 「腋下 破圖」 then 「Luna 要擺出各種瑜伽姿勢都要漂亮」.
// Before the armpit fix (PR 191) the top's side edge stood out like a fin in
// the star pose and its longest edge grew 7.6 cm; after it, 3.5 cm. Bending
// itself grows an edge 4.9 cm at most (side bend), so 6 cm is the limit.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadCharacter } from './helpers/character.js';
import { poseFrames } from './helpers/pose-frames.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { ALL_LESSONS } from '../src/coach/lesson/course.js';

const LIMIT = 0.06;

// All of her: the body, the clothes, the face, the hair. Only an edge whose two ends follow different bones can be drawn out, so the others are not measured.
function stretchOf(model) {
  const parts = []; model.traverse((mesh) => { if (!mesh.isSkinnedMesh) return;
    const { index, attributes: { position, skinIndex, skinWeight } } = mesh.geometry, count = position.count, seen = new Set(), edges = [];
    const alike = (a, b) => { const by = new Map(); for (const [i, way] of [[a, 1], [b, -1]]) for (let k = 0; k < 4; k++) { const bone = skinIndex.getComponent(i, k); by.set(bone, (by.get(bone) || 0) + way * skinWeight.getComponent(i, k)); } let off = 0; for (const d of by.values()) off += Math.abs(d); return off < .02; };
    for (let t = 0; t < index.count; t += 3) for (let k = 0; k < 3; k++) { const a = index.getX(t + k), b = index.getX(t + (k + 1) % 3), e = a < b ? a * count + b : b * count + a; if (seen.has(e)) continue; seen.add(e); if (!alike(a, b)) edges.push(a, b); }
    if (edges.length) parts.push({ mesh, edges, used: [...new Set(edges)], at: new Float32Array(count * 3) }); });
  const v = new THREE.Vector3(), lengths = () => { model.updateMatrixWorld(true);
    return parts.map(({ mesh, edges, used, at }) => { for (const i of used) mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).toArray(at, i * 3);
      const out = new Float32Array(edges.length / 2); for (let e = 0; e < out.length; e++) { const a = edges[e * 2] * 3, b = edges[e * 2 + 1] * 3; out[e] = Math.hypot(at[a] - at[b], at[a + 1] - at[b + 1], at[a + 2] - at[b + 2]); } return out; }); };
  const rest = lengths(); return { edges: parts.reduce((n, p) => n + p.edges.length / 2, 0), most: () => { let most = 0; lengths().forEach((now, n) => now.forEach((long, e) => { most = Math.max(most, long - rest[n][e]); })); return most; } };
}

test('Luna: no mesh edge is drawn out more than 6 cm in any lesson pose', async () => {
  const model = await loadCharacter(), pose = prepareStandingCoach(model); pose(0); const stretch = stretchOf(model), worst = [];
  assert.ok(stretch.edges > 20000, `the whole body is measured, not a part of the face: ${stretch.edges} edges`);
  for (const { id, name, time } of poseFrames(ALL_LESSONS)) { pose(time, id); const most = stretch.most(); if (most > LIMIT) worst.push(`${name} (${id}) ${time}s: ${(most * 100).toFixed(1)} cm`); }
  assert.deepEqual(worst, [], 'mesh drawn out (torn) in these poses');
});
test('issue 2434: one point of her body that follows the wrong bone is found', async () => {
  const model = await loadCharacter(), pose = prepareStandingCoach(model); let body; model.traverse((o) => { if (o.isSkinnedMesh && !body) body = o; });
  const { position, skinIndex, skinWeight } = body.geometry.attributes, bones = body.skeleton.bones, bone = (name) => bones.findIndex((b) => b.name.endsWith(name));
  let hip = -1, top = 0, slot = 0; for (let i = 0; i < position.count; i++) for (let k = 0; k < 4; k++) if (bones[skinIndex.getComponent(i, k)].name.endsWith('Hips') && skinWeight.getComponent(i, k) > top) { top = skinWeight.getComponent(i, k); hip = i; slot = k; }
  assert.ok(top > .5); pose(0); const stretch = stretchOf(model); skinIndex.setComponent(hip, slot, bone('LeftHand')); pose(8, 'reach'); assert.ok(stretch.most() > LIMIT);
});
