// 看不看得到 (docs/MODULES.md「一件事一套邏輯」, issue 907): is something in the way? The one answer for everybody who asks: the
// town's close shot, the lesson's spot after a show, a tap on a kitten, the taxi or its stop. There were four, and each
// left out something else (a cat before her legs was not seen by the one that only looked at her chest).
import * as THREE from 'three';

/** Points of her standing: across, up (m): her eyes, chest, arms and feet. (way-back.js asks for the same ones.) */
export const HER = Object.freeze([[0, 1.5], [0, .9], [-.35, 1.1], [.35, 1.1], [-.15, .15], [.15, .15]]);
const ray = Object.assign(new THREE.Raycaster(), { camera: new THREE.PerspectiveCamera() }) /* three.js's own needs one */, way = new THREE.Vector3(), at = new THREE.Vector3(), side = new THREE.Vector3();
// Light that is only added, and what is all but transparent, hides nothing.
const hides = o => { const m = [o.material].flat()[0]; return Boolean(m && m.visible && m.blending !== THREE.AdditiveBlending && !(m.transparent && m.opacity < .03)); };

/** Everything in a place that can hide something, as it stands now. */
export function solids(place) {
  const solid = []; place.updateMatrixWorld(true);
  place.traverseVisible(o => { if (o.isMesh && hides(o)) solid.push(o); });
  return solid;
}
// A big mesh is asked a stretch of its triangles at a time (issue 1969: 沙灘排球's sand has 832 000 of them, and three.js tries each one:
// 0.13 s a ray on the phone, the show stood still a second at its end). Each STRETCH, in the file's own order, has its box, made the first
// time the mesh is asked; only the stretches whose box the line goes through are given to three.js, so the answer is the same.
const STRETCH = 256, BIG = 4 * STRETCH, known = new WeakMap(), back = new THREE.Matrix4(), a = new THREE.Vector3(), b = new THREE.Vector3();
function stretches(g) {
  const { index } = g, pos = g.attributes.position, count = (index || pos).count, was = known.get(g);
  if (was && was.pos === pos && was.index === index && was.pv === pos.version && was.iv === index?.version && was.count === count) return was.boxes;
  const step = STRETCH * 3, raw = pos.isInterleavedBufferAttribute || pos.normalized || pos.itemSize !== 3 || pos.array.constructor !== Float32Array ? null : pos.array, boxes = new Float64Array(Math.ceil(count / step) * 6);
  for (let n = 0, at = 0; at < count; n += 6, at += step) {
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let k = at, end = Math.min(count, at + step); k < end; k++) { const i = index ? index.array[k] : k; let x, y, z; if (raw) { x = raw[3 * i]; y = raw[3 * i + 1]; z = raw[3 * i + 2]; } else { x = pos.getX(i); y = pos.getY(i); z = pos.getZ(i); } if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    const room = 1e-5 * (1 + Math.max(Math.abs(x0), Math.abs(y0), Math.abs(z0), Math.abs(x1), Math.abs(y1), Math.abs(z1))); // a line along its very edge
    boxes.set([x0 - room, y0 - room, z0 - room, x1 + room, y1 + room, z1 + room], n);
  }
  known.set(g, { pos, index, pv: pos.version, iv: index?.version, count, boxes }); return boxes;
}
/** Only a plain mesh that stands as its file has it: a posed, a many-times drawn or a partly drawn one is three.js's alone. */
const inStretches = o => { const g = o.geometry, pos = g?.attributes.position, r = g?.drawRange; return Boolean(pos && o.raycast === THREE.Mesh.prototype.raycast && !o.isSkinnedMesh && !o.isInstancedMesh && !o.isBatchedMesh && !Array.isArray(o.material) && !g.morphAttributes.position && r.start === 0 && r.count === Infinity && (g.index || pos).count >= BIG * 3 && o.matrixWorld.determinant()); };
/** The boxes of a place's big meshes, made while its curtain is down, not at the first line asked in a show. */
export function learnPlace(place) { for (const o of solids(place)) if (inStretches(o)) stretches(o.geometry); }
const hits = [];
/** Does the ray meet this one object (not what is in it) in something that hides? */
function meets(o) {
  hits.length = 0; if (!inStretches(o)) { o.raycast(ray, hits); return hits.length > 0; }
  const boxes = stretches(o.geometry), r = o.geometry.drawRange; back.copy(o.matrixWorld).invert();
  a.copy(ray.ray.origin).applyMatrix4(back); b.copy(ray.ray.direction).multiplyScalar(ray.far).add(ray.ray.origin).applyMatrix4(back).sub(a);
  try {
    for (let n = 0; n < boxes.length; n += 6) {
      let from = 0, to = 1;
      for (let k = 0; k < 3 && from <= to; k++) {
        const at = a.getComponent(k), go = b.getComponent(k), lo = boxes[n + k], hi = boxes[n + 3 + k];
        if (Math.abs(go) < 1e-12) { if (at < lo || at > hi) from = 2; continue; }
        const p = (lo - at) / go, q = (hi - at) / go; from = Math.max(from, Math.min(p, q)); to = Math.min(to, Math.max(p, q));
      }
      if (from > to) continue;
      r.start = n / 6 * STRETCH * 3; r.count = STRETCH * 3; o.raycast(ray, hits); if (hits.length) return true;
    }
  } finally { r.start = 0; r.count = Infinity; }
  return false;
}
/** Nothing of things (and all in them) between from and to? short: what is so near to `to` belongs to it (m). skip: an object that is never in its own way.
 *  deep: false when things is already a flat list of meshes (each looked at alone, not what is in it: issue 1868, the pet's seat). */
export function lineIsClear(from, to, things, { short = 0, skip = null, deep = true } = {}) {
  const far = from.distanceTo(to); ray.set(from, way.subVectors(to, from).normalize()); ray.near = .02; ray.far = Math.max(.03, far - short);
  // A Sprite hides nothing and is not asked (its raycast needs a camera: without one three.js threw, 147 times through 夜市格鬥's
  // glows on Android, 0.19.136 full test); nor is anything that is hidden itself, in something hidden, or in what is skipped.
  const shown = o => { for (let p = o; p; p = p.parent) if (!p.visible || (skip && p === skip)) return false; return true; };
  const inWay = o => (o.layers.test(ray.layers) && !o.isSprite && !o.isLOD && hides(o) && shown(o) && meets(o)) || (deep && o.children.some(inWay));
  return !things.some(inWay);
}
/** Is all of her to be seen from there? her: { x, z }, where she stands; place: its group, or its solids() when asked more than once. */
export function seesHer(from, her, place) {
  const things = Array.isArray(place) ? place : solids(place); side.set(from.z - her.z, 0, her.x - from.x).normalize();
  return HER.every(([x, y]) => lineIsClear(from, at.set(her.x + side.x * x, y, her.z + side.z * x), things, { short: .3 }));
}
