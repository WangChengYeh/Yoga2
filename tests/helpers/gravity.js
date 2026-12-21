// 地心引力檢查 (the person, 2026-12-21: 「SOP 要做地心引力檢查！」, issue 1496): a pose a real body can hold.
// Her weight (rig.js BODY_MASS, the same table the rig keeps over her contacts) must fall over what she stands on:
// the parts touching the floor (within TOUCH), seen from above, widened by EDGE for the foot and hand size; and
// something must touch the floor, nothing below it.
import * as THREE from 'three';
import { position } from './character.js';
import { BODY_MASS as MASS } from '../../src/coach/lesson/rig.js';

export const TOUCH = .045, EDGE = .06;
// What can bear weight, and how far the flesh under its joint reaches down.
const CONTACT = { LeftHand: .025, RightHand: .025, LeftHandMiddle1: .015, RightHandMiddle1: .015, LeftLeg: .05, RightLeg: .05,
  LeftFoot: .06, RightFoot: .06, LeftToeBase: .02, RightToeBase: .02, Hips: .1, Spine2: .11, Head: .1 };

export function gravity(model, floor) {
  let total = 0; const com = new THREE.Vector3();
  for (const [a, b, m] of MASS) { const p = position(model, a); if (b) p.add(position(model, b)).multiplyScalar(.5); com.addScaledVector(p, m); total += m; }
  com.multiplyScalar(1 / total);
  const lows = Object.entries(CONTACT).map(([b, r]) => { const p = position(model, b); return { b, p, h: p.y - r - floor }; });
  const lowest = Math.min(...lows.map((l) => l.h)), touching = lows.filter((l) => l.h < TOUCH);
  // Distance from the weight, seen from above, to the hull of the touching parts (0 inside).
  const pts = touching.map((l) => [l.p.x, l.p.z]);
  const hull = convex(pts), q = [com.x, com.z];
  const out = hull.length < 3 ? Math.min(...hull.map((p, i) => segment(q, p, hull[(i + 1) % hull.length]))) : inside(q, hull) ? 0 : Math.min(...hull.map((p, i) => segment(q, p, hull[(i + 1) % hull.length])));
  return { com, lowest, touching: touching.map((l) => l.b), off: out };
}
function convex(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]); if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [], upper = [];
  for (const x of p) { while (lower.length > 1 && cross(lower.at(-2), lower.at(-1), x) <= 0) lower.pop(); lower.push(x); }
  for (const x of p.reverse()) { while (upper.length > 1 && cross(upper.at(-2), upper.at(-1), x) <= 0) upper.pop(); upper.push(x); }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}
function inside(q, h) { let sign = 0; for (let i = 0; i < h.length; i++) { const a = h[i], b = h[(i + 1) % h.length], c = (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]); if (c !== 0) { if (sign && Math.sign(c) !== sign) return false; sign = Math.sign(c); } } return true; }
function segment(q, a, b) { const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dz) / l)) : 0; return Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dz); }
