import { Vector3 } from 'three';
import { loadCharacter } from '../../../../tests/helpers/character.js';
import { prepareStandingCoach } from '../../../../src/coach/lesson/rig.js';
import nightclub from '../../../../src/shows/nightclub.js';
import { songDanceAt } from '../../../../src/show-kit/dance-party.js';

// Three rings of Luna J4's right biceps, 26, 37 and 53 mm above the elbow.
// Frontal projection relative to her own frame. No camera or lighting changes.
export async function sample() {
  const model = await loadCharacter(), pose = prepareStandingCoach(model);
  const song = nightclub.songs.find(s => s.id === 'street-crown');
  let mesh;
  model.traverse(o => { if (o.isSkinnedMesh && o.material.name === 'Body') mesh = o; });
  const point = i => mesh.localToWorld(mesh.getVertexPosition(i, new Vector3()));
  return t => {
    const { d } = songDanceAt(song, t, 'luna');
    pose(0, 'reach', { armAngle: .14, lean: 0, depth: 0, dance: d });
    model.updateMatrixWorld(true);
    const p = [3881, 3687, 3686].map(i => point(i).applyAxisAngle(new Vector3(0, 1, 0), d.yaw));
    return p.map(v => [Math.round(v.x * 1e6), Math.round(v.y * 1e6)]);
  };
}

// Perpendicular distance in µm. Reject a collapsed projection.
export function gap([[x, y], [i, j], [u, v]]) {
  const span = Math.hypot(u - x, v - y);
  return span > 15000 ? Math.abs((i - x) * (v - y) - (j - y) * (u - x)) / span : Infinity;
}
