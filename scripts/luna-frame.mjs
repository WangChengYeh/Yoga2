// node scripts/luna-frame.mjs: writes src/coach/watch/luna-frame-data.js from public/models/luna-v2.glb: her joints at rest and the outermost points
// of her skin on each (what lesson/rig.js measures her by), without the picture. Run it again when her model changes (tests/luna-frame.test.js says so).
import { readFileSync, writeFileSync } from 'node:fs';
import { calibrationPosition } from '../src/coach/lesson/luna-bend.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** A coach's GLB without its textures, for measuring. */
export async function figureOf(path) {
  const file = readFileSync(path), size = file.readUInt32LE(12), json = JSON.parse(file.subarray(20, 20 + size).toString());
  delete json.images; delete json.textures; delete json.materials;
  for (const mesh of json.meshes) for (const part of mesh.primitives) delete part.material;
  let text = Buffer.from(JSON.stringify(json)); text = Buffer.concat([text, Buffer.alloc((4 - text.length % 4) % 4, 32)]);
  const rest = file.subarray(20 + size), head = Buffer.alloc(20);
  [0x46546c67, 2, 20 + text.length + rest.length, text.length, 0x4e4f534a].forEach((v, i) => head.writeUInt32LE(v, i * 4));
  const all = Buffer.concat([head, text, rest]);
  return (await new GLTFLoader().parseAsync(all.buffer.slice(all.byteOffset, all.byteOffset + all.byteLength), '')).scene;
}
const round = n => Math.round(n * 1e5) / 1e5 + 0; // never -0
export function frameOf(model) {
  model.updateMatrixWorld(true);
  const nodes = [], at = new Map(), bones = [];
  model.traverse(o => { if (o.isMesh || o !== model && !at.has(o.parent)) return; at.set(o, nodes.length); if (o.isBone) bones.push(o);
    nodes.push([o.name, o.isBone ? 1 : 0, o === model ? -1 : at.get(o.parent), ...[...o.position.toArray(), ...o.quaternion.toArray(), ...o.scale.toArray()].map(round)]); });
  // Of the skin: the outermost points of every bone's part, 26 ways, in its own frame and in the room's.
  const skin = [], v = new THREE.Vector3();
  model.traverse(o => { if (!o.isSkinnedMesh) return; const { skinIndex, skinWeight, position } = o.geometry.attributes;
    const calibrated = calibrationPosition(o.geometry);
    for (let i = 0; i < position.count; i++) {
      if (calibrated === position) o.getVertexPosition(i, v);
      else o.applyBoneTransform(i, v.fromBufferAttribute(calibrated, i));
      v.applyMatrix4(o.matrixWorld); const by = [];
      for (let c = 0; c < 4; c++) { const w = skinWeight.getComponent(i, c); if (w > .001) by.push([at.get(o.skeleton.bones[skinIndex.getComponent(i, c)]), w]); }
      skin.push({ p: v.toArray(), by }); } });
  const kept = new Set(), ways = []; for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) ways.push(new THREE.Vector3(x, y, z).normalize());
  const outermost = (list, turn) => { for (const way of ways) { const w = way.clone().applyQuaternion(turn); let best = null, far = -Infinity; for (const s of list) { const d = s.p[0] * w.x + s.p[1] * w.y + s.p[2] * w.z; if (d > far) { far = d; best = s; } } if (best) kept.add(best); } };
  outermost(skin, new THREE.Quaternion());
  for (const b of bones) {
    const weight = s => s.by.reduce((sum, [i, w]) => sum + (i === at.get(b) ? w : 0), 0), mine = skin.filter(s => weight(s) >= .5), turn = b.getWorldQuaternion(new THREE.Quaternion()), joint = b.getWorldPosition(new THREE.Vector3());
    outermost(mine, new THREE.Quaternion()); outermost(mine, turn);
    if (/Leg$/.test(b.name)) outermost(mine.filter(s => joint.distanceTo(v.fromArray(s.p)) < .12), turn); // the knee (rig.js: what a shin rests on)
    // Tree places the sole along the inner thigh. Global extrema alone miss
    // the contact surface and rig.js falls back to an older foot length.
    if (/UpLeg$/.test(b.name)) {
      const knee = b.children.find(child => /Leg$/.test(child.name)).getWorldPosition(new THREE.Vector3());
      const up = joint.clone().sub(knee), length = up.length();
      up.normalize();
      const inward = new THREE.Vector3(-Math.sign(joint.x), 0, 0).projectOnPlane(up).normalize();
      const bins = new Array(20); // TREE_BINS in rig.js
      for (const s of mine) {
        v.fromArray(s.p).sub(knee);
        const i = Math.floor(v.dot(up) / length * bins.length), d = v.dot(inward);
        if (i >= 0 && i < bins.length && Math.abs(v.z) < length * .09 && d > (bins[i]?.d ?? 0)) bins[i] = { s, d };
      }
      bins.forEach(({ s }) => kept.add(s));
    }
  }
  return { nodes, skin: [...kept].map(s => [...s.p.map(round), ...s.by.flatMap(([i, w]) => [i, Math.round(w * 1e3) / 1e3])]) };
}
if (process.argv[1]?.endsWith('luna-frame.mjs')) {
  const { nodes, skin } = frameOf(await figureOf('public/models/luna-v2.glb')), lines = list => list.map(row => JSON.stringify(row)).join(',\n');
  writeFileSync('src/coach/watch/luna-frame-data.js', `// Made by scripts/luna-frame.mjs from public/models/luna-v2.glb; not edited by hand.
// NODES: name, is it a bone, its parent's row (−1: none), position (3), quaternion (4), scale (3). SKIN: where it is at rest (3), then node row and weight, up to four times.
export const NODES = [\n${lines(nodes)}];\nexport const SKIN = [\n${lines(skin)}];\n`);
  console.log(`${nodes.length} joints, ${skin.length} points of skin`);
}
