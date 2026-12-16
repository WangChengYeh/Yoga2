// What the buildings on the town map are made of: boxes, panes, rods, roofs. One building is one file beside this one
// (src/buildings/README.md). All of it lies inside the lot (level-layout.js TOWN.building: W wide, D deep, its front
// towards +z, the door at the front's middle). Roofs have real parts (the person, 2026-12-12: 「整個街道房子屋頂太陽春」):
// eaves, ridges, rows of tiles, trim, a top ornament; each colour is one merged mesh (roof()), so a building stays a
// handful of draw calls. paint(color, options) gives a material (grey when the level is closed); every geometry and
// material is the building's own, freed with it (flow/level-gates.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TOWN } from '../coach/roam/level-layout.js?v=0.17.111';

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
// The same "random" numbers every time: start them with seedRand(n) in a building that uses rand().
let seed = 1; export const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), seedRand = n => { seed = n; };
