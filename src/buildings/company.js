// 建築公司 on the town map: a glass-fronted office of two storeys, a blue band with the company's name, and a small yellow crane on the roof.
import * as THREE from 'three';
import { box, flat, B, roof, W, D, windowsOn, windowsRound } from './kit.js?v=0.19.132';

export default function company(paint) {
  const g = new THREE.Group(), h = 3.3, z = D / 2 - .5, k = roof(paint);
  g.add(box(paint, 0xeef2f4, W - .4, h, D - .6, 0, h / 2, -.3)); windowsRound(paint, g, { w: W - .4, d: D - .6, z: -.3, y: 1.6, box: 0x2f5f9e, blooms: 0xffc94d, back: 2 });
  k.add(0x9fd0e6, B(W - .9, h - .9, .04, 0, h / 2 + .2, z + .02)); for (const x of [-1.2, 0, 1.2]) k.add(0xffffff, B(.06, h - .9, .06, x, h / 2 + .2, z + .05));
  k.add(0xffffff, B(W - .9, .06, .06, 0, h / 2 + .2, z + .05)); k.add(0x2f5f9e, B(W - .2, .4, D - .4, 0, h + .2, -.3));
  // The crane: a mast, a jib, a hook.
  k.add(0xf2b632, B(.14, 1.4, .14, 1.4, h + 1.1, -.8), B(2.2, .12, .12, .8, h + 1.8, -.8), B(.4, .3, .3, 1.6, h + 1.65, -.8)); k.add(0x555555, B(.02, .6, .02, 0, h + 1.45, -.8)); k.add(0x7a7a7a, B(.18, .12, .1, 0, h + 1.1, -.8));
  for (let i = 0; i < 6; i++) k.add(0xd99a20, B(.16, .03, .16, 1.4, h + .5 + i * .22, -.8)); // the mast's rungs
  k.add(0xf2b632, new THREE.CylinderGeometry(.35, .35, .1, 16).translate(1.4, h + .45, -.8)); // its turntable
  k.into(g);
  windowsOn(paint, g, 1.0, [-1.6, 1.6], D / 2 - .58);
  g.add(flat(paint, 0xd8dee2, W, .7, 0, .006, D / 2 - .35));
  return { group: g, sign: 2.6, top: h + 2, doorZ: z + .05, doorH: 2 };
}
