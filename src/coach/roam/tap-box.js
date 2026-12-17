// Is something of the town under the finger? It is a box in the world (its eight corners): on the box's outline on the
// screen or within a finger of it, and not behind a house. The taxi (car-cameras.js) and the taxi stops (taxi-stops.js) ask here.
import * as THREE from 'three';

const MARGIN = 8, REACH = 40; // round it, and at least this wide, in pixels
const v = new THREE.Vector3(), ray = new THREE.Raycaster(), size = new THREE.Vector2();
/** x, y: the tap, −1…1 across and up. corner(i, v): puts its corner i (0…7) in v. middle: what the way to it is measured to.
 *  near: how far before the middle a thing already belongs to it. itself: its own Object3D among the blockers. */
export function tapped({ camera, x, y, high, corner, middle, near = 0, blockers = [], itself = null }) {
  const wide = high * camera.aspect, box = new THREE.Box2();
  for (let i = 0; i < 8; i++) { corner(i, v); v.project(camera); if (v.z > 1 || v.z < -1) return false; box.expandByPoint({ x: v.x * wide / 2, y: v.y * high / 2 }); }
  if (box.expandByScalar(MARGIN).getSize(size).x < REACH) box.expandByScalar(REACH / 2);
  if (!box.containsPoint({ x: x * wide / 2, y: y * high / 2 })) return false;
  const far = middle.distanceTo(camera.position);
  ray.set(camera.position, v.copy(middle).sub(camera.position).normalize()); ray.near = .02; ray.far = Math.max(.03, far - near);
  return !ray.intersectObjects(blockers, true).some(h => { for (let o = h.object; o; o = o.parent) if (!o.visible || (itself && o === itself)) return false; return true; });
}
