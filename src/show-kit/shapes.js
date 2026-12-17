// Animals out of round shapes, each point with its own colour: no picture and no model to fetch, and a whole body is one draw call
// (kitten.js, sea-life.js). part(geometry, colour or (x, y, z) => colour where the point then is, [x, y, z], { turn, scale }).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

let material = null;
const fur = () => (material ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92 }));

// One shape, moved to its place, each point coloured by color(x, y, z) where it then is (or one colour).
const c = new THREE.Color();
export const part = (geometry, color, [x, y, z] = [0, 0, 0], { turn = [0, 0, 0], scale = [1, 1, 1] } = {}) => {
  const g = geometry.index ? geometry.toNonIndexed() : geometry; g.deleteAttribute('uv');
  g.scale(...scale).rotateX(turn[0]).rotateY(turn[1]).rotateZ(turn[2]).translate(x, y, z);
  const p = g.attributes.position, out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { c.setHex(typeof color === 'function' ? color(p.getX(i), p.getY(i), p.getZ(i)) : color); c.toArray(out, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(out, 3)); return g;
};
export const ball = (r = 1, w = 10, h = 7) => new THREE.SphereGeometry(r, w, h), limb = (r, l) => new THREE.CapsuleGeometry(r, l, 3, 7);
/** A smooth body round a line: rings = [[x, y, z, half width, half height], …] from one end to the other, rounded between them. */
export const body = (rings, along = 40, round = 28) => {
  const line = new THREE.CatmullRomCurve3(rings.map(r => new THREE.Vector3(r[0], r[1], r[2]))), size = new THREE.CatmullRomCurve3(rings.map(r => new THREE.Vector3(r[3], r[4], 0))), at = [], index = [], side = new THREE.Vector3(1, 0, 0), up = new THREE.Vector3(), way = new THREE.Vector3(), p = new THREE.Vector3();
  for (let i = 0; i <= along; i++) { const u = i / along, r = size.getPoint(u); line.getPoint(u, p); line.getTangent(u, way); up.crossVectors(way, side).normalize(); for (let k = 0; k < round; k++) { const a = k / round * Math.PI * 2, x = Math.cos(a) * Math.max(.001, r.x), y = Math.sin(a) * Math.max(.001, r.y); at.push(p.x + x, p.y + up.y * y, p.z + up.z * y); } }
  for (let i = 0; i < along; i++) for (let k = 0; k < round; k++) { const a = i * round + k, b = i * round + (k + 1) % round; index.push(a, b, a + round, b, b + round, a + round); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(index); g.computeVertexNormals(); return g;
};
export const mesh = list => { const m = new THREE.Mesh(mergeGeometries(list), fur()); m.castShadow = m.receiveShadow = true; return m; };
