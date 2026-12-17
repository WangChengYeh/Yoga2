// The mountains round the city (issue 844: 「馬路另一邊是山壁，city 一邊有山一邊面海」): a rock face along the outer side of the
// car's road, green slopes above it, down to the beach at both ends; the sea side stays open. No textures, the same
// every time. Three sides: the one a camera comes to stand in is not drawn, so it looks out over the city.
import * as THREE from 'three';
import { ROAD, offRoad, roadAt, roadLength } from './road.js?v=0.18.10';

const PAST = 10;                                     // it runs on this far past the road's ends, falling to the sand
export const FOOT = ROAD.width / 2 + .9;             // the rock's foot: metres from the road's middle
const SHAPE = [[FOOT, -.15], [FOOT + .5, 2.4], [FOOT + 1.2, 5], [FOOT + 3, 6.2], [FOOT + 7, 9], [FOOT + 13, 12.5], [FOOT + 22, 15], [FOOT + 38, 9], [FOOT + 55, -.5]];
const LENGTH = roadLength();
const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
/** The ground's height `out` metres outside the road's middle, d metres along it. */
export function heightAt(d, out) {
  let i = 1; while (i < SHAPE.length - 1 && SHAPE[i][0] < out) i++;
  const [a, ha] = SHAPE[i - 1], [b, hb] = SHAPE[i], h = ha + (hb - ha) * Math.max(0, Math.min(1, (out - a) / (b - a)));
  const wave = 1 + .2 * Math.sin(d * .23 + 1) + .12 * Math.sin(d * .71 + out * .4) + .07 * Math.sin(d * 1.9 + out);
  return h <= 0 ? h : h * wave * smooth((d + PAST) / 13) * smooth((LENGTH + PAST - d) / 13);
}
const place = (d, out) => { const p = roadAt(d), o = out + (out > FOOT && out < FOOT + 30 ? .35 * Math.sin(d * 1.3 + out * 2) : 0); return [p.x - o * Math.cos(p.heading), heightAt(d, out), p.z + o * Math.sin(p.heading)]; };
/** Which of the three sides d metres along the road belongs to: 0 west, 1 south, 2 east (they meet in the corners). */
const CORNERS = [(ROAD.z - ROAD.corner - ROAD.end) + ROAD.corner * Math.PI / 4, LENGTH - (ROAD.z - ROAD.corner - ROAD.end) - ROAD.corner * Math.PI / 4];
export const sideAt = d => (d < CORNERS[0] ? 0 : d < CORNERS[1] ? 1 : 2);
/** The side a camera stands in, or low over the slopes of: it would stand between the camera and the city. -1: none. */
export function sideOver(p) {
  if (p.y > 22 || offRoad(p.x, p.z) < FOOT || !(Math.abs(p.x) > ROAD.x || p.z > ROAD.z)) return -1;
  return p.z - ROAD.z > Math.abs(p.x) - ROAD.x ? 1 : p.x < 0 ? 0 : 2;
}
/** Pines on the slopes: [x, y, z, size, side]. */
export const PINES = Object.freeze(Array.from({ length: 64 }, (_, i) => {
  const d = -4 + ((i * .618034) % 1) * (LENGTH + 8), out = FOOT + 3.4 + ((i * .414214 + .2) % 1) * 17, [x, y, z] = place(d, out);
  return Object.freeze([x, y - .35, z, .85 + (i * .37) % .6, sideAt(d)]);
}));

export function createMountains({ lowPower = false } = {}) {
  const steps = lowPower ? 30 : 56, sides = [0, 1, 2].map(() => ({ at: [], tint: [] })), color = new THREE.Color();
  const d = i => -PAST + (LENGTH + 2 * PAST) * i / steps;
  const ROCK = [0x9a8f80, 0x867b6d, 0xa89c8a], GREEN = [0x7f9f62, 0x6f9156, 0x87a86a];
  for (let i = 0; i < steps; i++) for (let k = 1; k < SHAPE.length; k++) {
    const { at, tint } = sides[sideAt(d(i + .5))], [a, b, c, e] = [place(d(i), SHAPE[k - 1][0]), place(d(i + 1), SHAPE[k - 1][0]), place(d(i), SHAPE[k][0]), place(d(i + 1), SHAPE[k][0])];
    for (const [n, face] of [[a, c, b], [b, c, e]].entries()) { color.setHex((k < 4 ? ROCK : GREEN)[(i * 2 + k + n) % 3]); for (const p of face) { at.push(...p); tint.push(color.r, color.g, color.b); } }
  }
  const group = new THREE.Group(), stone = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }), green = new THREE.MeshStandardMaterial({ color: 0x4f7d4c, roughness: .9, flatShading: true }), cone = new THREE.ConeGeometry(.95, 2.8, 6), m = new THREE.Matrix4(); group.name = 'Yoga2Mountains';
  sides.forEach(({ at, tint }, side) => {
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); geometry.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3)); geometry.computeVertexNormals();
    const rock = new THREE.Mesh(geometry, stone); rock.name = 'Yoga2Rock'; rock.onBeforeRender = (_, __, camera) => geometry.setDrawRange(0, sideOver(camera.position) === side ? 0 : Infinity);
    const mine = PINES.filter((p, i) => p[4] === side && (!lowPower || i % 2 === 0)), pines = new THREE.InstancedMesh(cone, green, mine.length);
    mine.forEach(([x, y, z, s], i) => pines.setMatrixAt(i, m.makeScale(s, s, s).setPosition(x, y + 1.4 * s, z)));
    pines.onBeforeRender = (_, __, camera) => { pines.count = sideOver(camera.position) === side ? 0 : mine.length; };
    group.add(rock, pines);
  });
  return group;
}
