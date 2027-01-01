import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadCharacter } from './helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { danceAt } from '../src/coach/roam/dance/choreo.js';
import { ARMS } from '../src/coach/roam/dance/arms.js';
import { MOVES } from '../src/coach/roam/dance/moves.js';
import { danceTime, TEMPOS } from '../src/devices/sound-out/dance-time.js';

// ChengYeh, 2027-01-01: 「舞的姿勢…定點的重要點的那個最後的那一個位置」. At the beat where an arm's pose is to be there, the hand is where the pose means it to be, for every
// coach, however short the arms and big the head: 大肥魚's hand on her hip stood straight out to a side, one hand of a clap too, and a hand by the cheek was inside her hair.
const COACHES = { luna: 'public/models/luna-v2.glb', man: 'public/coaches/man.glb', orange: 'public/coaches/orange.glb', 'da-fei-yu': 'public/coaches/da-fei-yu.glb' };
const V = () => new THREE.Vector3(), NAMES = new Map(Object.entries(ARMS).map(([k, pose]) => [JSON.stringify(pose), k])), name = (pose) => NAMES.get(JSON.stringify(pose));
/** The pose an arm is in at a key, or null while it is still on its way. */
const settled = (list) => { const [pose, k] = list.at(-1); return k > .97 ? name(pose) : null; };

for (const [who, path] of Object.entries(COACHES)) test(`issue 3033: ${who}: at every key of every dance the hands are where the pose means them`, async () => {
  const model = await loadCharacter(path), stage = new THREE.Group(); stage.add(model); stage.updateMatrixWorld(true); const pose = prepareStandingCoach(model), bones = {}, seen = {}, bad = [];
  model.traverse((o) => { if (o.isBone) for (const n of ['Hips', 'Spine2', 'Head', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand']) if (o.name.endsWith(n)) bones[n] ??= o; });
  const at = (n) => bones[n].getWorldPosition(V()), long = at('LeftArm').distanceTo(at('LeftForeArm')) + at('LeftForeArm').distanceTo(at('LeftHand'));
  for (const style of Object.keys(TEMPOS)) { const time = danceTime(style, 30); for (const part of time.parts) for (const [beat] of MOVES[style][part.name]?.arms || []) {
    const t = (part.at + beat - 1) * time.beat; if (t >= 29.9) continue; const d = danceAt(style, 30, t, who); if (d.on < .99) continue;
    stage.rotation.y = d.yaw; stage.updateMatrixWorld(true); pose(0, 'reach', { armAngle: .14, lean: 0, depth: 0, dance: d }); stage.updateMatrixWorld(true);
    const poses = { Left: settled(d.arms.left), Right: settled(d.arms.right) }, wrong = (what) => bad.push(`${style} ${part.name}${part.mirror ? '~' : ''} ${beat} (${t.toFixed(2)} s): ${what}`), up = V().set(0, 1, 0);
    for (const side of ['Left', 'Right']) { const is = poses[side]; if (!is) continue; seen[is] = (seen[is] || 0) + 1; const hand = at(`${side}Hand`), shoulder = at(`${side}Arm`), { u, f } = ARMS[is];
      if (is === 'hip') { const way = hand.clone().sub(at('Hips')).applyQuaternion(stage.quaternion.clone().invert()); if (hand.y > shoulder.y - .2 * long || Math.hypot(way.x, way.z) > .95 * long) wrong(`${side} hand is off her hip, ${(Math.hypot(way.x, way.z) / long).toFixed(2)} arms away`); }
      if (u && u[1] > .7 && f[1] > .7 && (hand.y - shoulder.y) < .35 * long) wrong(`${side} ${is}: the hand is only ${((hand.y - shoulder.y) / long).toFixed(2)} arms over the shoulder`);
      if (ARMS[is].from === 'head' && hand.clone().sub(at('Head')).dot(up) < -.45 * long) wrong(`${side} ${is}: the hand is below her head`);
    }
    if (/^clap(High)?$/.test(poses.Left) && poses.Left === poses.Right && at('LeftHand').distanceTo(at('RightHand')) > .5 * long) wrong(`her hands are ${(at('LeftHand').distanceTo(at('RightHand')) / long).toFixed(2)} arms apart in a clap`);
  } }
  assert.ok(seen.hip > 20 && seen.clap > 5 && Object.keys(seen).length > 50, 'the keys are found'); assert.deepEqual(bad.slice(0, 20), [], `${bad.length} keys`);
});
