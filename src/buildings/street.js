// 夜市格鬥: night-market stalls under red awnings and a string of lanterns.
import * as THREE from 'three';
import { box, V, B, rod, roof, W, D, windowsRound } from './kit.js?v=0.19.119';

export default function street(paint) {
  const g = new THREE.Group(), h = 2.5;
  g.add(box(paint, 0x4a3a3a, W - .2, h, D - 1.2, 0, h / 2, -.6)); windowsRound(paint, g, { w: W - .2, d: D - 1.2, z: -.6, frame: 0xd63a2f, glass: 0xffdf9a, blooms: 0xff8a3c, sides: 1, back: 2 });
  for (const x of [-1.4, 1.4]) {
    g.add(box(paint, 0xa0522d, 1.3, .9, .7, x, .45, D / 2 - .7));
    const awning = new THREE.Mesh(new THREE.BoxGeometry(1.5, .08, 1.1), paint(0xd63a2f)); awning.position.set(x, 2.1, D / 2 - .6); awning.rotation.x = .3; awning.castShadow = true; g.add(awning);
    for (const z of [D / 2 - .1]) g.add(box(paint, 0x5a3a2a, .06, 2.1, .06, x + .65, 1.05, z));
  }
  for (let i = 0; i < 7; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(.14, 8, 6), paint(0xff5a3c, { emissive: 0xc62a10 })); l.position.set(-1.8 + i * .6, 2.6 - .15 * Math.sin(i / 6 * Math.PI), D / 2 - .05); g.add(l); }
  g.add(box(paint, 0xd63a2f, W - .2, .4, .1, 0, h + .2, -.6 + (D - 1.2) / 2 + .05));
  // A tiled roof the old-street way: curved slopes with the corners turned up, a row of tiles down
  // each slope, a ridge whose ends curl up, gold finials, a red beam under the front eave.
  const k = roof(paint), y0 = h + .42, rise = .95, zr = -.6, run = 1.7, wr = W + .3, nx = 16, nu = 4;
  const yAt = (u, x) => y0 + rise * u ** 1.4 + .3 * Math.abs(x / (wr / 2)) ** 4 * (1 - u) ** 2;
  for (const s of [1, -1]) {
    const sheet = new THREE.PlaneGeometry(wr, 1, nx, nu), p = sheet.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), u = .5 - p.getY(i); p.setXYZ(i, x, yAt(u, x), zr + s * (1 - u) * run); }
    sheet.computeVertexNormals(); k.add(0x2c5a50, sheet);
    for (let i = 0; i <= nx; i++) { const x = -wr / 2 + wr * i / nx; for (let j = 0; j < nu; j++) { const u0 = j / nu, u1 = (j + 1) / nu; k.add(0x1e3f38, rod(V(x, yAt(u0, x) + .05, zr + s * (1 - u0) * run), V(x, yAt(u1, x) + .05, zr + s * (1 - u1) * run), .045, 4)); } k.add(0x1e3f38, new THREE.CylinderGeometry(.06, .06, .03, 8).rotateX(Math.PI / 2).translate(x, yAt(0, x) + .05, zr + s * (run + .02))); }
    k.add(0xb5302a, B(W - .2, .16, .14, 0, y0 - .1, zr + s * (run - .45)));
  }
  const ridge = []; for (let i = 0; i <= 12; i++) { const x = -wr / 2 + wr * i / 12; ridge.push(V(x, y0 + rise + .12 + .25 * Math.abs(x / (wr / 2)) ** 6, zr)); }
  k.add(0x1e3f38, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ridge), 24, .09, 6));
  for (const s of [-1, 1]) k.add(0xd8a540, new THREE.ConeGeometry(.07, .4, 8).rotateZ(s * .7).translate(s * (wr / 2 + .05), y0 + rise + .45, zr), new THREE.SphereGeometry(.09, 8, 6).translate(s * .5, y0 + rise + .28, zr));
  k.add(0x3a2a24, ...[-1, 1].map(s => new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-run + .2, 0), new THREE.Vector2(run - .2, 0), new THREE.Vector2(0, rise)]), { depth: .05, bevelEnabled: false }).rotateY(Math.PI / 2).translate(s * (W / 2 - .15), y0, zr)));
  k.into(g);
  return { group: g, sign: 3.05, top: h + 1.6, doorZ: D / 2 - 1.2 + .012 };
}
