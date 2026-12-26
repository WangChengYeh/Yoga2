// A coach dancing with the real rig and the real choreography, measured frame by frame (tests/dance-*.test.js).
import * as THREE from 'three';
import { loadCharacter } from './character.js';
import { prepareStandingCoach } from '../../src/coach/lesson/rig.js';
import { createPlayCoach } from '../../src/coach/roam/play-motion.js';
import { danceTime } from '../../src/devices/sound-out/dance-time.js';
import { danceAt, moveAt } from '../../src/coach/roam/dance/choreo.js';

export const FILES = { luna: 'public/models/luna-v2.glb', man: 'public/coaches/man.glb', orange: 'public/coaches/orange.glb' };
export async function dancer(coach) {
  const model = await loadCharacter(FILES[coach]), stage = new THREE.Group(); stage.add(model); const pose = prepareStandingCoach(model), bones = {};
  model.traverse(o => { if (o.isBone) for (const n of ['Hips', 'Spine2', 'Head', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand', 'LeftHandMiddle1', 'RightHandMiddle1']) if (o.name.endsWith(n) && !bones[n]) bones[n] = o; });
  const at = n => bones[n].getWorldPosition(new THREE.Vector3());
  /** Every frame of a dance: [{ t, beat, move, state, at(name) → where that bone is, turn(name) → how it is turned (world) }] to see(frame). */
  function frames(style, seconds, see, { fps = 60, from = 0, to = seconds } = {}) {
    const me = createPlayCoach({ who: () => coach }), time = danceTime(style, seconds); me.run([{ name: 'dance', arguments: { style, seconds } }]); let t = 0;
    for (let i = 0; t < to - 1e-6; i++) { const m = me.update(1 / fps); t += 1 / fps; if (t < from) continue; const s = me.state; if (!s.dance) break; stage.position.set(s.x, s.y, s.z); stage.rotation.y = s.heading; stage.updateMatrixWorld(true); pose(0, 'reach', m); stage.updateMatrixWorld(true); see({ t, beat: t / time.beat, move: moveAt(style, seconds, t), state: s, dance: danceAt(style, seconds, t, coach), at, turn: n => bones[n].getWorldQuaternion(new THREE.Quaternion()), local: n => bones[n].quaternion.clone() }); }
    return me;
  }
  stage.updateMatrixWorld(true); pose(0, 'reach', { armAngle: .12, lean: 0, depth: 0 }); stage.updateMatrixWorld(true);
  const stood = Object.fromEntries(Object.keys(bones).map(n => [n, at(n)]));
  return { model, stage, pose, frames, stood, bones };
}
