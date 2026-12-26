// #2669. Rebuild from 阿中 after #2223:
// git show cb99582bc:public/coaches/man.glb > /tmp/man-2223.glb
// node tools/coach-glb/man_waist.mjs /tmp/man-2223.glb public/coaches/man.glb
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const [input, output] = process.argv.slice(2);
if (!input || !output) throw new Error('usage: node tools/coach-glb/man_waist.mjs input.glb output.glb');
const file = readFileSync(input);
// This also pins the bind pose, packed float positions and weights, byte indices and single skin.
if (createHash('sha256').update(file).digest('hex') !== '6930b31b614e7ef756302da936d504a9162a09a2c5b1a9a674250b2c7cb2f8a0') {
  throw new Error('expected man.glb from #2223');
}
const size = file.readUInt32LE(12), gltf = JSON.parse(file.subarray(20, 20 + size));
function start(index) {
  const a = gltf.accessors[index];
  return 28 + size + (gltf.bufferViews[a.bufferView].byteOffset || 0) + (a.byteOffset || 0);
}
const joint = name => gltf.skins[0].joints.findIndex(id => gltf.nodes[id].name === 'mixamorig:' + name);
const hips = joint('Hips'), thighs = [joint('LeftUpLeg'), joint('RightUpLeg')];

// The vest follows the pelvis, keeping the existing spine blend. The top of the
// shorts needs to follow too, or a gap opens at the back. Ease the transfer in
// over the waistband (bind metres), keeping some give where the hip bends.
// Apply the same curve to the skin underneath so it stays inside the fabric.
function waistband(y) {
  const t = Math.max(0, Math.min(1, (y - .965) / (1.034 - .965)));
  return .85 * t * t * (3 - 2 * t);
}

for (const part of gltf.meshes.flatMap(mesh => mesh.primitives)) {
  const name = gltf.materials[part.material].name;
  if (!['Clothes-tank', 'Clothes-shorts', 'Body'].includes(name)) continue;
  const { POSITION, JOINTS_0, WEIGHTS_0 } = part.attributes;
  const positions = start(POSITION), joints = start(JOINTS_0), weights = start(WEIGHTS_0);
  let changed = 0;
  for (let i = 0; i < gltf.accessors[POSITION].count; i++) {
    const fraction = name === 'Clothes-tank' ? 1 : waistband(file.readFloatLE(positions + 12 * i + 4));
    if (!fraction) continue;
    const j = joints + 4 * i, w = weights + 16 * i, shares = new Map();
    for (let k = 0; k < 4; k++) {
      const value = file.readFloatLE(w + 4 * k);
      if (value > 0) shares.set(file[j + k], value);
    }
    if (!thighs.some(bone => shares.has(bone))) continue;
    for (const bone of thighs) {
      if (!shares.has(bone)) continue;
      const value = shares.get(bone);
      shares.set(bone, value * (1 - fraction));
      shares.set(hips, (shares.get(hips) || 0) + value * fraction);
    }
    const kept = [...shares].filter(([, value]) => value > 0).sort((a, b) => b[1] - a[1]);
    if (kept.length > 4) throw new Error(name + ': too many joints at vertex ' + i);
    for (let k = 0; k < 4; k++) {
      const [bone, value] = kept[k] || [0, 0];
      file[j + k] = bone;
      file.writeFloatLE(value, w + 4 * k);
    }
    changed++;
  }
  console.log(name, changed);
}
writeFileSync(output, file);
