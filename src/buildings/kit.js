// What the buildings on the town map are made of: boxes, panes, rods, roofs. One building is one file beside this one
// (src/buildings/README.md). All of it lies inside the lot (level-layout.js TOWN.building: W wide, D deep, its front
// towards +z, the door at the front's middle). Roofs have real parts (the person, 2026-12-12: 「整個街道房子屋頂太陽春」):
// eaves, ridges, rows of tiles, trim, a top ornament; each colour is one merged mesh (roof()), so a building stays a
// handful of draw calls. paint(color, options) gives a material (grey when the level is closed); every geometry and
// material is the building's own, freed with it (flow/level-gates.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TOWN } from '../coach/roam/level-layout.js?v=0.19.129';

export const { w: W, d: D } = TOWN.building;
export const box = (paint, color, sx, sy, sz, x, y, z, options) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), paint(color, options)); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; };
export const flat = (paint, color, sx, sz, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), paint(color)); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; return m; };
export const pane = (paint, color, sx, sy, x, y, z, options) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(sx, sy), paint(color, options)); m.position.set(x, y, z); return m; };
export const door = (paint, x = 0, h = 2.1, color = 0x6b4a32) => pane(paint, color, 1.1, h, x, h / 2, D / 2 + .012);
export const windowsOn = (paint, g, y, xs, z = D / 2 + .012) => { for (const x of xs) g.add(pane(paint, 0x9fc7de, .8, .7, x, y, z)); };

export const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
export const B = (sx, sy, sz, x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.BoxGeometry(sx, sy, sz).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
// A round rod from p to q.
export const rod = (p, q, r, seg = 6) => { const d = q.clone().sub(p), L = d.length(); return new THREE.CylinderGeometry(r, r, L, seg).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())).translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2); };
// Pieces gathered by colour, then one mesh per colour.
export function roof(paint) {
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
export function hip(kit, { a, b, y0, y1, k = 0, z = 0, rows = 4, tile, ridge, eave }) {
  kit.add(tile, new THREE.CylinderGeometry(k, 1, y1 - y0, 4, 1, true).rotateY(Math.PI / 4).scale(a * Math.SQRT2, 1, b * Math.SQRT2).translate(0, (y0 + y1) / 2, z));
  const at = (u, sx, sz, out = 1) => V(sx * a * (1 - u * (1 - k)) * out, y0 + u * (y1 - y0) + (out - 1) * 2, z + sz * b * (1 - u * (1 - k)) * out);
  const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  for (const [sx, sz] of corners) kit.add(ridge, rod(at(0, sx, sz), at(1, sx, sz), .055));
  for (let i = 1; i < rows; i++) for (let c = 0; c < 4; c++) kit.add(ridge, rod(at(i / rows, ...corners[c], 1.012), at(i / rows, ...corners[(c + 1) % 4], 1.012), .022, 4));
  for (let c = 0; c < 4; c++) { kit.add(eave, rod(at(0, ...corners[c]).setY(y0 - .05), at(0, ...corners[(c + 1) % 4]).setY(y0 - .05), .07, 4)); if (k > 0) kit.add(ridge, rod(at(1, ...corners[c]), at(1, ...corners[(c + 1) % 4]), .05)); }
}
// The walls at a house's sides and back are seen from most of the town, and they were bare (the person, 2026-12-17: 「整個城市要非常
// 漂亮」): windows with a frame, each with a box of flowers under it. For a house with straight walls (interface 1.5).
/** w, d: the walls' width and depth; z: their middle; y: the windows' middle. frame, glass, box, blooms: their colours. sides, back: how many windows there. */
export function windowsRound(paint, g, { w, d, z = 0, y = 1.5, frame = 0xffffff, glass = 0x9fd0e6, box = 0x8a5a3a, blooms = 0xff7d9c, sides = 2, back = 3, size = [.62, .8] }) {
  const k = roof(paint), panes = [], [a, b] = size, knob = (r, x, py, pz) => new THREE.IcosahedronGeometry(r, 0).translate(x, py, pz);
  // One window in the plane z = 0, looking to +z; `turn` and `at` put it on its wall.
  const put = (turn, x, pz) => { const on = geometry => geometry.rotateY(turn).translate(x, y, pz), t = .06;
    k.add(frame, ...[B(a + 2 * t, t, .08, 0, b / 2 + t / 2, 0), B(a + 2 * t, t, .08, 0, -b / 2 - t / 2, 0), B(t, b, .08, -a / 2 - t / 2, 0, 0), B(t, b, .08, a / 2 + t / 2, 0, 0), B(.035, b, .05, 0, 0, 0), B(a, .035, .05, 0, .1, 0)].map(on));
    panes.push(on(new THREE.PlaneGeometry(a, b).translate(0, 0, .012)));
    k.add(box, on(B(a + .16, .15, .2, 0, -b / 2 - .16, .12)));
    k.add(0x5f9447, ...[-.28, -.02, .25].map(dx => on(knob(.1, dx, -b / 2 - .05, .13)))); k.add(blooms, ...[-.33, -.15, .03, .2, .34].map((dx, i) => on(knob(.055, dx, -b / 2 + .015 + (i % 2) * .035, .16))));
  };
  const spread = (n, long) => Array.from({ length: n }, (_, i) => (i + .5) / n * long - long / 2);
  for (const s of [-1, 1]) for (const dz of spread(sides, d * .94)) put(s * Math.PI / 2, s * w / 2, z + dz);
  for (const x of spread(back, w * .96)) put(Math.PI, x, z - d / 2);
  k.add(glass, ...panes); k.into(g); return g;
}
// The same "random" numbers every time: start them with seedRand(n) in a building that uses rand().
let seed = 1; export const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), seedRand = n => { seed = n; };
