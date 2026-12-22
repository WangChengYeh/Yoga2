// 看不看得到 (docs/MODULES.md「一件事一套邏輯」, issue 907): is something in the way? The one answer for everybody who asks: the
// town's close shot, the lesson's spot after a show, a tap on a kitten, the taxi or its stop. There were four, and each
// left out something else (a cat before her legs was not seen by the one that only looked at her chest).
import * as THREE from 'three';

/** Points of her standing: across, up (m): her eyes, chest, arms and feet. (way-back.js asks for the same ones.) */
export const HER = Object.freeze([[0, 1.5], [0, .9], [-.35, 1.1], [.35, 1.1], [-.15, .15], [.15, .15]]);
const ray = Object.assign(new THREE.Raycaster(), { camera: new THREE.PerspectiveCamera() }), way = new THREE.Vector3(), at = new THREE.Vector3(), side = new THREE.Vector3();
// Light that is only added, and what is all but transparent, hides nothing.
const hides = o => { const m = [o.material].flat()[0]; return Boolean(m && m.visible && m.blending !== THREE.AdditiveBlending && !(m.transparent && m.opacity < .03)); };

/** Everything in a place that can hide something, as it stands now. */
export function solids(place) {
  const solid = []; place.updateMatrixWorld(true);
  place.traverseVisible(o => { if (o.isMesh && hides(o)) solid.push(o); });
  return solid;
}
/** Nothing of things (and all in them) between from and to? short: what is so near to `to` belongs to it (m). skip: an object that is never in its own way.
 *  deep: false when things is already a flat list of meshes (each looked at alone, not what is in it: issue 1868, the pet's seat). */
export function lineIsClear(from, to, things, { short = 0, skip = null, deep = true } = {}) {
  const far = from.distanceTo(to); ray.set(from, way.subVectors(to, from).normalize()); ray.near = .02; ray.far = Math.max(.03, far - short);
  // A Sprite's raycast needs ray.camera (it faces the camera): without one three.js read camera.matrixWorld of null and threw,
  // 147 times through 夜市格鬥's glows on Android (0.19.136 full test). The ray keeps a camera of its own (#1753: no walk over
  // the whole tree and no new list each call; the pets ask every frame), and a sprite it meets hides nothing.
  return !ray.intersectObjects(things, deep).some(h => { if (h.object.isSprite || !hides(h.object)) return false; for (let o = h.object; o; o = o.parent) if (!o.visible || (skip && o === skip)) return false; return true; });
}
/** Is all of her to be seen from there? her: { x, z }, where she stands; place: its group, or its solids() when asked more than once. */
export function seesHer(from, her, place) {
  const things = Array.isArray(place) ? place : solids(place); side.set(from.z - her.z, 0, her.x - from.x).normalize();
  return HER.every(([x, y]) => lineIsClear(from, at.set(her.x + side.x * x, y, her.z + side.z * x), things, { short: .3 }));
}
