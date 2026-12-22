// 瑜伽館 (第 1 關, the hall she practises in): a low cream studio under a wide green roof, a lotus
// over the door, a row of tall windows.
import * as THREE from 'three';
import { box, flat, windowsOn, B, roof, hip, W, D, windowsRound } from './kit.js?v=0.19.141';

export default function hall(paint) {
  const g = new THREE.Group(), h = 2.6;
  g.add(box(paint, 0xf3ede0, W - .5, h, D - .7, 0, h / 2, -.35)); windowsRound(paint, g, { w: W - .5, d: D - .7, z: -.35, frame: 0x2f6b4f, blooms: 0xff9ab5 });
  // Two tiers of green tiles, a dark clerestory between, cream eaves, a gold lotus bud on top.
  const k = roof(paint), green = { tile: 0x2f6b4f, ridge: 0x1d4634, eave: 0xe8dcc4 };
  hip(k, { a: (W + .3) / 2, b: (D - .1) / 2, y0: h, y1: h + .5, k: .58, z: -.35, rows: 3, ...green });
  k.add(0x5a4030, B(W * .58 - .1, .32, (D - .1) * .58 - .1, 0, h + .66, -.35));
  for (let i = -3; i <= 3; i++) if (Math.abs(i) > 1) k.add(0xf6e9c8, B(.22, .16, .02, i * .34, h + .66, -.35 + (D - .1) * .29 - .04));
  hip(k, { a: (W + .3) * .34, b: (D - .1) * .34, y0: h + .82, y1: h + 1.45, z: -.35, rows: 3, ...green });
  k.add(0xd8a540, new THREE.SphereGeometry(.1, 10, 8).scale(1, 1.5, 1).translate(0, h + 1.55, -.35), new THREE.CylinderGeometry(.03, .05, .2, 8).translate(0, h + 1.42, -.35));
  k.into(g);
  windowsOn(paint, g, 1.5, [-1.5, -.9, .9, 1.5], D / 2 - .688);
  // The lotus sits on the clerestory band between the two roofs (the sign is over the door now).
  for (let i = 0; i < 5; i++) { const petal = new THREE.Mesh(new THREE.SphereGeometry(.16, 8, 6), paint(0xf2a7b8)); petal.scale.set(.6, 1.2, .3); petal.position.set((i - 2) * .14, h + .62 + (2 - Math.abs(i - 2)) * .05, -.35 + (D - .1) * .29 - .02); petal.rotation.z = (i - 2) * -.35; g.add(petal); }
  g.add(flat(paint, 0x8fb98a, W, .7, 0, .006, D / 2 - .35));
  return { group: g, sign: 2.36, top: h + 1.75, doorZ: D / 2 - .7, doorH: 1.75 };
}
