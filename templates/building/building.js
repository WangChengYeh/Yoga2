// __NAME__: what its building looks like on the town map. Seen from high up and in front, so the roof matters most.
import * as THREE from 'three';
import { box, windowsOn, V, B, rod, roof, hip, W, D } from './kit.js?v=0.0.0';

export default function __FN__(paint) {
  const g = new THREE.Group(), h = 2.6;                                           // h: the walls' height
  g.add(box(paint, 0xf1e7d3, W - .4, h, D - .6, 0, h / 2, -.3));                   // walls
  windowsOn(paint, g, 1.5, [-1.5, 1.5], D / 2 - .588);
  // The roof: four slopes of tiles with ridges and eaves, and something on top that says what is inside.
  const k = roof(paint);
  hip(k, { a: W / 2 + .05, b: D / 2 - .05, y0: h, y1: h + 1.1, z: -.3, rows: 4, tile: 0x2f7f8f, ridge: 0x1d5562, eave: 0xf6e9c8 });
  k.add(0xf2c14e, new THREE.SphereGeometry(.22, 14, 10).translate(0, h + 1.3, -.3), rod(V(0, h + 1.0, -.3), V(0, h + 1.2, -.3), .05));
  k.add(0xf2c14e, B(W - .2, .1, .08, 0, h - .12, D / 2 - .56));                    // a band over the door
  k.into(g);
  // sign: how high the board over the door hangs; top: the board on the roof; doorZ: the wall the door is in.
  return { group: g, sign: 2.36, top: h + 1.75, doorZ: D / 2 - .6, doorH: 1.75 };
}
