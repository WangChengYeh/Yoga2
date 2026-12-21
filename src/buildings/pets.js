// 寵物店 on the town map: a cosy shop with a striped awning, a big paw on the roof, a shop window with a cat and a dog in it, and a
// dog house by the door (issue 1220).
import * as THREE from 'three';
import { box, flat, B, roof, W, D, windowsRound } from './kit.js?v=0.19.121';

export default function pets(paint) {
  const g = new THREE.Group(), h = 2.9, z = D / 2 - .5, k = roof(paint);
  g.add(box(paint, 0xfff1df, W - .4, h, D - .6, 0, h / 2, -.3)); windowsRound(paint, g, { w: W - .4, d: D - .6, z: -.3, y: 1.6, box: 0xe8833a, blooms: 0xff9db0, back: 2 });
  // The roof: a warm band, and a big paw standing on it.
  k.add(0xe8833a, B(W - .2, .36, D - .4, 0, h + .18, -.3));
  k.add(0x7a4a2a, new THREE.CylinderGeometry(.55, .55, .12, 20).rotateX(Math.PI / 2).translate(0, h + 1.05, -.6));
  for (const [x, y] of [[-.55, .55], [-.2, .78], [.2, .78], [.55, .55]]) k.add(0x7a4a2a, new THREE.CylinderGeometry(.2, .2, .12, 14).rotateX(Math.PI / 2).translate(x, h + 1.05 + y, -.6));
  k.add(0x5c3a22, B(.1, .7, .1, 0, h + .55, -.62));
  // The awning over the window: stripes of orange and cream.
  for (let i = 0; i < 8; i++) k.add(i % 2 ? 0xfff6e8 : 0xf08a3c, B((W - .6) / 8, .05, .8, -(W - .6) / 2 + (i + .5) * (W - .6) / 8, 2.35, z + .35, -.35));
  // The shop window: glass, and a cat and a dog sitting behind it.
  k.add(0xbfe3f0, B(W - 1.4, 1.1, .04, -.2, 1.35, z + .02)); k.add(0xffffff, B(W - 1.3, .08, .08, -.2, 1.94, z + .05), B(W - 1.3, .08, .08, -.2, .76, z + .05));
  k.add(0xe0954a, new THREE.SphereGeometry(.2, 10, 8).scale(1, 1.2, 1).translate(-1.1, 1.05, z - .2), new THREE.SphereGeometry(.15, 10, 8).translate(-1.1, 1.42, z - .2), new THREE.ConeGeometry(.06, .13, 6).translate(-1.19, 1.58, z - .2), new THREE.ConeGeometry(.06, .13, 6).translate(-1.01, 1.58, z - .2));
  k.add(0xd98c4a, new THREE.SphereGeometry(.22, 10, 8).scale(1, 1.15, 1).translate(.5, 1.06, z - .2), new THREE.SphereGeometry(.16, 10, 8).translate(.5, 1.45, z - .2), new THREE.SphereGeometry(.07, 8, 6).scale(1, .8, 1.3).translate(.5, 1.41, z - .07));
  k.add(0xa8612e, new THREE.SphereGeometry(.07, 8, 6).scale(.45, 1.2, .8).translate(.35, 1.43, z - .2), new THREE.SphereGeometry(.07, 8, 6).scale(.45, 1.2, .8).translate(.65, 1.43, z - .2));
  // A dog house by the door, its roof red.
  k.add(0xc98f5a, B(.8, .6, .7, 1.7, .3, z + .9)); k.add(0xc0392b, B(.5, .06, .8, 1.52, .72, z + .9, 0, 0, .6), B(.5, .06, .8, 1.88, .72, z + .9, 0, 0, -.6)); k.add(0x3a2a20, B(.32, .36, .02, 1.7, .22, z + 1.26));
  k.into(g);
  g.add(flat(paint, 0xf3dcc0, W, .7, 0, .006, D / 2 - .35));
  return { group: g, sign: 2.6, top: h + 2, doorZ: z + .05, doorH: 2 };
}
