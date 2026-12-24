// 動起來不跳 (issue 2060): a still picture does not show a hand that turns over, an elbow that springs out or a thigh that spins in one frame on the way.
// Every lesson on the way into its first hold, out of it, and out of its last: each bone against itself a thirtieth of a second before. One coach to a file, so each is quick.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadCharacter } from './character.js';
import { prepareStandingCoach } from '../../src/coach/lesson/rig.js';
import { coachMotionAt } from '../../src/coach/lesson/course.js';
import { ALL_LESSONS } from '../../src/courses/index.js';

// Going down to the floor and up again she steps and falls onto her hands in half a second (阿橘 tips over the furthest: a big head on short legs); elsewhere she moves slowly.
const FLOOR = { cm: 13, deg: 30 }, HIS_FLOOR = { cm: 13, deg: 30 }, STANDING = { cm: 6, deg: 22 };
const lessons = [...new Map(Object.values(ALL_LESSONS).map((l) => [JSON.stringify([1, 2.5, 4, 6, 9, 13, 17, 26].map((t) => coachMotionAt(l.id, t))), l])).values()]; // one of those that move alike
const floor = lessons.filter((l) => coachMotionAt(l.id, 2).floor?.on > 0); // they get down the same way: seen once
/** part of `of`: every lesson in turn goes to the next part, each part a file of its own. */
export function noJumps(who, part, of, file) {
  test(`issue 2060: ${who}: no bone jumps or turns over from one frame to the next, in any lesson (${part + 1}/${of})`, async () => {
    const model = await loadCharacter(file), pose = prepareStandingCoach(model), bones = [], bad = []; model.traverse((o) => { if (o.isBone) bones.push([o.name.replace(/^(.*:|mixamorig)/, ''), o]); });
    const size = new THREE.Vector3(), now = bones.map(() => [new THREE.Vector3(), new THREE.Quaternion()]), was = bones.map(() => [new THREE.Vector3(), new THREE.Quaternion()]);
    for (const l of lessons.filter((_, i) => i % of === part)) { const [on, out] = l.holds[0], last = l.holds.at(-1)[1]; let still = null, before = -2;
      for (let i = 0; i <= l.duration * 30; i++) { const t = i / 30; if ((t > on + 1.5 && t < out - .1) || (t > out + 4 && t < last - .1) || (l !== floor[0] && t < 2.2 && floor.includes(l))) continue;
        const motion = coachMotionAt(l.id, t), key = JSON.stringify(motion), next = i === before + 1; before = i; if (key === still && next) continue; still = key;
        pose(t, l.id, motion); model.updateMatrixWorld(true); const most = motion.floor?.on > 0 ? who === '阿橘' ? HIS_FLOOR : FLOOR : STANDING;
        bones.forEach(([name, b], n) => { b.matrixWorld.decompose(...now[n], size); if (!next) return; const cm = now[n][0].distanceTo(was[n][0]) * 100, deg = now[n][1].angleTo(was[n][1]) * 180 / Math.PI;
          if (cm > most.cm || deg > most.deg) bad.push(`${l.id} ${t.toFixed(2)} s: ${name} ${cm.toFixed(1)} cm, ${deg.toFixed(0)}°`); });
        now.forEach(([p, q], n) => { was[n][0].copy(p); was[n][1].copy(q); }); } }
    assert.deepEqual(bad.slice(0, 12), []);
  });
}
