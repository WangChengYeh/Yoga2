// 看房: a two-storey house with a gable roof, a chimney, windows and a little garden fence.
import * as THREE from 'three';
import { box, flat, windowsOn, V, B, rod, roof, W, D, windowsRound } from './kit.js?v=0.19.137';

export default function house(paint) {
  const g = new THREE.Group(), h = 3.4;
  g.add(box(paint, 0xf4ecdc, W - .4, h, D - .6, 0, h / 2, -.3)); windowsRound(paint, g, { w: W - .4, d: D - .6, z: -.3, y: 1.4, box: 0xb5523c, blooms: 0xff5f6d });
  // Gable roof: cream gable walls, two tiled slopes that hang over the walls, rows of shingles, a
  // ridge, white barge boards, a dormer window and a brick chimney with a cap.
  const half = (D - .6) / 2, rise = 1.3, zc = -.3, k = roof(paint), wide = W - .4 + .5;
  const gable = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-half, 0), new THREE.Vector2(half, 0), new THREE.Vector2(0, rise)]), { depth: W - .4, bevelEnabled: false });
  k.add(0xf4ecdc, gable.translate(0, 0, -(W - .4) / 2).rotateY(Math.PI / 2).translate(0, h, zc));
  const over = .35, run = half + over, slope = Math.atan2(rise, half), slant = run / Math.cos(slope);
  for (const s of [1, -1]) {
    const mid = V(0, h + rise - run * Math.tan(slope) / 2 + .05, zc + s * run / 2);
    k.add(0x9c4a32, B(wide, .08, slant, mid.x, mid.y, mid.z, s * slope));
    for (let i = 0; i < 7; i++) { const u = (i + .6) / 7.2, y = h + rise - u * run * Math.tan(slope) + .1, zz = zc + s * u * run; k.add(0x7e3826, B(wide, .045, .07, 0, y, zz, s * slope)); }
    for (const x of [-wide / 2, wide / 2]) k.add(0xffffff, rod(V(x, h + rise + .08, zc), V(x, h + rise - run * Math.tan(slope) + .02, zc + s * run), .05, 4));
    k.add(0xffffff, B(wide, .12, .05, 0, h + rise - run * Math.tan(slope) - .02, zc + s * (run + .02)));
  }
  k.add(0x5e2a1c, rod(V(-wide / 2 - .05, h + rise + .1, zc), V(wide / 2 + .05, h + rise + .1, zc), .08, 8));
  // Dormer on the front slope, left of the sign pole.
  const dz = zc + run * .45, dy = h + rise - run * .45 * Math.tan(slope);
  k.add(0xf4ecdc, B(.8, .7, .6, -1.1, dy + .25, dz - .1)); k.add(0x9fc7de, B(.5, .4, .02, -1.1, dy + .25, dz + .21)); k.add(0xffffff, B(.6, .06, .04, -1.1, dy + .02, dz + .21), B(.06, .5, .04, -1.1, dy + .25, dz + .22));
  for (const s of [1, -1]) k.add(0x9c4a32, B(.08, .62, .9, -1.1 + s * .27, dy + .78, dz - .1, 0, 0, s * .85));
  k.add(0x8a5a44, B(.42, 1.2, .42, 1.3, h + 1.05, -.9)); k.add(0x5a3a2c, B(.52, .1, .52, 1.3, h + 1.7, -.9), B(.16, .2, .16, 1.22, h + 1.85, -.9), B(.16, .2, .16, 1.4, h + 1.85, -.9));
  k.into(g);
  windowsOn(paint, g, 2.55, [-1.3, 1.3], D / 2 - .58); windowsOn(paint, g, 1.2, [-1.3, 1.3], D / 2 - .58);
  for (const x of [-W / 2 + .1, W / 2 - .1]) g.add(box(paint, 0xffffff, .06, .5, .55, x, .25, D / 2 - .3));
  g.add(flat(paint, 0x7fae6a, W, .6, 0, .006, D / 2 - .3));
  return { group: g, sign: 2.62, top: h + 1.7, doorZ: D / 2 - .6, doorH: 2 };
}
