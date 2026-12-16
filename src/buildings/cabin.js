// 破屋翻修 on the town map, by gkmike (pull request 742): a dilapidated cabin in the cold — sagging snow-dusted roof with a
// hole, a crooked chimney, boarded broken windows, a leaning wooden door, icicles and a wood pile.
import * as THREE from 'three';
import { flat, V, B, rod, roof, W, D } from './kit.js?v=0.17.108';

export default function cabin(paint) {
  const g = new THREE.Group(), h = 2.5, k = roof(paint);
  g.add(flat(paint, 0xe8f0f6, W, D, 0, .006, 0));                       // snow on the lot
  k.add(0x8a6a4a, B(W - .5, h, D - .6, 0, h / 2, -.3));                 // plank walls
  for (let i = 0; i < 5; i++) k.add(0x755634, B(W - .48, .07, .04, 0, .35 + i * .5, D / 2 - .58));
  for (const x of [-1.85, 1.85]) k.add(0x6e5236, B(.14, h, .14, x, h / 2, D / 2 - .62));
  // Sagging gable roof: two slopes, one slipped down, shingle rows, snow, and a dark hole.
  const half = (D - .6) / 2, rise = 1.05, zc = -.3, wide = W - .1, slope = Math.atan2(rise, half), run = half + .4, slant = run / Math.cos(slope);
  const gable = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-half, 0), new THREE.Vector2(half, 0), new THREE.Vector2(0, rise)]), { depth: W - .5, bevelEnabled: false });
  k.add(0x7d5f40, gable.translate(0, 0, -(W - .5) / 2).rotateY(Math.PI / 2).translate(0, h, zc));
  for (const s of [1, -1]) {
    const drop = s > 0 ? -.14 : 0;                                      // the front slope has slipped
    k.add(0x4c3a2c, B(wide, .09, slant, 0, h + rise - run * Math.tan(slope) / 2 + .04 + drop, zc + s * run / 2, s * slope, 0, s > 0 ? .025 : 0));
    for (let i = 0; i < 6; i++) { const u = (i + .6) / 6.4; k.add(0x3d2e22, B(wide, .05, .08, 0, h + rise - u * run * Math.tan(slope) + .1 + drop, zc + s * u * run, s * slope)); }
    k.add(0xeaf2f8, B(wide * .92, .07, slant * .4, 0, h + rise - run * .22 * Math.tan(slope) + .12 + drop, zc + s * run * .22, s * slope));
  }
  k.add(0x141c28, B(1.1, .06, .95, .95, h + rise - .52, zc + .62, slope));   // the hole
  k.add(0x5a4230, rod(V(-wide / 2, h + rise + .06, zc), V(wide / 2, h + rise - .05, zc), .07, 7)); // crooked ridge
  // Crooked brick chimney with a snow cap.
  k.add(0x7a4a3a, B(.42, 1.25, .42, -1.35, h + .95, -.85, 0, 0, .06));
  k.add(0xeaf2f8, B(.54, .12, .54, -1.42, h + 1.62, -.85, 0, 0, .06));
  k.add(0x2c2018, B(.3, .1, .3, -1.42, h + 1.56, -.85));
  // Icicles along the front eave.
  for (let i = 0; i < 9; i++) k.add(0xcfe8f5, new THREE.ConeGeometry(.035, .3 + (i % 3) * .12, 5).rotateX(Math.PI).translate(-1.9 + i * .48, h - .28, zc + run - .02));
  // Wood pile and a snowman-less stump beside the door.
  for (let i = 0; i < 6; i++) k.add(0x7d5836, new THREE.CylinderGeometry(.08, .08, .85, 7).rotateX(Math.PI / 2).translate(1.55 + (i % 3 - 1) * .19, .1 + Math.floor(i / 3) * .17, D / 2 - .45));
  k.add(0xeaf2f8, B(.7, .09, .7, 1.55, .42, D / 2 - .45));
  // Broken windows: dark panes, one shard left, boards nailed across at angles (merged by colour).
  for (const x of [-1.3, 1.3]) {
    k.add(0x141c28, B(.85, .8, .03, x, 1.65, D / 2 - .585));
    k.add(0xcfe8f5, B(.34, .3, .02, x - .2, 1.85, D / 2 - .565, 0, 0, .4));
    k.add(0x6e5236, B(1.05, .17, .04, x, 1.5, D / 2 - .55, 0, 0, .3));
    k.add(0x63452e, B(1.05, .17, .04, x, 1.85, D / 2 - .55, 0, 0, -.22));
  }
  // The leaning wooden door with planks and a ring handle.
  k.add(0x5a3d26, B(1.05, 2, .05, 0, 1, D / 2 - .585, 0, 0, .035));
  for (const x of [-.32, 0, .32]) k.add(0x4a3220, B(.05, 1.9, .03, x, 1, D / 2 - .55));
  k.into(g);
  const ringHandle = new THREE.Mesh(new THREE.TorusGeometry(.09, .018, 6, 14), paint(0x333333));
  ringHandle.position.set(.36, 1.05, D / 2 - .54); g.add(ringHandle);
  return { group: g, sign: 2.42, top: h + 1.85, doorZ: D / 2 - .6, doorH: 2 };
}
