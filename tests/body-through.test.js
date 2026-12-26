// What one sees at once in a close picture and no check had looked at (issue 2060; the person, 2026-12-24 「每個姿勢出圖，你看圖」).
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCharacter } from './helpers/character.js';
import { bodyThrough } from './helpers/body-through.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { ALL_LESSONS } from '../src/courses/index.js';
import { coachMotionAt } from '../src/coach/lesson/course.js';
import { placed } from '../src/coach/lesson/pose-places.js';
import { stand } from '../src/courses/kit.js';

// 阿橘's cheeks are fur and wider than his shoulders: his arms press into them, the most with the hands on the mat, or they would be past its edge.
for (const [name, path, soft] of [['Luna', 'public/models/luna-v2.glb', 2], ['阿中', 'public/coaches/man.glb', 2], ['阿橘', 'public/coaches/orange.glb', 13]]) {
  test(`issue 2060: ${name}: in every hold the arms go beside the head, not through it; lifted, the face looks ahead; in 三角式 the hand is on the shin, not in it; issue 2544: bent to the side, or the feet apart, it goes beside the thigh`, async () => {
    const model = await loadCharacter(path), pose = prepareStandingCoach(model); pose(0, 'y1-mountain', coachMotionAt('y1-mountain', 0)); const through = bodyThrough(model), wrong = [], seen = new Set();
    for (const l of Object.values(ALL_LESSONS)) for (const [from, to] of l.holds || []) {
      const t = (from + to) / 2, motion = coachMotionAt(l.id, t), key = JSON.stringify(motion); if (seen.has(key)) continue; seen.add(key); pose(t, l.id, motion);
      if (l.id !== 'reach-behind') { const cm = through.head(); if (cm > soft + (soft > 2 && motion.floor ? 3 : 0)) wrong.push(`${l.id} ${t} s: an arm ${cm.toFixed(1)} cm in the head`); } // 手後背接觸: the hand is behind the head, in the hair
      if (/cobra/.test(l.id) || (/cat-cow/.test(l.id) && motion.floor.head > 0)) { const up = through.face(); if (up < -15 || up > 15) wrong.push(`${l.id} ${t} s: the face ${up.toFixed(0)}° from level`); }
      if (!motion.floor && motion.fold > .3) { const cm = Math.max(through.leg('Left'), through.leg('Right')); if (cm > (soft > 2 ? 6 : 3)) wrong.push(`${l.id} ${t} s: a hand ${cm.toFixed(1)} cm in the leg it rests on`); } // the fingers lie along the shin
      if (motion.tilt) { const side = motion.tilt < 0 ? 'Left' : 'Right', cm = through.leg(side), off = through.onShin(side); if (cm > 3) wrong.push(`${l.id} ${t} s: the lower arm ${cm.toFixed(1)} cm in the leg`); if (off > 3.5) wrong.push(`${l.id} ${t} s: the hand ${off.toFixed(1)} cm off the shin`); }
    }
    // issue 2544: 「往左側彎」, the arms down: the hand on that side goes down the outside of the thigh, not through it, from the first degrees on.
    for (const to of ['side_left', 'side_right']) for (const share of [.25, .5, 1]) { const m = placed(stand, { part: 'waist', to }), side = to === 'side_left' ? 'Left' : 'Right'; pose(0, 'reach', { ...m, lean: m.lean * share }); const cm = through.leg(side); if (cm > 3) wrong.push(`${to} × ${share}: the hand ${cm.toFixed(1)} cm in the thigh`); }
    for (const to of ['apart', 'bend']) { pose(0, 'reach', placed(stand, { part: 'both_legs', to })); const cm = Math.max(through.leg('Left'), through.leg('Right')); if (cm > 3.5) wrong.push(`legs ${to}: a hand ${cm.toFixed(1)} cm in the leg`); }
    assert.deepEqual(wrong, []);
  });
}
