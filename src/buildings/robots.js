// 機器人訓練館: a white workshop; on its roof a robot's head looks over the town, an egg between its two hands.
import * as THREE from 'three';
import { box, windowsOn, V, B, rod, roof, W, D, windowsRound } from './kit.js?v=0.19.123';

export default function robots(paint) {
  const g = new THREE.Group(), h = 2.6, z = -.3;
  g.add(box(paint, 0xeef2f4, W - .4, h, D - .6, 0, h / 2, z)); windowsRound(paint, g, { w: W - .4, d: D - .6, z, frame: 0x2d9aa8, box: 0x2d9aa8, blooms: 0xffd23e });                     // walls
  g.add(box(paint, 0x2d9aa8, W - .36, .34, D - .56, 0, .17, z));                  // a band at the foot
  windowsOn(paint, g, 1.5, [-1.5, 1.5], D / 2 - .588);
  const k = roof(paint), top = h + .16;
  k.add(0xd5dde2, B(W - .1, .16, D - .3, 0, h + .08, z));
  k.add(0x2d9aa8, B(W - .1, .22, .1, 0, top + .08, z + (D - .3) / 2), B(W - .1, .22, .1, 0, top + .08, z - (D - .3) / 2), B(.1, .22, D - .3, (W - .1) / 2, top + .08, z), B(.1, .22, D - .3, -(W - .1) / 2, top + .08, z));
  // The head: white, a dark face with two bright eyes, ears and an aerial.
  k.add(0xfafcfd, B(1.5, 1, 1.1, 0, top + .72, z - .3)); k.add(0x9fb2bd, new THREE.CylinderGeometry(.3, .36, .24, 12).translate(0, top + .12, z - .3));
  k.add(0x22343d, B(1.26, .66, .08, 0, top + .74, z + .27));
  k.add(0x2d9aa8, ...[-1, 1].map(s => new THREE.CylinderGeometry(.2, .2, .16, 12).rotateZ(Math.PI / 2).translate(s * .82, top + .74, z - .3)));
  k.add(0x9fb2bd, rod(V(0, top + 1.2, z - .3), V(0, top + 1.5, z - .3), .03)); k.add(0xf26b4e, new THREE.SphereGeometry(.1, 10, 8).translate(0, top + 1.55, z - .3));
  // Two arms up from the roof, and the egg they hold.
  for (const s of [-1, 1]) { k.add(0x9fb2bd, rod(V(s * 1.35, top, z + .5), V(s * 1.2, top + .42, z + .75), .07), rod(V(s * 1.2, top + .42, z + .75), V(s * .36, top + .34, z + .95), .06)); k.add(0x2d9aa8, new THREE.SphereGeometry(.11, 10, 8).translate(s * 1.2, top + .42, z + .75), B(.08, .26, .2, s * .27, top + .33, z + .95)); }
  k.add(0xf6e3c5, new THREE.SphereGeometry(.2, 12, 10).scale(1, 1.3, 1).translate(0, top + .33, z + .95));
  k.into(g);
  for (const s of [-1, 1]) { const eye = new THREE.Mesh(new THREE.CircleGeometry(.15, 16), paint(0x7ff0ea, { emissive: 0x49e0d8 })); eye.position.set(s * .3, top + .76, z + .315); g.add(eye); }
  return { group: g, sign: 2.36, top: top + 1.65, doorZ: D / 2 - .6, doorH: 1.75 };
}
