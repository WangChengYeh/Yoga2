// Offline fit input. Sample the existing C5 contact driver BEFORE adding the
// sweep. Seconds select calibration frames only. Playback uses knee degrees.
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { loadCharacter } from '../../../../tests/helpers/character.js';
import { prepareStandingCoach } from '../../../../src/coach/lesson/rig.js';
import { coachMotionAt } from '../../../../src/coach/lesson/course.js';
import { prepareStandingC5 } from './standing.mjs';

const model = await loadCharacter(process.argv[2]);
const original = JSON.parse(readFileSync(new URL('./body.json', import.meta.url)));
const pose = prepareStandingC5(model, (m) => prepareStandingCoach(m, { easeSkin: true }), original);
pose(0, 'y1-mountain', coachMotionAt('y1-mountain', 0));
model.updateMatrixWorld(true);
let mesh;
model.traverse((o) => {
  if (o.isSkinnedMesh && o.material.name === 'Body') mesh = o;
});
const {
  index,
  attributes: { position, skinIndex, skinWeight },
} = mesh.geometry;
const parts = Array.from({ length: position.count }, (_, i) => {
  let best = 0;
  for (let j = 1; j < 4; j++) if (skinWeight.getComponent(i, j) > skinWeight.getComponent(i, best)) best = j;
  return mesh.skeleton.bones[skinIndex.getComponent(i, best)].name;
});
const rows = [];
for (const side of ['Right', 'Left']) {
  for (const time of [4.7, 4.9, 5.05, 5.25, 5.5, 5.75, 6, 6.25, 6.5, 6.75, 7]) {
    const id = 'y1-tree',
      t = side === 'Right' ? time : time + 31;
    pose(t, id, coachMotionAt(id, t));
    model.updateMatrixWorld(true);
    const joint = (name) =>
      model
        .getObjectByName(side + name)
        .getWorldPosition(new Vector3())
        .multiplyScalar(1000)
        .toArray();
    const point = (i) =>
      mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld).multiplyScalar(1000);
    const data = [];
    for (let i = 0; i < parts.length; i++) {
      if (!/(Leg|Foot|Toe)/.test(parts[i])) continue;
      const p = point(i),
        v = new Vector3().fromBufferAttribute(position, i),
        basis = [];
      // Numerical map of a 1 mm bind displacement through the posed skin.
      for (let h = 0; h < 3; h++) {
        position.setComponent(i, h, v.getComponent(h) + 0.001);
        basis.push(...point(i).sub(p).toArray());
        position.setComponent(i, h, v.getComponent(h));
      }
      data.push([i, ...v.multiplyScalar(1000).toArray(), ...p.toArray(), ...basis, parts[i]]);
    }
    rows.push([id, side, ['UpLeg', 'Leg', 'Foot'].map(joint), data]);
  }
}
console.log(JSON.stringify([Array.from(index.array), rows]));
