// 運動場: a small oval stadium: stands around a green field, four floodlights.
import * as THREE from 'three';
import { box, pane, V, rod, roof, W, D } from './kit.js?v=0.19.104';

export default function arena(paint) {
  const g = new THREE.Group(), h = 1.6;
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 2.15, h, 24, 1, true), paint(0xd9dde2, { side: THREE.DoubleSide }));
  ring.scale.set(1, 1, D / W); ring.position.y = h / 2; ring.castShadow = true; g.add(ring);
  const field = new THREE.Mesh(new THREE.CircleGeometry(1.95, 24), paint(0x5fa35a)); field.rotation.x = -Math.PI / 2; field.scale.set(1, D / W, 1); field.position.y = .3; g.add(field);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(2, .08, 6, 24), paint(0xc0392b)); rim.rotation.x = Math.PI / 2; rim.scale.set(1, D / W, 1); rim.position.y = h; g.add(rim);
  for (const [x, z] of [[-1.9, -1.4], [1.9, -1.4], [-1.9, 1.4], [1.9, 1.4]]) {
    g.add(box(paint, 0x777777, .08, 3, .08, x, 1.5, z));
    g.add(box(paint, 0xfff6c8, .5, .3, .1, x, 3.05, z, { emissive: 0xfff2b0 }));
  }
  // A white canopy over the back stands on three masts with cables, pennants round the rim.
  const k = roof(paint), sz = D / W;
  k.add(0xf4f6f8, new THREE.RingGeometry(1.45, 2.35, 28, 1, 0, Math.PI).rotateX(-Math.PI / 2 + .12).scale(1, 1, sz).translate(0, h + .95, 0));
  for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI; k.add(0xb8c0c8, rod(V(Math.cos(a) * 1.45, h + .95 - Math.sin(a) * 1.45 * sz * .12, -Math.sin(a) * 1.45 * sz), V(Math.cos(a) * 2.35, h + .95 - Math.sin(a) * 2.35 * sz * .12 + .02, -Math.sin(a) * 2.35 * sz), .025, 4)); }
  for (const a of [Math.PI * .2, Math.PI * .5, Math.PI * .8]) { const top = V(Math.cos(a) * 2.25, h + 2.1, -Math.sin(a) * 2.25 * sz); k.add(0x9aa3ad, rod(V(top.x, h, top.z), top, .05)); k.add(0x9aa3ad, rod(top, V(Math.cos(a) * 1.5, h + .82, -Math.sin(a) * 1.5 * sz), .012, 3)); }
  for (let i = 0; i < 10; i++) { const a = (i + .5) / 10 * Math.PI * 2; if (Math.sin(a) > .15) continue; const x = Math.cos(a) * 2.05, z = -Math.sin(a) * 2.05 * sz; k.add(0xcccccc, rod(V(x, h, z), V(x, h + .55, z), .012, 3)); k.add([0xe74c3c, 0xf1c40f, 0x3498db][i % 3], new THREE.ConeGeometry(.09, .3, 3).rotateZ(-Math.PI / 2).translate(x + .15, h + .48, z)); }
  k.into(g);
  g.add(pane(paint, 0x3c3c3c, 1.1, 1.3, 0, .65, D / 2 - .05));
  return { group: g, sign: 1.95, top: 3.6, doorZ: D / 2 - .06, doorH: 1.3 };
}
