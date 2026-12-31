// Sample the Sugar Wink section identified by the caption in the user's screenshot.
// Match dance-party.js: songDanceAt -> sampleCanonical -> danceAt (no audio needed).
import assert from 'node:assert/strict';
import { Scene, Vector3 } from 'three';
import { loadCharacter } from '../../../tests/helpers/character.js';
import { prepareStandingCoach } from '../../../src/coach/lesson/rig.js';
import { danceAt } from '../../../src/coach/roam/dance/choreo.js';
import { TEMPOS } from '../../../src/devices/sound-out/dance-time.js';

async function measure(file) {
  const model = await loadCharacter(file),
    scene = new Scene();
  scene.add(model);
  let trim;
  model.traverse((o) => {
    if (o.material?.name === 'white') trim = o;
  });
  const pose = prepareStandingCoach(model),
    beat = 60 / TEMPOS.happy.bpm;
  // V4's 6 closed lace rings have 124 points each. The third is the outer rim.
  const start = 3120 + 2 * 124;
  const rim = Array.from({ length: 124 }, (_, i) =>
    new Vector3().fromBufferAttribute(trim.geometry.attributes.position, start + i),
  );
  const length = rim.map((p, i) => p.distanceTo(rim[(i + 1) % rim.length]));
  assert.ok(length.every((d) => d > 0.01 && d < 0.04));
  const frames = [];
  for (let frame = 0; frame <= 138; frame++) {
    const t = 26.2 + frame / 60;
    const dance = danceAt('happy', 100 * beat, (1 + ((t - 24.2) * 118) / 60) * beat, 'da-fei-yu');
    pose(0, 'reach', { armAngle: 0.14, lean: 0, depth: 0, dance });
    scene.updateMatrixWorld(true);
    rim.forEach((v, i) => trim.getVertexPosition(start + i, v).applyMatrix4(trim.matrixWorld));
    const edges = rim.map((v, i) => v.distanceTo(rim[(i + 1) % rim.length]));
    frames.push({ t, ratio: Math.max(...edges.map((d, i) => d / length[i])), mm: 1000 * Math.max(...edges) });
  }
  return { at26_8: frames[36], peak: frames.sort((a, b) => b.ratio - a.ratio)[0] };
}
const before = await measure(process.argv[2]),
  after = await measure(process.argv[3]);
console.log('139 frames, 124 outer edges per frame', { before, after });
assert.ok(after.peak.ratio < 1.6 && after.peak.ratio < before.peak.ratio);
