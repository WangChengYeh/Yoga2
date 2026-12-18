// 沙灘排球: a thatched beach hut on sand, an umbrella and a net beside it.
import * as THREE from 'three';
import { box, flat, pane, V, B, rod, roof, rand, seedRand, W, D } from './kit.js?v=0.18.108';

export default function shore(paint) {
  const g = new THREE.Group(), h = 2.3;
  g.add(flat(paint, 0xe9d7a6, W, D, 0, .005, 0));
  g.add(box(paint, 0xc89b67, 2.6, h, 2.4, -.7, h / 2, 0));
  // Thatch in three shaggy layers, tied at the top, a knot and a little flag.
  const k = roof(paint); seedRand(7);
  for (const [r, hh, y, c] of [[2.15, .8, h + .25, 0xd8b86a], [1.55, .75, h + .7, 0xc9a654], [.95, .75, h + 1.15, 0xdcc07a]]) {
    const cone = new THREE.ConeGeometry(r, hh, 20, 2, true), p = cone.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) < -hh / 2 + .01) p.setY(i, p.getY(i) - .14 * rand());
    cone.computeVertexNormals(); k.add(c, cone.translate(-.7, y, 0));
    for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2 + .1; k.add(0xa8873e, rod(V(-.7 + Math.cos(a) * r * .15, y + hh / 2 - .05, Math.sin(a) * r * .15), V(-.7 + Math.cos(a) * r * .98, y - hh / 2 + .02, Math.sin(a) * r * .98), .015, 3)); }
  }
  k.add(0x7a5a2a, new THREE.TorusGeometry(.22, .05, 6, 14).rotateX(Math.PI / 2).translate(-.7, h + 1.35, 0), new THREE.CylinderGeometry(.06, .1, .35, 8).translate(-.7, h + 1.65, 0));
  k.add(0x888888, rod(V(-.7, h + 1.8, 0), V(-.7, h + 2.4, 0), .015, 4)); k.add(0x2b8fd6, B(.3, .18, .01, -.55, h + 2.3, 0));
  // The umbrella in red and white panels.
  for (let i = 0; i < 10; i++) k.add(i % 2 ? 0xffffff : 0xe85d5d, new THREE.ConeGeometry(1, .45, 2, 1, true, i / 10 * Math.PI * 2, Math.PI / 5).translate(1.5, 2.2, .9));
  k.add(0xffffff, new THREE.SphereGeometry(.05, 6, 4).translate(1.5, 2.45, .9));
  k.into(g);
  g.add(pane(paint, 0x7a5232, 1, 1.9, -.7, .95, 1.212));
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, 2.2, 6), paint(0xeeeeee)); pole.position.set(1.5, 1.1, .9); g.add(pole);
  for (const z of [-1.4, .1]) g.add(box(paint, 0xdddddd, .06, 1.3, .06, 1.6, .65, z));
  g.add(pane(paint, 0xffffff, 1.5, .5, 1.6, 1.05, -.65, { opacity: .55 }).rotateY(Math.PI / 2));
  return { group: g, sign: 2.6, top: h + 1.55, doorZ: 1.2, doorX: -.7, doorH: 1.9 };
}
