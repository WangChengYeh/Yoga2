// Not a unit test: each upper arm's skin, each tenth of a second of every lesson, for all three coaches (about 12 s; npm run test:slow).
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCharacter } from '../helpers/character.js';
import { armWidth, least as leastFor } from '../helpers/arm-width.js';
import { prepareStandingCoach } from '../../src/coach/lesson/rig.js';
import { ALL_LESSONS } from '../../src/courses/index.js';
import { coachMotionAt } from '../../src/coach/lesson/course.js';

// As the page plays it (coachMotionAt: her arms lag behind the lesson's own motion). A plain arm straight up is .70 (Luna), .69 (阿中), .75 (阿橘);
// the thinnest of all is .56 (阿中, 手後背接觸), and a wrung arm was .40 to .43 (0.20.24).
for (const [name, path] of Object.entries({ Luna: undefined, 阿中: 'public/coaches/man.glb', 阿橘: 'public/coaches/orange.glb' })) test(`issue 2031: ${name}: no lesson wrings an upper arm: it keeps .65 of its hanging width`, async () => {
  const model = await loadCharacter(path), pose = prepareStandingCoach(model), show = (lesson, t) => { pose(t, lesson.id, coachMotionAt(lesson.id, t)); model.updateMatrixWorld(true); };
  show(ALL_LESSONS.cactus, 0); const width = armWidth(model), thin = [];
  for (const lesson of Object.values(ALL_LESSONS)) { let least = { w: Infinity };
    for (let i = 0; i <= lesson.duration * 10; i++) { show(lesson, i / 10); for (const [side, w] of Object.entries(width())) { assert.ok(Number.isFinite(w), `${lesson.id} ${i / 10} s: ${side} arm measured`); if (w < least.w) least = { w, side, t: i / 10 }; } }
    if (least.w < leastFor(name, lesson.id)) thin.push(`${lesson.id}: ${least.side} arm ${least.w.toFixed(2)} at ${least.t} s`);
  }
  assert.deepEqual(thin, [], 'lessons with a wrung upper arm (its thinnest, and when)');
});
