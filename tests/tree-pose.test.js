import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCharacter } from './helpers/character.js';
import { treePose, treeRest } from './helpers/tree-pose.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { ALL_LESSONS } from '../src/courses/index.js';

// The person, 2026-12-24: 「這裡的姿勢很差、我們的 check 程式有找出問題嗎？」. It had not: it looked at one point of the foot, on Luna alone. The
// whole sole on the inner thigh, and her pelvis, trunk and arms (the lesson's own photo note: 直立、骨盆水平), for the three coaches.
for (const [who, path] of [['Luna', 'public/models/luna-v2.glb'], ['阿橘', 'public/coaches/orange.glb'], ['阿中', 'public/coaches/man.glb']]) test(`issue 2060: 樹式, ${who}: the whole sole on the inner thigh, the pelvis level, the trunk upright, the arms alike`, async () => {
  const model = await loadCharacter(path), pose = prepareStandingCoach(model), lesson = ALL_LESSONS['y1-tree'], rest = treeRest(model), cm = (x) => `${(x * 100).toFixed(1)} cm`;
  for (const [a, b] of lesson.holds) {
    const t = (a + b) / 2, motion = lesson.motion(t), side = motion.tree.left > .5 ? 'left' : 'right'; pose(t, lesson.id, motion);
    const { off, inside, overKnee, pelvis, trunk, arms } = treePose(model, rest, side), share = (k) => off[Math.floor((off.length - 1) * k)];
    assert.ok(off.length > 30, `${side}: a sole to measure (${off.length} points)`);
    assert.ok(inside < .01, `${side}: the sole is not in the standing leg (${cm(inside)} in)`);
    assert.ok(share(.5) < .02 && share(.9) < .03, `${side}: the whole sole lies on the thigh (half of it within ${cm(share(.5))}, nine tenths within ${cm(share(.9))})`);
    assert.ok(overKnee > .05, `${side}: it presses above the knee (${cm(overKnee)}), 避開膝蓋關節`);
    assert.ok(pelvis < 2 && trunk < 2 && arms < 2, `${side}: pelvis ${pelvis.toFixed(1)}°, trunk ${trunk.toFixed(1)}°, one arm against the other ${arms.toFixed(1)}°`);
  }
});
