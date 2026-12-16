// What each venue's building looks like on the town map (the person, 2026-12-11: 「每一個場地的外型
// 不一樣」). One small builder per venue, all inside the lot (level-layout.js TOWN.building: w × d,
// front towards +z, the door at the front's middle). Roofs with real parts (the person, 2026-12-12:
// 「整個街道房子屋頂太陽春」): eaves, ridges, rows of tiles, trim, a top ornament; each colour is one
// merged mesh (roof()), so a building stays a handful of draw calls.
// paint(color, options) gives a material (grey when the level is closed); every geometry and
// material is the building's own, freed with it (level-gates.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TOWN } from '../coach/roam/level-layout.js?v=0.17.99';

const { w: W, d: D } = TOWN.building;
const box = (paint, color, sx, sy, sz, x, y, z, options) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), paint(color, options)); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; };
const flat = (paint, color, sx, sz, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), paint(color)); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; return m; };
const pane = (paint, color, sx, sy, x, y, z, options) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(sx, sy), paint(color, options)); m.position.set(x, y, z); return m; };
const door = (paint, x = 0, h = 2.1, color = 0x6b4a32) => pane(paint, color, 1.1, h, x, h / 2, D / 2 + .012);
const windowsOn = (paint, g, y, xs, z = D / 2 + .012) => { for (const x of xs) g.add(pane(paint, 0x9fc7de, .8, .7, x, y, z)); };

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const B = (sx, sy, sz, x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.BoxGeometry(sx, sy, sz).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
// A round rod from p to q.
const rod = (p, q, r, seg = 6) => { const d = q.clone().sub(p), L = d.length(); return new THREE.CylinderGeometry(r, r, L, seg).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())).translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2); };
// Pieces gathered by colour, then one mesh per colour.
function roof(paint) {
  const bag = new Map();
  const kit = {
    add(color, ...geoms) { (bag.get(color) || bag.set(color, []).get(color)).push(...geoms); return kit; },
    into(g) {
      for (const [color, geoms] of bag) {
        const flat = geoms.map(x => { const n = x.index ? x.toNonIndexed() : x; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k); n.clearGroups(); return n; });
        const m = new THREE.Mesh(mergeGeometries(flat), paint(color, { side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; g.add(m);
      }
      return g;
    },
  };
  return kit;
}
// A hip roof (four slopes) from half-sizes a × b at y0 up to y1, cut flat at k (0: pointed): the slopes,
// a ridge on each hip, rows of tiles across the slopes, an eave board all round.
function hip(kit, { a, b, y0, y1, k = 0, z = 0, rows = 4, tile, ridge, eave }) {
  kit.add(tile, new THREE.CylinderGeometry(k, 1, y1 - y0, 4, 1, true).rotateY(Math.PI / 4).scale(a * Math.SQRT2, 1, b * Math.SQRT2).translate(0, (y0 + y1) / 2, z));
  const at = (u, sx, sz, out = 1) => V(sx * a * (1 - u * (1 - k)) * out, y0 + u * (y1 - y0) + (out - 1) * 2, z + sz * b * (1 - u * (1 - k)) * out);
  const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  for (const [sx, sz] of corners) kit.add(ridge, rod(at(0, sx, sz), at(1, sx, sz), .055));
  for (let i = 1; i < rows; i++) for (let c = 0; c < 4; c++) kit.add(ridge, rod(at(i / rows, ...corners[c], 1.012), at(i / rows, ...corners[(c + 1) % 4], 1.012), .022, 4));
  for (let c = 0; c < 4; c++) { kit.add(eave, rod(at(0, ...corners[c]).setY(y0 - .05), at(0, ...corners[(c + 1) % 4]).setY(y0 - .05), .07, 4)); if (k > 0) kit.add(ridge, rod(at(1, ...corners[c]), at(1, ...corners[(c + 1) % 4]), .05)); }
}
let seed = 1; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// Each returns { group, sign: front sign height, top: roof board height }.
const STYLES = {
  // 瑜伽館 (第 1 關, the hall she practises in): a low cream studio under a wide green roof, a lotus
  // over the door, a row of tall windows.
  hall(paint) {
    const g = new THREE.Group(), h = 2.6;
    g.add(box(paint, 0xf3ede0, W - .5, h, D - .7, 0, h / 2, -.35));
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
  },
  // 看房: a two-storey house with a gable roof, a chimney, windows and a little garden fence.
  house(paint) {
    const g = new THREE.Group(), h = 3.4;
    g.add(box(paint, 0xf4ecdc, W - .4, h, D - .6, 0, h / 2, -.3));
    // Gable roof: cream gable walls, two tiled slopes that hang over the walls, rows of shingles, a
    // ridge, white barge boards, a dormer window and a brick chimney with a cap.
    const half = (D - .6) / 2, rise = 1.3, zc = -.3, k = roof(paint), wide = W - .4 + .5;
    const gable = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-half, 0), new THREE.Vector2(half, 0), new THREE.Vector2(0, rise)]), { depth: W - .4, bevelEnabled: false });
    k.add(0xf4ecdc, gable.translate(0, 0, -(W - .4) / 2).rotateY(Math.PI / 2).translate(0, h, zc));
    const over = .35, run = half + over, slope = Math.atan2(rise, half), slant = run / Math.cos(slope);
    for (const s of [1, -1]) {
      const mid = V(0, h + rise - run * Math.tan(slope) / 2 + .05, zc + s * run / 2);
      k.add(0x9c4a32, B(wide, .08, slant, mid.x, mid.y, mid.z, s * slope));
      for (let i = 0; i < 7; i++) { const u = (i + .6) / 7.2, y = h + rise - u * run * Math.tan(slope) + .1, zz = zc + s * u * run; k.add(0x7e3826, B(wide, .045, .07, 0, y, zz, s * slope)); }
      for (const x of [-wide / 2, wide / 2]) k.add(0xffffff, rod(V(x, h + rise + .08, zc), V(x, h + rise - run * Math.tan(slope) + .02, zc + s * run), .05, 4));
      k.add(0xffffff, B(wide, .12, .05, 0, h + rise - run * Math.tan(slope) - .02, zc + s * (run + .02)));
    }
    k.add(0x5e2a1c, rod(V(-wide / 2 - .05, h + rise + .1, zc), V(wide / 2 + .05, h + rise + .1, zc), .08, 8));
    // Dormer on the front slope, left of the sign pole.
    const dz = zc + run * .45, dy = h + rise - run * .45 * Math.tan(slope);
    k.add(0xf4ecdc, B(.8, .7, .6, -1.1, dy + .25, dz - .1)); k.add(0x9fc7de, B(.5, .4, .02, -1.1, dy + .25, dz + .21)); k.add(0xffffff, B(.6, .06, .04, -1.1, dy + .02, dz + .21), B(.06, .5, .04, -1.1, dy + .25, dz + .22));
    for (const s of [1, -1]) k.add(0x9c4a32, B(.08, .62, .9, -1.1 + s * .27, dy + .78, dz - .1, 0, 0, s * .85));
    k.add(0x8a5a44, B(.42, 1.2, .42, 1.3, h + 1.05, -.9)); k.add(0x5a3a2c, B(.52, .1, .52, 1.3, h + 1.7, -.9), B(.16, .2, .16, 1.22, h + 1.85, -.9), B(.16, .2, .16, 1.4, h + 1.85, -.9));
    k.into(g);
    windowsOn(paint, g, 2.55, [-1.3, 1.3], D / 2 - .58); windowsOn(paint, g, 1.2, [-1.3, 1.3], D / 2 - .58);
    for (const x of [-W / 2 + .1, W / 2 - .1]) g.add(box(paint, 0xffffff, .06, .5, .55, x, .25, D / 2 - .3));
    g.add(flat(paint, 0x7fae6a, W, .6, 0, .006, D / 2 - .3));
    return { group: g, sign: 2.62, top: h + 1.7, doorZ: D / 2 - .6, doorH: 2 };
  },
  // 沙灘排球: a thatched beach hut on sand, an umbrella and a net beside it.
  shore(paint) {
    const g = new THREE.Group(), h = 2.3;
    g.add(flat(paint, 0xe9d7a6, W, D, 0, .005, 0));
    g.add(box(paint, 0xc89b67, 2.6, h, 2.4, -.7, h / 2, 0));
    // Thatch in three shaggy layers, tied at the top, a knot and a little flag.
    const k = roof(paint); seed = 7;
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
    // A white canopy over the back stands on three masts with cables, pennants round the rim.
    const k = roof(paint), sz = D / W;
    k.add(0xf4f6f8, new THREE.RingGeometry(1.45, 2.35, 28, 1, 0, Math.PI).rotateX(-Math.PI / 2 + .12).scale(1, 1, sz).translate(0, h + .95, 0));
    for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI; k.add(0xb8c0c8, rod(V(Math.cos(a) * 1.45, h + .95 - Math.sin(a) * 1.45 * sz * .12, -Math.sin(a) * 1.45 * sz), V(Math.cos(a) * 2.35, h + .95 - Math.sin(a) * 2.35 * sz * .12 + .02, -Math.sin(a) * 2.35 * sz), .025, 4)); }
    for (const a of [Math.PI * .2, Math.PI * .5, Math.PI * .8]) { const top = V(Math.cos(a) * 2.25, h + 2.1, -Math.sin(a) * 2.25 * sz); k.add(0x9aa3ad, rod(V(top.x, h, top.z), top, .05)); k.add(0x9aa3ad, rod(top, V(Math.cos(a) * 1.5, h + .82, -Math.sin(a) * 1.5 * sz), .012, 3)); }
    for (let i = 0; i < 10; i++) { const a = (i + .5) / 10 * Math.PI * 2; if (Math.sin(a) > .15) continue; const x = Math.cos(a) * 2.05, z = -Math.sin(a) * 2.05 * sz; k.add(0xcccccc, rod(V(x, h, z), V(x, h + .55, z), .012, 3)); k.add([0xe74c3c, 0xf1c40f, 0x3498db][i % 3], new THREE.ConeGeometry(.09, .3, 3).rotateZ(-Math.PI / 2).translate(x + .15, h + .48, z)); }
    k.into(g);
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
  },
  // 擂台摔角: a domed arena with a purple band and two spotlights.
  ring(paint) {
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
  },
  // 破屋翻修: a dilapidated cabin in the cold — sagging snow-dusted roof with a hole, a crooked
  // chimney, boarded broken windows, a leaning wooden door, icicles and a wood pile.
  cabin(paint) {
    const g = new THREE.Group(), h = 2.5, k = roof(paint);
    g.add(flat(paint, 0xe8f0f6, W, D, 0, .006, 0));                       // snow on the lot
    k.add(0x8a6a4a, B(W - .5, h, D - .6, 0, h / 2, -.3));                 // plank walls
    for (let i = 0; i < 5; i++) k.add(0x755634, B(W - .48, .07, .04, 0, .35 + i * .5, D / 2 - .58));
    for (const x of [-1.85, 1.85]) k.add(0x6e5236, B(.14, h, .14, x, h / 2, D / 2 - .62));
    // Sagging gable roof: two slopes, one slipped down, shingle rows, snow, and a dark hole.
    const half = (D - .6) / 2, rise = 1.05, zc = -.3, wide = W - .1, slope = Math.atan2(rise, half), run = half + .4, slant = run / Math.cos(slope);
    const gable = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-half, 0), new THREE.Vector2(half, 0), new THREE.Vector2(0, rise)]), { depth: W - .5, bevelEnabled: false });
    k.add(0x7d5f40, gable.translate(0, 0, -(W - .5) / 2).rotateY(Math.PI / 2).translate(0, h, zc));
    for (const s of [1, -1]) {
      const drop = s > 0 ? -.14 : 0;                                      // the front slope has slipped
      k.add(0x4c3a2c, B(wide, .09, slant, 0, h + rise - run * Math.tan(slope) / 2 + .04 + drop, zc + s * run / 2, s * slope, 0, s > 0 ? .025 : 0));
      for (let i = 0; i < 6; i++) { const u = (i + .6) / 6.4; k.add(0x3d2e22, B(wide, .05, .08, 0, h + rise - u * run * Math.tan(slope) + .1 + drop, zc + s * u * run, s * slope)); }
      k.add(0xeaf2f8, B(wide * .92, .07, slant * .4, 0, h + rise - run * .22 * Math.tan(slope) + .12 + drop, zc + s * run * .22, s * slope));
    }
    k.add(0x141c28, B(1.1, .06, .95, .95, h + rise - .52, zc + .62, slope));   // the hole
    k.add(0x5a4230, rod(V(-wide / 2, h + rise + .06, zc), V(wide / 2, h + rise - .05, zc), .07, 7)); // crooked ridge
    // Crooked brick chimney with a snow cap.
    k.add(0x7a4a3a, B(.42, 1.25, .42, -1.35, h + .95, -.85, 0, 0, .06));
    k.add(0xeaf2f8, B(.54, .12, .54, -1.42, h + 1.62, -.85, 0, 0, .06));
    k.add(0x2c2018, B(.3, .1, .3, -1.42, h + 1.56, -.85));
    // Icicles along the front eave.
    for (let i = 0; i < 9; i++) k.add(0xcfe8f5, new THREE.ConeGeometry(.035, .3 + (i % 3) * .12, 5).rotateX(Math.PI).translate(-1.9 + i * .48, h - .28, zc + run - .02));
    // Wood pile and a snowman-less stump beside the door.
    for (let i = 0; i < 6; i++) k.add(0x7d5836, new THREE.CylinderGeometry(.08, .08, .85, 7).rotateX(Math.PI / 2).translate(1.55 + (i % 3 - 1) * .19, .1 + Math.floor(i / 3) * .17, D / 2 - .45));
    k.add(0xeaf2f8, B(.7, .09, .7, 1.55, .42, D / 2 - .45));
    // Broken windows: dark panes, one shard left, boards nailed across at angles (merged by colour).
    for (const x of [-1.3, 1.3]) {
      k.add(0x141c28, B(.85, .8, .03, x, 1.65, D / 2 - .585));
      k.add(0xcfe8f5, B(.34, .3, .02, x - .2, 1.85, D / 2 - .565, 0, 0, .4));
      k.add(0x6e5236, B(1.05, .17, .04, x, 1.5, D / 2 - .55, 0, 0, .3));
      k.add(0x63452e, B(1.05, .17, .04, x, 1.85, D / 2 - .55, 0, 0, -.22));
    }
    // The leaning wooden door with planks and a ring handle.
    k.add(0x5a3d26, B(1.05, 2, .05, 0, 1, D / 2 - .585, 0, 0, .035));
    for (const x of [-.32, 0, .32]) k.add(0x4a3220, B(.05, 1.9, .03, x, 1, D / 2 - .55));
    k.into(g);
    const ringHandle = new THREE.Mesh(new THREE.TorusGeometry(.09, .018, 6, 14), paint(0x333333));
    ringHandle.position.set(.36, 1.05, D / 2 - .54); g.add(ringHandle);
    return { group: g, sign: 2.42, top: h + 1.85, doorZ: D / 2 - .6, doorH: 2 };
  },
};

// The building for a venue (unknown venues get the plain house of the first map).
export function buildingFor(venue, paint) {
  const build = STYLES[venue] || STYLES.house;
  return build(paint);
}
export const BUILDING_STYLES = Object.freeze(Object.keys(STYLES));
