// 哲學課堂 on the town map: a small Greek temple of white marble: three steps, six columns along the front, a pediment over them,
// a dark doorway inside the colonnade, a terracotta roof. Pieces of one colour are one mesh (kit roof().add).
import * as THREE from 'three';
import { B, roof, W, D } from './kit.js?v=0.19.121';

export default function philosophyClass(paint) {
  const g = new THREE.Group(), k = roof(paint), marble = 0xf1ece0, shade = 0xd9d2c2, h = 2.4, front = D / 2 - .4, y0 = .42;
  for (let i = 0; i < 3; i++) k.add(i % 2 ? shade : marble, B(W + .2 - i * .3, .14, D - .2 - i * .3, 0, .07 + i * .14, -.1)); // the steps
  k.add(marble, B(W - 1, h, D - 1.6, 0, y0 + h / 2, -.6)); // the hall inside
  k.add(0x2d2620, B(1.0, 1.8, .05, 0, y0 + .9, front - 1.18)); // the doorway
  for (let i = 0; i < 6; i++) {
    const x = -W / 2 + .45 + i * (W - .9) / 5;
    k.add(marble, new THREE.CylinderGeometry(.13, .15, h, 16).translate(x, y0 + h / 2, front - .3));
    k.add(shade, B(.36, .08, .36, x, y0 + .04, front - .3), B(.38, .1, .38, x, y0 + h - .05, front - .3)); // base and capital
  }
  k.add(marble, B(W - .2, .32, D - .6, 0, y0 + h + .16, -.3)); // the beam over the columns
  for (let i = 0; i < 12; i++) k.add(shade, B(.12, .2, .02, -W / 2 + .3 + i * (W - .6) / 11, y0 + h + .16, front + .01)); // triglyphs
  const rise = .7, tri = new THREE.Shape([new THREE.Vector2(-W / 2 + .1, 0), new THREE.Vector2(W / 2 - .1, 0), new THREE.Vector2(0, rise)]);
  k.add(marble, new THREE.ExtrudeGeometry(tri, { depth: D - .6, bevelEnabled: false }).translate(0, y0 + h + .32, -.3 - (D - .6) / 2)); // the pediment
  for (const s of [1, -1]) k.add(0xb86a4a, B(Math.hypot(W / 2, rise) + .1, .06, D - .5, 0, 0, 0, 0, 0, -s * Math.atan2(rise, W / 2)).translate(s * W / 4, y0 + h + .32 + rise / 2 + .03, -.3)); // terracotta roof
  k.into(g);
  return { group: g, sign: 2.0, top: y0 + h + .32 + rise + .2, doorZ: front + .05, doorH: 1.8 };
}
