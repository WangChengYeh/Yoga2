// 瞭望鐵塔 (issue 918): the one tall thing in the town: a red iron tower over a small ticket house, a lift up its side, a deck and a mast.
import * as THREE from 'three';
import { box, windowsOn, V, B, rod, roof, hip, W, D } from './kit.js?v=0.18.25';

export default function tower(paint) {
  const g = new THREE.Group(), h = 2.3, z = -.3, high = 10.6 /* lower than it is inside (tower-spots.js): its roof would cover her on the street behind it from the map's camera */, IRON = 0xc8452f, half = y => .5 + 1 * Math.pow(1 - Math.min(1, y / high), 2.2);
  g.add(box(paint, 0xf3ead8, W - .9, h, D - .6, 0, h / 2, z)); windowsOn(paint, g, 1.4, [-1.35, 1.35], D / 2 - .588);
  const k = roof(paint); hip(k, { a: W / 2 - .2, b: D / 2 - .1, y0: h, y1: h + .5, k: .06, z, rows: 2, tile: 0x2f6f86, ridge: 0x245668, eave: 0xf6e9c8 });
  const corner = (y, i) => V(half(y) * [1, 1, -1, -1][i % 4], y, z + half(y) * [1, -1, -1, 1][i % 4]), levels = [h, 3.9, 5.3, 6.6, 7.8, 8.9, 9.8, high];
  for (let n = 1; n < levels.length; n++) for (let i = 0; i < 4; i++) { const a = levels[n - 1], b = levels[n]; k.add(IRON, rod(corner(a, i), corner(b, i), .075), rod(corner(b, i), corner(b, i + 1), .045), rod(corner(a, i), corner(b, i + 1), .035)); }
  // The lift beside it, half way up, and the deck under its small roof.
  k.add(0xd5dde0, ...[-.3, .3].map(s => rod(V(-1.62, h, z + s), V(-1.62, high, z + s), .04))); k.add(0xbfe4ee, B(.6, .9, .6, -1.3, 6.4, z));
  k.add(IRON, B(3.2, .16, 3, 0, high, z)); k.add(0xd5dde0, ...[[0, 1.45, 3.1, .05], [0, -1.45, 3.1, .05], [1.55, 0, .05, 2.9], [-1.55, 0, .05, 2.9]].flatMap(([x, d, w, l]) => [B(w, .05, l, x, high + .7, z + d), B(w, .05, l, x, high + .4, z + d)]));
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.add(IRON, rod(V(a * 1.5, high, z + b * 1.4), V(a * 1.5, high + 1.7, z + b * 1.4), .05));
  hip(k, { a: 1.75, b: 1.65, y0: high + 1.7, y1: high + 2.5, k: .1, z, rows: 2, tile: 0xf3ead8, ridge: IRON, eave: IRON }); k.add(IRON, rod(V(0, high + 2.4, z), V(0, high + 3.4, z), .05));
  k.into(g);
  return { group: g, sign: 2.2, top: high + 2.5, doorZ: D / 2 - .6, doorH: 1.75 };
}
