// Project the actual standing skin. All lengths are percentages of standing height.
import { loadCharacter } from '../../../tests/helpers/character.js';
import { prepareStandingCoach } from '../../../src/coach/lesson/rig.js';
import { Box3, Vector3 } from 'three';

for (const path of process.argv.slice(2)) {
  const model = await loadCharacter(path);
  prepareStandingCoach(model)(0);
  model.updateMatrixWorld(true);
  const box = new Box3().setFromObject(model, true), height = box.max.y - box.min.y;
  const hip = model.getObjectByName('Hips').getWorldPosition(new Vector3());
  const hair = new Box3(), tail = new Box3(), fin = new Box3(), p = new Vector3();
  model.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return;
    const name = mesh.material.name;
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      const wave = (name === 'back' && (i < 8887 || i >= 11009)) ||
        (name === 'front' && ((i >= 18625 && i < 18845) || (i >= 21069 && i < 21289)));
      const fluke = name === 'front' && i >= 33667;
      if (!(wave || fluke || name === 'blue' || (name === 'rim' && i >= 2411))) continue;
      mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld);
      (wave ? hair : tail).expandByPoint(p);
      if (fluke) fin.expandByPoint(p);
    }
  });
  const percent = (n) => (100 * n / height).toFixed(1);
  console.log(path, {
    backWidth: percent(hair.max.x - hair.min.x), hairEnd: percent(box.max.y - hair.min.y),
    hairDepth: percent(hip.z - hair.min.z), tailDepth: percent(hip.z - tail.min.z),
    tailBottom: percent(box.max.y - tail.min.y), sideFinWidth: percent(fin.max.z - fin.min.z)
  });
}
