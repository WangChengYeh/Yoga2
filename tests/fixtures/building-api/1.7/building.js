import * as THREE from 'three';
import { box, flat, pane, door, windowsOn, V, UP, B, rod, roof, hip, rand, seedRand, W, D, windowsRound } from './kit.js?v=0.17.100';

export default function apiExample(paint) {
  const g = new THREE.Group(), h = 2.6; seedRand(7);
  g.add(box(paint, 0xf1e7d3, W - .4, h, D - .6, 0, h / 2, -.3), flat(paint, 0xb5763f, W, 1, 0, .02, D / 2 - .5), pane(paint, 0x9fc7de, .6, .6, 0, 2.2, D / 2 - .58), door(paint, 1.4, 1.6));
  windowsOn(paint, g, 1.5, [-1.5, 1.5], D / 2 - .588); windowsRound(paint, g, { w: W - .4, d: D - .6, z: -.3, y: 1.4, frame: 0xfaf6ee, glass: 0x9fd0e6, box: 0xb5523c, blooms: 0xff5f6d, sides: 1, back: 2, size: [.6, .7] });
  const k = roof(paint);
  hip(k, { a: W / 2 + .05, b: D / 2 - .05, y0: h, y1: h + 1.1, k: .2, z: -.3, rows: 4, tile: 0x2f7f8f, ridge: 0x1d5562, eave: 0xf6e9c8 });
  k.add(0xf2c14e, new THREE.SphereGeometry(.22, 14, 10).translate(0, h + 1.3, -.3), rod(V(0, h + 1, -.3), V(0, h + 1.2, -.3), .05), B(W - .2, .1, .08, 0, h - .12, D / 2 - .56));
  for (let i = 0; i < 3; i++) k.add(0x5f9a5a, new THREE.SphereGeometry(.1 + rand() * .1, 8, 6).translate(i - 1, .2, D / 2 - .4).applyQuaternion(new THREE.Quaternion().setFromAxisAngle(UP, .1)));
  k.into(g);
  return { group: g, sign: 2.36, top: h + 1.75, doorX: 0, doorZ: D / 2 - .6, doorH: 1.75 };
}
