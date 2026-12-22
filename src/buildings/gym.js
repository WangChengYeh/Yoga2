// 健身房: a modern gym: dark frame, a glass front, a flat roof with a dumbbell on top.
import * as THREE from 'three';
import { box, pane, V, B, rod, roof, W, D, windowsRound } from './kit.js?v=0.19.163';

export default function gym(paint) {
  const g = new THREE.Group(), h = 3.1;
  g.add(box(paint, 0x3d4550, W - .2, h, D - .4, 0, h / 2, -.2)); windowsRound(paint, g, { w: W - .2, d: D - .4, z: -.2, y: 1.6, frame: 0xd9dee4, glass: 0x8fd3f0, box: 0x22272d, blooms: 0xffc94d });
  g.add(pane(paint, 0x7fb6d6, W - .7, h - .9, 0, h / 2 + .15, D / 2 - .388, { opacity: .7, emissive: 0x1c3a4a }));
  for (const x of [-1, 0, 1]) g.add(box(paint, 0x2a2f36, .06, h - .9, .06, x * (W - .7) / 3, h / 2 + .15, D / 2 - .37));
  g.add(box(paint, 0xe8e8e8, W, .18, D - .2, 0, h + .09, -.2));
  // Roof: a parapet, a skylight, two air-conditioning units and a row of solar panels.
  const k = roof(paint), top = h + .18, zb = -.2, hw = W / 2, hd = (D - .2) / 2;
  k.add(0xcfd3d8, B(W, .3, .1, 0, top + .15, zb + hd - .05), B(W, .3, .1, 0, top + .15, zb - hd + .05), B(.1, .3, D - .2, hw - .05, top + .15, zb), B(.1, .3, D - .2, -hw + .05, top + .15, zb));
  k.add(0xf05a28, B(W + .02, .06, .12, 0, top + .27, zb + hd - .04));
  // Around the dumbbell (x within ±1.1 at z 0): skylight on the left, air conditioners on the right.
  k.add(0x9fc7de, B(.6, .04, 1.1, -1.75, top + .3, zb + .3, -.25)); k.add(0x55606a, B(.7, .22, 1.2, -1.75, top + .11, zb + .3));
  for (const z of [zb + .75, zb + .15]) { k.add(0xb8bec4, B(.5, .38, .5, 1.75, top + .19, z)); k.add(0x3a4048, new THREE.CylinderGeometry(.17, .17, .02, 14).translate(1.75, top + .39, z)); }
  for (let i = 0; i < 4; i++) { k.add(0x1d3b6e, B(.8, .04, .55, -1.5 + i * 1, top + .38, zb - 1.05, .45)); k.add(0x8a929a, rod(V(-1.5 + i * 1, top, zb - .95), V(-1.5 + i * 1, top + .36, zb - .95), .02, 4)); }
  k.into(g);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 1.6, 8), paint(0xbbbbbb)); bar.rotation.z = Math.PI / 2; bar.position.y = h + .7; g.add(bar);
  for (const x of [-.8, .8]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.32, .32, .22, 14), paint(0x222222)); p.rotation.z = Math.PI / 2; p.position.set(x, h + .7, 0); g.add(p); }
  return { group: g, sign: 2.75, top: h + 1.5, doorZ: D / 2 - .37 };
}
