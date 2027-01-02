// Compare ring centres in world space. Positive rise means a tip points up.
import { Vector3 } from 'three';
import { loadCharacter } from '../../../tests/helpers/character.js';
import { prepareStandingCoach } from '../../../src/coach/lesson/rig.js';
import { coachMotionAt } from '../../../src/coach/lesson/course.js';

for (const file of process.argv.slice(2)) {
  const model = await loadCharacter(file), pose = prepareStandingCoach(model), meshes = {};
  model.traverse((o) => { if (o.isSkinnedMesh) meshes[o.material.name] = o; });
  for (const id of ['y1-fold', 'y1-child']) {
    pose(20, id, coachMotionAt(id, 20));
    model.updateMatrixWorld(true);
    const heights = [], rise = [], hips = model.getObjectByName('Hips').getWorldPosition(new Vector3());
    for (const start of [6271, 6491, 6711, 6931, 7579, 7799, 8019, 8239, 18625, 21069]) {
      const mesh = start > 10000 ? meshes.front : meshes.back;
      const slim = start === 6931 || start === 8239, n = slim ? 8 : 10, end = slim ? 18 : 21;
      const ring = (row) => {
        let total = 0;
        for (let i = 0; i < n; i++) total += mesh.getVertexPosition(start + row * n + i, new Vector3()).applyMatrix4(mesh.matrixWorld).y;
        return total * 100 / n;
      };
      heights.push(ring(end) - hips.y * 100);
      rise.push(ring(end) - ring(end - 6));
    }
    console.log(file, id, '20s, highest tip above hips (cm)', Math.max(...heights).toFixed(1), 'max rise over last six intervals (cm)', Math.max(...rise).toFixed(1));
  }
}
