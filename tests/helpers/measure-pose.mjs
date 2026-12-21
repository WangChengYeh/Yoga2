// Measure a lesson's hold in node (no browser): node tests/helpers/measure-pose.mjs y1-child [hold]
import { loadCharacter, position } from './character.js';
import { prepareStandingCoach } from '../../src/coach/lesson/rig.js';
const { ALL_LESSONS } = await import('../../src/courses/index.js');
const [id, n = 0] = process.argv.slice(2), l = ALL_LESSONS[id], [s, e] = l.holds[+n];
const model = await loadCharacter(); const pose = prepareStandingCoach(model);
const floor = Math.min(position(model, 'LeftToeBase').y, position(model, 'RightToeBase').y) - .02;
pose((s + e) / 2, id, l.motion((s + e) / 2));
const f = (v) => v.toFixed(2);
for (const b of ['Head', 'Neck', 'Spine2', 'Hips', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightArm', 'RightForeArm', 'RightHand', 'RightHandMiddle3', 'LeftHand']) {
  const p = position(model, b); console.log(b.padEnd(13), 'x', f(p.x), 'up', f(p.y - floor), 'fwd', f(p.z));
}
