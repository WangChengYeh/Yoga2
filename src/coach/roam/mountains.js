// The mountains round the city (issue 844: 「馬路另一邊是山壁，city 一邊有山一邊面海」): a rock face along the outer side of the
// car's road, green slopes above it, down to the beach at both ends; the sea side stays open. One mesh, no texture, the
// same every time. Only its front is drawn: a camera that comes to stand in the rock looks out through it at the city.
import * as THREE from 'three';
import { ROAD, offRoad, roadAt, roadLength } from './road.js?v=0.18.7';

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
/** Pines on the slopes: [x, y, z, size]. */
export const PINES = Object.freeze(Array.from({ length: 64 }, (_, i) => {
  const d = -4 + ((i * .618034) % 1) * (LENGTH + 8), out = FOOT + 3.4 + ((i * .414214 + .2) % 1) * 17, [x, y, z] = place(d, out);
  return Object.freeze([x, y - .35, z, .85 + (i * .37) % .6]);
}));

/** A camera in the rock or low over the slopes: the pines would stand between it and the city. */
export const inMountain = p => p.y < 22 && offRoad(p.x, p.z) > FOOT && (Math.abs(p.x) > ROAD.x || p.z > ROAD.z);

export function createMountains({ lowPower = false } = {}) {
  const steps = lowPower ? 30 : 56, at = [], tint = [], color = new THREE.Color();
  const d = i => -PAST + (LENGTH + 2 * PAST) * i / steps;
  const ROCK = [0x9a8f80, 0x867b6d, 0xa89c8a], GREEN = [0x7f9f62, 0x6f9156, 0x87a86a];
  for (let i = 0; i < steps; i++) for (let k = 1; k < SHAPE.length; k++) {
    const [a, b, c, e] = [place(d(i), SHAPE[k - 1][0]), place(d(i + 1), SHAPE[k - 1][0]), place(d(i), SHAPE[k][0]), place(d(i + 1), SHAPE[k][0])];
    for (const [n, face] of [[a, c, b], [b, c, e]].entries()) { color.setHex((k < 4 ? ROCK : GREEN)[(i * 2 + k + n) % 3]); for (const p of face) { at.push(...p); tint.push(color.r, color.g, color.b); } }
  }
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); geometry.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3)); geometry.computeVertexNormals();
  const group = new THREE.Group(); group.name = 'Yoga2Mountains';
  const rock = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true })); rock.name = 'Yoga2Rock'; group.add(rock);
  const pines = new THREE.InstancedMesh(new THREE.ConeGeometry(.95, 2.8, 6), new THREE.MeshStandardMaterial({ color: 0x4f7d4c, roughness: .9, flatShading: true }), lowPower ? 32 : PINES.length), m = new THREE.Matrix4();
  for (let i = 0; i < pines.count; i++) { const [x, y, z, s] = PINES[i * (lowPower ? 2 : 1)]; pines.setMatrixAt(i, m.makeScale(s, s, s).setPosition(x, y + 1.4 * s, z)); }
  const all = pines.count; pines.onBeforeRender = (_, __, camera) => { pines.count = inMountain(camera.position) ? 0 : all; };
  group.add(pines); return group;
}
