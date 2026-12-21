// 海洋生物館: white and blue walls with a wave along them, a glass front, a blue whale lying over the roof with its spout.
import * as THREE from 'three';
import { box, pane, V, B, rod, roof, W, D } from './kit.js?v=0.19.111';

export default function ocean(paint) {
  const g = new THREE.Group(), h = 2.5, z = -.3, front = z + (D - .6) / 2;
  g.add(box(paint, 0xf3fafd, W - .4, h, D - .6, 0, h / 2, z), box(paint, 0x2f8fd0, W - .36, .8, D - .56, 0, .4, z)); for (const s of [-1, 1]) g.add(pane(paint, 0x1b86c9, 1.15, .95, s * 1.32, 1.72, front + .012, { emissive: 0x0f5f9a }));
  const k = roof(paint); k.add(0xd6ecf5, B(W - .1, .16, D - .3, 0, h + .08, z));
  // The wave between the white and the blue, all round.
  const curls = []; for (let i = 0; i < 9; i++) for (const s of [front, z - (D - .6) / 2]) curls.push(new THREE.CylinderGeometry(.24, .24, .05, 14).rotateX(Math.PI / 2).translate(-W / 2 + .42 + i * .445, .8, s)); k.add(0x57b7ea, ...curls);
  // Fish in the windows, and a round frame of light stone about each.
  for (const s of [-1, 1]) { k.add(0xd6ecf5, B(1.31, .08, .07, s * 1.32, 2.23, front), B(1.31, .08, .07, s * 1.32, 1.21, front), B(.08, 1.1, .07, s * 1.32 - .615, 1.72, front), B(.08, 1.1, .07, s * 1.32 + .615, 1.72, front));
    for (const [dx, dy, size, color] of [[-.25, .2, 1, 0xff9a3c], [.22, -.02, .8, 0xffd23e], [-.1, -.26, .65, 0xff7d9c]]) k.add(color, new THREE.SphereGeometry(.12 * size, 10, 6).scale(1.4, .8, .25).translate(s * 1.32 + dx, 1.72 + dy, front + .03), new THREE.ConeGeometry(.08 * size, .12 * size, 4).scale(1, 1, .25).rotateZ(-Math.PI / 2).translate(s * 1.32 + dx + .19 * size, 1.72 + dy, front + .03)); }
  // The whale.
  const y = h + .86; k.add(0x2f6fae, new THREE.SphereGeometry(.98, 22, 14).scale(1.62, .74, .86).translate(-.15, y, z), new THREE.SphereGeometry(.4, 12, 8).scale(1.6, .62, .6).rotateZ(.5).translate(1.45, y + .28, z), ...[-1, 1].map(s => new THREE.SphereGeometry(.36, 10, 6).scale(1.15, .18, .62).rotateY(s * .6).rotateZ(.25).translate(1.98, y + .66, z + s * .3)), ...[-1, 1].map(s => new THREE.SphereGeometry(.34, 10, 6).scale(1, .2, .6).rotateX(s * .5).translate(-.35, y - .34, z + s * .9)));
  k.add(0xe9f4f8, new THREE.SphereGeometry(.95, 22, 6, 0, Math.PI * 2, Math.PI * .56, Math.PI * .44).scale(1.6, .76, .86).translate(-.17, y, z)); for (const s of [-1, 1]) { k.add(0xffffff, new THREE.SphereGeometry(.1, 8, 6).translate(-1.28, y + .06, z + s * .56)); k.add(0x14202b, new THREE.SphereGeometry(.06, 8, 6).translate(-1.34, y + .06, z + s * .62)); }
  k.add(0x8fd8f5, rod(V(-.6, y + .62, z), V(-.6, y + 1.02, z), .05), ...[-1, 1].flatMap(s => [rod(V(-.6, y + 1.0, z), V(-.6 + s * .3, y + 1.22, z), .045), new THREE.SphereGeometry(.09, 8, 6).translate(-.6 + s * .36, y + 1.14, z)]));
  k.into(g); return { group: g, sign: 2.36, top: y + 1.3, doorZ: D / 2 - .6, doorH: 1.75 };
}
