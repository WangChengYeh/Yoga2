// 擂台摔角: a domed arena with a purple band and two spotlights.
import * as THREE from 'three';
import { pane, V, roof, W, D } from './kit.js?v=0.19.141';

export default function ring(paint) {
  const g = new THREE.Group(), h = 1.8, r = 1.75;
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20), paint(0x6c4f9c)); wall.scale.set(W / (2 * r), 1, (D - .3) / (2 * r)); wall.position.y = h / 2; wall.castShadow = true; g.add(wall);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), paint(0xd9d2e8)); dome.scale.set(W / (2 * r), .7, (D - .3) / (2 * r)); dome.position.y = h; dome.castShadow = true; g.add(dome);
  const band = new THREE.Mesh(new THREE.TorusGeometry(r, .07, 6, 20), paint(0xf2c14e)); band.rotation.x = Math.PI / 2; band.scale.set(W / (2 * r), (D - .3) / (2 * r), 1); band.position.y = h; g.add(band);
  for (const x of [-1.3, 1.3]) { const s = new THREE.Mesh(new THREE.ConeGeometry(.18, .5, 8), paint(0xfff6c8, { emissive: 0xfff0a0 })); s.position.set(x, h + 1.2, .2); s.rotation.z = x > 0 ? .5 : -.5; g.add(s); }
  // The dome: gold ribs over it, a ring of round windows, a lantern on top with a star.
  const k = roof(paint), sx = W / (2 * r), sz = (D - .3) / (2 * r), sy = .7;
  for (let i = 0; i < 8; i++) k.add(0xf2c14e, new THREE.TorusGeometry(r * 1.01, .035, 4, 18, Math.PI).rotateY(i * Math.PI / 8).scale(sx, sy, sz).translate(0, h, 0));
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, e = .45; k.add(0x2b2035, new THREE.CircleGeometry(.11, 10).lookAt(V(Math.cos(a), 0, Math.sin(a))).translate(Math.cos(a) * Math.cos(e) * r * sx * 1.01, h + Math.sin(e) * r * sy, Math.sin(a) * Math.cos(e) * r * sz * 1.01)); }
  k.add(0x6c4f9c, new THREE.CylinderGeometry(.28, .3, .32, 12).translate(0, h + r * sy + .1, 0)); k.add(0xf2c14e, new THREE.ConeGeometry(.34, .28, 12).translate(0, h + r * sy + .4, 0), new THREE.OctahedronGeometry(.12).translate(0, h + r * sy + .65, 0));
  k.into(g);
  g.add(pane(paint, 0x2b2035, 1.1, 1.6, 0, .8, (D - .3) / 2 + .02));
  return { group: g, sign: 2.0, top: h + 1.95, doorZ: (D - .3) / 2 + .02, doorH: 1.6 };
}
