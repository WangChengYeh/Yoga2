import * as THREE from 'three';

// A dark crease under a side light shows up as a large angle between adjacent normals.
// The face, lower jaw and lip sheet share one region, even when exported separately.
export function faceNormalRoughness(model) {
  const meshes = [];
  model.traverse(o => { if (o.isSkinnedMesh) meshes.push(o); });
  const lips = meshes.find(o => o.material.name === 'LipPatch');
  // As in luna-contour.js, exclude hair cards that also use Head.
  const heads = meshes.filter(o => o.material.name === 'Head' &&
    (!lips || o.geometry.boundingBox.intersectsBox(lips.geometry.boundingBox)));
  if (!heads.length && !lips) { // Older coaches with no named Head material.
    heads.push(meshes.reduce((a, b) => a.geometry.attributes.position.count > b.geometry.attributes.position.count ? a : b));
  }
  if (!heads.length) throw new Error('No face under LipPatch');
  const box = new THREE.Box3();
  for (const o of heads) box.union(new THREE.Box3().setFromBufferAttribute(o.geometry.attributes.position));
  const height = box.max.y - box.min.y, front = box.max.z - .22 * (box.max.z - box.min.z);
  const pieces = lips ? [...heads, lips] : heads;
  // Rest and the speech range in src/coach/watch/mouth.js. Do not change the live model.
  const states = lips ? [[0, 1], [0, .8], [.2, .75], [.4, .7], [.6, .65], [.8, .6]] : [[0, 0]];
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  let worst = 0;
  for (const [open, closed] of states) {
    let sum = 0, count = 0, upperSum = 0, upperCount = 0;
    for (const mesh of pieces) {
      const g = mesh.geometry, { position, normal } = g.attributes, indices = g.index.array;
      const jaw = g.morphAttributes.position?.[mesh.morphTargetDictionary?.mouthOpen];
      const shut = g.morphAttributes.position?.[mesh.morphTargetDictionary?.mouthClosed];
      if (lips && (!jaw || !shut)) throw new Error('Missing mouth morphs on face');
      const band = new Uint8Array(position.count);
      for (let i = 0; i < position.count; i++) {
        const y = position.getY(i) + (open && open * jaw.getY(i)) + (closed && closed * shut.getY(i));
        const z = position.getZ(i) + (open && open * jaw.getZ(i)) + (closed && closed * shut.getZ(i));
        if (y < box.min.y + .55 * height && z > front) band[i] = y > box.min.y + .2 * height ? 2 : 1;
      }
      for (let t = 0; t < indices.length; t++) {
        const i = indices[t], j = indices[t % 3 === 2 ? t - 2 : t + 1];
        if (!band[i] || !band[j]) continue;
        const angle = a.fromBufferAttribute(normal, i).angleTo(b.fromBufferAttribute(normal, j)) * 180 / Math.PI;
        sum += angle; count++;
        if (band[i] === 2 && band[j] === 2) { upperSum += angle; upperCount++; }
      }
    }
    // Keep the old 20–55% check too: extra smooth lip triangles must not hide creased cheeks.
    worst = Math.max(worst, upperSum / upperCount, sum / count);
  }
  return +worst.toFixed(2);
}
