// Body Lab export guard for previously missed transitions (#2949).
// Same strict triangle crossings, first-corner skin labels and 0.05 mm
// tolerance as the leg-release trial at 8111913a. Tangency is allowed.
import assert from 'node:assert/strict';
import { Ray, Vector3 } from 'three';
import { loadCharacter } from '../../../../tests/helpers/character.js';
import { bentCoach } from '../../../../tests/helpers/bent-body.js';

const model = await loadCharacter(process.argv[2]);
const coach = bentCoach(model);
coach.stand();
let mesh;
model.traverse((o) => {
  if (o.isSkinnedMesh && o.material.name === 'Body') mesh = o;
});
const {
  index,
  attributes: { position, skinWeight, skinIndex },
} = mesh.geometry;
const points = Array.from({ length: position.count }, () => new Vector3());
const parts = points.map((_, i) => {
  let j = 0;
  for (let k = 1; k < 4; k++) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, j)) j = k;
  return mesh.skeleton.bones[skinIndex.getComponent(i, j)].name;
});
const faces = [];
for (let i = 0; i < index.count; i += 3) {
  const ids = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
  const part = parts[ids[0]];
  faces.push({
    ids,
    part,
    p: ids.map((j) => points[j]),
    normal: new Vector3(),
    hand: part.includes('Hand'),
    leg: part.includes('Leg'),
    foot: /Foot|Toe/.test(part),
  });
}
for (const side of ['Left', 'Right'])
  for (const kind of ['leg', 'hand', 'foot'])
    assert.ok(
      faces.some((f) => f[kind] && f.part.startsWith(side)),
      side + ' ' + kind,
    );
const ray = new Ray(),
  hit = new Vector3(),
  tmp = new Vector3();
function crosses(f, g) {
  for (let j = 0; j < 3; j++) {
    const a = f.p[j],
      b = f.p[(j + 1) % 3];
    const d = tmp.subVectors(a, g.p[0]).dot(g.normal),
      e = tmp.subVectors(b, g.p[0]).dot(g.normal);
    if (Math.min(d, e) > -0.05 || Math.max(d, e) < 0.05) continue;
    ray.origin.copy(a);
    ray.direction.subVectors(b, a).normalize();
    if (
      ray.intersectTriangle(...g.p, false, hit) &&
      hit.distanceTo(a) > 0.05 &&
      hit.distanceTo(a) < a.distanceTo(b) - 0.05
    )
      return true;
  }
  return false;
}
const results = [];
function sample(lesson, t, side) {
  coach.hold(lesson, t);
  const knee = side && coach.joint(side + 'Leg');
  for (const [i, p] of points.entries()) {
    mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld).multiplyScalar(1000);
    if (!Number.isFinite(p.lengthSq())) throw Error('Invalid posed point');
  }
  const grid = new Map();
  let kneePairs = 0,
    footPairs = 0,
    handPairs = 0;
  for (const f of faces) {
    if (!knee && !f.hand && !f.leg) continue;
    const [a, b, c] = f.p;
    f.normal.subVectors(b, a).cross(tmp.subVectors(c, a)).normalize();
    for (const k of ['x', 'y', 'z']) {
      f[k] = Math.min(a[k], b[k], c[k]);
      f[k + '1'] = Math.max(a[k], b[k], c[k]);
    }
    for (let x = Math.floor(f.x / 20); x <= Math.floor(f.x1 / 20); x++)
      for (let y = Math.floor(f.y / 20); y <= Math.floor(f.y1 / 20); y++)
        for (let z = Math.floor(f.z / 20); z <= Math.floor(f.z1 / 20); z++) {
          const key = x * 1e6 + y * 1000 + z;
          if (!grid.has(key)) grid.set(key, []);
          const cell = grid.get(key);
          for (const g of cell) {
            if (!(g.leg || f.leg)) continue;
            if (!knee && !(f.hand || g.hand)) continue;
            if (f.x > g.x1 || g.x > f.x1 || f.y > g.y1 || g.y > f.y1 || f.z > g.z1 || g.z > f.z1) continue;
            if (Math.max(f.x, g.x) < x * 20 || Math.max(f.y, g.y) < y * 20 || Math.max(f.z, g.z) < z * 20)
              continue;
            if (f.ids.some((i) => g.ids.includes(i))) continue;
            if (!(crosses(f, g) || crosses(g, f))) continue;
            if (knee) {
              if (
                ((f.leg && f.part.startsWith(side)) || (g.leg && g.part.startsWith(side))) &&
                hit.distanceTo(knee) < 150
              )
                kneePairs++;
              if (f.foot || g.foot) footPairs++;
            } else handPairs++;
          }
          cell.push(f);
        }
  }
  results.push({ lesson, t, side, kneePairs, footPairs, handPairs });
}
// Intervals are half-open integer ticks. Playback never uses these times.
for (const [lo, hi, side] of [
  [85, 141, 'Right'],
  [620, 665, 'Right'],
  [705, 761, 'Left'],
  [1240, 1285, 'Left'],
])
  for (let i = lo; i < hi; i++) sample('y1-tree', i / 20, side);
for (const [lesson, lo, hi] of [
  ['y1-fold', 90, 140],
  ['y1-fold', 340, 386],
  ['y1-triangle', 45, 95],
  ['y1-triangle', 350, 410],
])
  for (let i = lo; i < hi; i++) sample(lesson, i / 10, null);
console.log(JSON.stringify(results));
assert.equal(results.length, 408);
const failed = results.filter((r) => r.kneePairs || r.footPairs || r.handPairs);
assert.equal(failed.length, 0, JSON.stringify(failed.slice(0, 8)));
