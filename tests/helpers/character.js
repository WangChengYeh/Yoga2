import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { prepareStandingCoach } from '../../src/coach/lesson/rig.js';
import { inspectHumanoidRig } from '../../src/coach/lesson/humanoid-rig.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { easeShelf } from './ease-shelf.js';

export async function loadCharacter(path = 'public/models/luna-v2.glb') {
  const original = readFileSync(path);
  const jsonLength = original.readUInt32LE(12);
  const json = JSON.parse(original.subarray(20, 20 + jsonLength).toString());
  // GPU-free geometry test: retain all geometry/skin buffers; omit texture decoding.
  delete json.images; delete json.textures;
  // Keep material names so the same face surfaces can be found here and in the app.
  if (json.materials) json.materials = json.materials.map(({ name }) => ({ name }));
  let jsonBytes = Buffer.from(JSON.stringify(json));
  jsonBytes = Buffer.concat([jsonBytes, Buffer.alloc((4 - jsonBytes.length % 4) % 4, 32)]);
  const binChunk = original.subarray(20 + jsonLength);
  const header = Buffer.alloc(20);
  header.writeUInt32LE(0x46546c67, 0); header.writeUInt32LE(2, 4);
  header.writeUInt32LE(20 + jsonBytes.length + binChunk.length, 8);
  header.writeUInt32LE(jsonBytes.length, 12); header.writeUInt32LE(0x4e4f534a, 16);
  const buffer = Buffer.concat([header, jsonBytes, binChunk]);
  const gltf = await new GLTFLoader().parseAsync(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength), '');

  // A coach one changes to comes into the app through glb-avatar.js, which gives her joints their plain names, and only
  // those. Tested without it, 阿中's fingers were found here and not in the app (issue 910).
  if (path.includes('/coaches/')) for (const [name, bone] of inspectHumanoidRig(gltf.scene).bones) bone.name = name;
  gltf.scene.userData.easeShelf = easeShelf();
  return gltf.scene;
}
export function position(model, suffix) {
  let bone;
  model.traverse((object) => { if (object.isBone && object.name.endsWith(suffix)) bone = object; });
  assert.ok(bone, `missing bone: ${suffix}`);
  return bone.getWorldPosition(new THREE.Vector3());
}
export function skinCenter(model, part) {
  const sum = new THREE.Vector3(); let count = 0;
  model.updateMatrixWorld(true);
  model.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return;
    const indices = mesh.geometry.attributes.skinIndex;
    const weights = mesh.geometry.attributes.skinWeight;
    for (let vertex = 0; vertex < indices.count; vertex++) {
      for (let slot = 0; slot < 4; slot++) {
        if (mesh.skeleton.bones[indices.getComponent(vertex, slot)].name.endsWith(part) && weights.getComponent(vertex, slot) > .7) {
          sum.add(mesh.getVertexPosition(vertex, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld));
          count++; break;
        }
      }
    }
  });
  assert.ok(count > 0, `${part} has actual weighted skin vertices`);
  return sum.divideScalar(count);
}


const ready = new Map();
/** A coach ready to pose, { model, pose }: made once for a test file and used by all its tests, as the app goes from lesson to lesson with one
 *  coach. Preparing her goes over all her points (Luna: 0.5 to 1.4 s on a Mac, issue 2148). A test that turns, moves or changes her makes its own. */
export async function readyCoach(path = 'public/models/luna-v2.glb') {
  if (!ready.has(path)) ready.set(path, loadCharacter(path).then((model) => ({ model, pose: prepareStandingCoach(model) })));
  return ready.get(path);
}
