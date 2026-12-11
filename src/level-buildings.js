// What each venue's building looks like on the town map (the person, 2026-12-11: 「每一個場地的外型
// 不一樣」). One small builder per venue, all inside the lot (level-layout.js TOWN.building: w × d,
// front towards +z, the door at the front's middle). Plain shapes, a few dozen triangles each.
// paint(color, options) gives a material (grey when the level is closed); every geometry and
// material is the building's own, freed with it (level-gates.js).
import * as THREE from 'three';
import { TOWN } from './level-layout.js?v=0.15.21';

const { w: W, d: D } = TOWN.building;
const box = (paint, color, sx, sy, sz, x, y, z, options) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), paint(color, options)); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; };
const flat = (paint, color, sx, sz, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), paint(color)); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; return m; };
const pane = (paint, color, sx, sy, x, y, z, options) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(sx, sy), paint(color, options)); m.position.set(x, y, z); return m; };
const door = (paint, x = 0, h = 2.1, color = 0x6b4a32) => pane(paint, color, 1.1, h, x, h / 2, D / 2 + .012);
const windowsOn = (paint, g, y, xs, z = D / 2 + .012) => { for (const x of xs) g.add(pane(paint, 0x9fc7de, .8, .7, x, y, z)); };

// Each returns { group, sign: front sign height, top: roof board height }.
const STYLES = {
  // 瑜伽館 (第 1 關, the hall she practises in): a low cream studio under a wide green roof, a lotus
  // over the door, a row of tall windows.
  hall(paint) {
    const g = new THREE.Group(), h = 2.6;
    g.add(box(paint, 0xf3ede0, W - .5, h, D - .7, 0, h / 2, -.35));
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1, 1.1, 4), paint(0x2f6b4f)); roof.rotation.y = Math.PI / 4; roof.scale.set((W + .3) / Math.SQRT2, 1, (D - .1) / Math.SQRT2); roof.position.set(0, h + .55, -.35); roof.castShadow = true; g.add(roof);
    windowsOn(paint, g, 1.5, [-1.5, -.9, .9, 1.5], D / 2 - .688);
    g.add(pane(paint, 0xa7764a, 1.1, 2.1, 0, 1.05, D / 2 - .688));
    for (let i = 0; i < 5; i++) { const petal = new THREE.Mesh(new THREE.SphereGeometry(.16, 8, 6), paint(0xf2a7b8)); petal.scale.set(.6, 1.2, .3); petal.position.set((i - 2) * .14, 2.45 + (2 - Math.abs(i - 2)) * .05, D / 2 - .66); petal.rotation.z = (i - 2) * -.35; g.add(petal); }
    g.add(flat(paint, 0x8fb98a, W, .7, 0, .006, D / 2 - .35));
    return { group: g, sign: 2.0, top: h + 1.4, doorZ: D / 2 - .7, doorH: 2.1 };
  },
  // 看房: a two-storey house with a gable roof, a chimney, windows and a little garden fence.
  house(paint) {
    const g = new THREE.Group(), h = 3.4;
    g.add(box(paint, 0xf4ecdc, W - .4, h, D - .6, 0, h / 2, -.3));
    // Gable roof: a triangle (across the depth) pulled along the width.
    const half = (D - .3) / 2, gable = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-half, 0), new THREE.Vector2(half, 0), new THREE.Vector2(0, 1.3)]), { depth: W - .1, bevelEnabled: false });
    gable.translate(0, 0, -(W - .1) / 2); gable.rotateY(Math.PI / 2);
    const roof = new THREE.Mesh(gable, paint(0x9c4a32)); roof.position.set(0, h, -.3); roof.castShadow = true; g.add(roof);
    g.add(box(paint, 0x8a5a44, .4, 1, .4, 1.3, h + 1.1, -.8));
    windowsOn(paint, g, 2.55, [-1.3, 1.3], D / 2 - .58); windowsOn(paint, g, 1.2, [-1.3, 1.3], D / 2 - .58);
    g.add(pane(paint, 0x6b4a32, 1, 2, 0, 1, D / 2 - .588));
    for (const x of [-W / 2 + .1, W / 2 - .1]) g.add(box(paint, 0xffffff, .06, .5, .55, x, .25, D / 2 - .3));
    g.add(flat(paint, 0x7fae6a, W, .6, 0, .006, D / 2 - .3));
    return { group: g, sign: 2.0, top: h + 1.6, doorZ: D / 2 - .6, doorH: 2 };
  },
  // 沙灘排球: a thatched beach hut on sand, an umbrella and a net beside it.
  shore(paint) {
    const g = new THREE.Group(), h = 2.3;
    g.add(flat(paint, 0xe9d7a6, W, D, 0, .005, 0));
    g.add(box(paint, 0xc89b67, 2.6, h, 2.4, -.7, h / 2, 0));
    const thatch = new THREE.Mesh(new THREE.ConeGeometry(2.1, 1.3, 8), paint(0xd8b86a)); thatch.position.set(-.7, h + .6, 0); thatch.castShadow = true; g.add(thatch);
    g.add(pane(paint, 0x7a5232, 1, 1.9, -.7, .95, 1.212));
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, 2.2, 6), paint(0xeeeeee)); pole.position.set(1.5, 1.1, .9); g.add(pole);
    const umbrella = new THREE.Mesh(new THREE.ConeGeometry(1, .45, 10), paint(0xe85d5d)); umbrella.position.set(1.5, 2.2, .9); umbrella.castShadow = true; g.add(umbrella);
    for (const z of [-1.4, .1]) g.add(box(paint, 0xdddddd, .06, 1.3, .06, 1.6, .65, z));
    g.add(pane(paint, 0xffffff, 1.5, .5, 1.6, 1.05, -.65, { opacity: .55 }).rotateY(Math.PI / 2));
    return { group: g, sign: 2.6, top: h + 1.5, doorZ: 1.2, doorX: -.7, doorH: 1.9 };
  },
  // 運動場: a small oval stadium: stands around a green field, four floodlights.
  arena(paint) {
    const g = new THREE.Group(), h = 1.6;
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 2.15, h, 24, 1, true), paint(0xd9dde2, { side: THREE.DoubleSide }));
    ring.scale.set(1, 1, D / W); ring.position.y = h / 2; ring.castShadow = true; g.add(ring);
    const field = new THREE.Mesh(new THREE.CircleGeometry(1.95, 24), paint(0x5fa35a)); field.rotation.x = -Math.PI / 2; field.scale.set(1, D / W, 1); field.position.y = .3; g.add(field);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(2, .08, 6, 24), paint(0xc0392b)); rim.rotation.x = Math.PI / 2; rim.scale.set(1, D / W, 1); rim.position.y = h; g.add(rim);
    for (const [x, z] of [[-1.9, -1.4], [1.9, -1.4], [-1.9, 1.4], [1.9, 1.4]]) {
      g.add(box(paint, 0x777777, .08, 3, .08, x, 1.5, z));
      g.add(box(paint, 0xfff6c8, .5, .3, .1, x, 3.05, z, { emissive: 0xfff2b0 }));
    }
    g.add(pane(paint, 0x3c3c3c, 1.1, 1.3, 0, .65, D / 2 - .05));
    return { group: g, sign: 1.95, top: 3.6, doorZ: D / 2 - .06, doorH: 1.3 };
  },
  // 健身房: a modern gym: dark frame, a glass front, a flat roof with a dumbbell on top.
  gym(paint) {
    const g = new THREE.Group(), h = 3.1;
    g.add(box(paint, 0x3d4550, W - .2, h, D - .4, 0, h / 2, -.2));
    g.add(pane(paint, 0x7fb6d6, W - .7, h - .9, 0, h / 2 + .15, D / 2 - .388, { opacity: .7, emissive: 0x1c3a4a }));
    for (const x of [-1, 0, 1]) g.add(box(paint, 0x2a2f36, .06, h - .9, .06, x * (W - .7) / 3, h / 2 + .15, D / 2 - .37));
    g.add(box(paint, 0xe8e8e8, W, .18, D - .2, 0, h + .09, -.2));
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 1.6, 8), paint(0xbbbbbb)); bar.rotation.z = Math.PI / 2; bar.position.y = h + .7; g.add(bar);
    for (const x of [-.8, .8]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.32, .32, .22, 14), paint(0x222222)); p.rotation.z = Math.PI / 2; p.position.set(x, h + .7, 0); g.add(p); }
    return { group: g, sign: 2.75, top: h + 1.5, doorZ: D / 2 - .37 };
  },
  // 夜市格鬥: night-market stalls under red awnings and a string of lanterns.
  street(paint) {
    const g = new THREE.Group(), h = 2.5;
    g.add(box(paint, 0x4a3a3a, W - .2, h, D - 1.2, 0, h / 2, -.6));
    for (const x of [-1.4, 1.4]) {
      g.add(box(paint, 0xa0522d, 1.3, .9, .7, x, .45, D / 2 - .7));
      const awning = new THREE.Mesh(new THREE.BoxGeometry(1.5, .08, 1.1), paint(0xd63a2f)); awning.position.set(x, 2.1, D / 2 - .6); awning.rotation.x = .3; awning.castShadow = true; g.add(awning);
      for (const z of [D / 2 - .1]) g.add(box(paint, 0x5a3a2a, .06, 2.1, .06, x + .65, 1.05, z));
    }
    for (let i = 0; i < 7; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(.14, 8, 6), paint(0xff5a3c, { emissive: 0xc62a10 })); l.position.set(-1.8 + i * .6, 2.6 - .15 * Math.sin(i / 6 * Math.PI), D / 2 - .05); g.add(l); }
    g.add(box(paint, 0xd63a2f, W - .2, .4, .1, 0, h + .2, -.6 + (D - 1.2) / 2 + .05));
    return { group: g, sign: 3.05, top: h + 1.3, doorZ: D / 2 - 1.2 + .012 };
  },
  // 擂台摔角: a domed arena with a purple band and two spotlights.
  ring(paint) {
    const g = new THREE.Group(), h = 1.8, r = 1.75;
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20), paint(0x6c4f9c)); wall.scale.set(W / (2 * r), 1, (D - .3) / (2 * r)); wall.position.y = h / 2; wall.castShadow = true; g.add(wall);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), paint(0xd9d2e8)); dome.scale.set(W / (2 * r), .7, (D - .3) / (2 * r)); dome.position.y = h; dome.castShadow = true; g.add(dome);
    const band = new THREE.Mesh(new THREE.TorusGeometry(r, .07, 6, 20), paint(0xf2c14e)); band.rotation.x = Math.PI / 2; band.scale.set(W / (2 * r), (D - .3) / (2 * r), 1); band.position.y = h; g.add(band);
    for (const x of [-1.3, 1.3]) { const s = new THREE.Mesh(new THREE.ConeGeometry(.18, .5, 8), paint(0xfff6c8, { emissive: 0xfff0a0 })); s.position.set(x, h + 1.2, .2); s.rotation.z = x > 0 ? .5 : -.5; g.add(s); }
    g.add(pane(paint, 0x2b2035, 1.1, 1.6, 0, .8, (D - .3) / 2 + .02));
    return { group: g, sign: 2.0, top: h + 1.6, doorZ: (D - .3) / 2 + .02, doorH: 1.6 };
  },
};

// The building for a venue (unknown venues get the plain house of the first map).
export function buildingFor(venue, paint) {
  const build = STYLES[venue] || STYLES.house;
  return build(paint);
}
export const BUILDING_STYLES = Object.freeze(Object.keys(STYLES));
