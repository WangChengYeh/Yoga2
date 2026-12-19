// Cosplay 館 on the town map: a small theatre, rose walls between white columns, a striped awning, masks of two colours
// over the door and a row of bulbs.
import * as THREE from 'three';
import { box, flat, B, roof, W, D, windowsRound } from './kit.js?v=0.18.116';

export default function cosplay(paint) {
  const g = new THREE.Group(), h = 2.9, z = D / 2 - .5, k = roof(paint);
  g.add(box(paint, 0xe6a3ae, W - .4, h, D - .6, 0, h / 2, -.2)); windowsRound(paint, g, { w: W - .4, d: D - .6, z: -.2, y: 1.65, box: 0xf7e3c8, blooms: 0xb784e8 });
  for (const x of [-1.9, -1.0, 1.0, 1.9]) k.add(0xfdf6ee, new THREE.CylinderGeometry(.09, .11, h - .1, 10).translate(x, h / 2, z + .05));
  k.add(0xfdf6ee, B(W - .1, .2, D - .3, 0, h + .05, -.2), B(W - .7, .12, .3, 0, h + .62, z - .1));
  k.add(0xb84a62, B(W - .6, .5, D - .9, 0, h + .36, -.25));
  // The gable of a theatre: a half round with a gold rim.
  k.add(0xfdf6ee, new THREE.CylinderGeometry(1.05, 1.05, .2, 24, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).translate(0, h + .66, z - .1));
  k.add(0xd8a540, new THREE.TorusGeometry(1.05, .05, 8, 24, Math.PI).translate(0, h + .66, z));
  // Two masks, one light and one dark, with eyes and a smile.
  for (const [x, c, e] of [[-.36, 0xffffff, 0x3a2a30], [.36, 0x3a2a30, 0xffffff]]) {
    k.add(c, new THREE.SphereGeometry(.28, 14, 10).scale(1, 1.15, .3).translate(x, h + 1.12, z + .05));
    k.add(e, ...[-.1, .1].map(d => new THREE.SphereGeometry(.045, 8, 6).translate(x + d, h + 1.18, z + .13)), new THREE.TorusGeometry(.11, .02, 6, 12, Math.PI).rotateZ(Math.PI).translate(x, h + 1.05, z + .14));
  }
  // The awning's stripes over the two windows, the windows, the bulbs.
  for (const s of [-1, 1]) {
    k.add(0xfff3d0, B(.72, 1.1, .03, s * 1.45, 1.25, z + .11)); k.add(0xb84a62, B(.1, 1.0, .02, s * 1.2, 1.25, z + .135), B(.1, 1.0, .02, s * 1.7, 1.25, z + .135));
    for (let i = 0; i < 4; i++) k.add(i % 2 ? 0xffffff : 0xb84a62, B(.21, .05, .5, s * 1.45 - .315 + i * .21, 2.0, z + .3, .45));
  }
  k.into(g);
  for (let i = 0; i < 11; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(.05, 8, 6), paint(0xffe9b0, { emissive: 0xd89a30 })); b.position.set(-1.9 + i * .38, h + .05, D / 2 - .32); g.add(b); }
  g.add(flat(paint, 0xe9d3c4, W, .7, 0, .006, D / 2 - .35));
  return { group: g, sign: 2.5, top: h + 1.8, doorZ: z + .012, doorH: 1.9 };
}
