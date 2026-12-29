// Compare projected outer silhouettes along the straight femur, sampled every mm.
import { loadCharacter } from '../../../tests/helpers/character.js';
import { bentCoach } from '../../../tests/helpers/bent-body.js';

function outline(coach, side, time) {
  coach.stand();
  coach.hold('y1-warrior-2', time);
  const origin = coach.joint(side + 'UpLeg');
  const axis = coach.joint(side + 'Leg').sub(origin);
  axis.z = 0;
  axis.normalize();
  const triangles = coach.part(['Hips', 'Spine', side + 'UpLeg', side + 'Leg']);
  const points = new Map();
  for (const [index, p] of coach.skin(triangles)) {
    p.sub(origin);
    const out = (axis.y * p.x - axis.x * p.y) * (side === 'Right' ? 1 : -1);
    points.set(index, [p.dot(axis), out]);
  }
  const edge = Array(211).fill(-Infinity);
  for (const tri of triangles) for (let k = 0; k < 3; k++) {
    const [x, y] = points.get(tri[k]), [r, s] = points.get(tri[(k + 1) % 3]);
    if (x >= r) continue;
    for (let d = Math.max(0, Math.ceil(x)); d <= Math.min(210, r); d++) {
      edge[d] = Math.max(edge[d], y + (d - x) / (r - x) * (s - y));
    }
  }
  if (!edge.every(Number.isFinite)) throw Error('Incomplete hip contour');
  return edge;
}

const baseline = {};
for (const file of process.argv.slice(2)) {
  const coach = bentCoach(await loadCharacter(file));
  for (const [side, time] of [['Right', 54.5], ['Left', 19.5]]) {
    const edge = outline(coach, side, time);
    baseline[side] ??= edge;
    const diff = edge.map((v, i) => Math.abs(v - baseline[side][i]));
    const mean = diff.reduce((a, b) => a + b) / diff.length;
    console.log(file, side, time, 'mean/max absolute offset (mm)', mean.toFixed(2), Math.max(...diff).toFixed(2));
  }
}
