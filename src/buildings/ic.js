// IC設計龍頭 on the town map, by gkmike: a curved-glass IC design HQ — segmented blue-green
// facade with horizontal mullions, taller slab tower on the right, low annex on the left,
// entrance canopy, a generic IC sign block, lawn and trees. No company name or logo.
import * as THREE from 'three';
import { flat, B, roof, W, D } from './kit.js?v=0.19.14';

// Facade panel centres on the convex arc (centre z largest = closest to the street).
export const FACADE_ARC = Object.freeze(Array.from({ length: 9 }, (_, i) => {
  const a = (i / 8 - .5) * 1.25, R = 3.9;
  return Object.freeze({ a, x: Math.sin(a) * R - .35, z: (Math.cos(a) - 1) * R + .8 });
}));

export default function ic(paint) {
  const g = new THREE.Group(), k = roof(paint);
  g.add(flat(paint, 0x7ab86a, W, D, 0, .006, 0));                        // lawn lot
  k.add(0xd8dee2, B(W * .92, .04, 1.1, 0, .02, D / 2 - .55));            // forecourt
  // Curved facade: CONVEX arc bulging toward the street (+z), like the photo — the
  // centre panel is nearest the viewer and the ends recede. Each panel is tangent to
  // the arc (rotation.y = a, its outward normal (sin a, cos a)); -a would angle every
  // panel the wrong way and read as concave. FACADE_ARC is exported for the test.
  for (const { a, x, z } of FACADE_ARC) {
    k.add(Math.round(a * 10) % 2 ? 0x7fc4de : 0xa8dcec, B(.68, 3.1, .3, x, 1.55, z, 0, a, 0));
    for (let f = 0; f < 6; f++) k.add(0x3a4a58, B(.72, .07, .34, x, .35 + f * .52, z, 0, a, 0));
    k.add(0x3a4a58, B(.72, .22, 1.5, x, 3.22, z - .55, 0, a, 0));         // roof follows the arc
  }
  // Taller slab tower on the right.
  k.add(0x9fd4ea, B(1.5, 4.3, 1.7, 2.35, 2.15, -.55));
  for (let f = 0; f < 8; f++) k.add(0x3a4a58, B(1.54, .07, 1.74, 2.35, .35 + f * .52, -.55));
  k.add(0x3a4a58, B(1.7, .2, 1.9, 2.35, 4.4, -.55));
  // Low annex on the left.
  k.add(0x8fcbe2, B(1.9, 1.5, 1.5, -2.7, .75, -.5));
  for (let f = 0; f < 3; f++) k.add(0x3a4a58, B(1.94, .07, 1.54, -2.7, .35 + f * .5, -.5));
  // Entrance canopy + doors at the front middle.
  k.add(0x3a4a58, B(1.9, .14, .8, -.35, 1.15, 1.3));
  k.add(0x1c3848, B(1.1, 1.05, .12, -.35, .53, .98));
  // Generic IC sign block on the lawn (amber plate, no company name).
  k.add(0xeef2f5, B(1.35, .62, .3, 1.75, .34, 1.85, 0, -.3, 0));
  k.add(0xf5a800, B(.95, .34, .34, 1.75, .36, 1.85, 0, -.3, 0));
  // Trees and a little train track hint in front.
  for (const [x, z] of [[-3.1, 1.6], [-1.9, 2.1], [3.1, 1.4], [2.9, -.2]]) {
    k.add(0x5a4230, new THREE.CylinderGeometry(.07, .1, .55, 7).translate(x, .28, z));
    k.add(0x3e8a4a, new THREE.SphereGeometry(.42, 10, 8).translate(x, .95, z));
  }
  for (const s of [-1, 1]) k.add(0xd8e4ec, B(.07, .06, 1.6, s * .34, .05, 2.35));
  for (let i = 0; i < 4; i++) k.add(0x4a3a2a, B(.95, .04, .22, 0, .03, 1.75 + i * .42));
  k.into(g);
  return { group: g, sign: 4.9, top: 5.1, doorZ: D / 2 - .3, doorH: 2 };
}
