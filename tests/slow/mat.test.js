// Not a unit test: every point of her skin, each half second of each Yoga 1 lesson (npm run test:slow).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadCharacter } from '../helpers/character.js';
import { prepareStandingCoach } from '../../src/coach/lesson/rig.js';
import { ALL_LESSONS } from '../../src/courses/index.js';
import { coachMotionAt } from '../../src/coach/lesson/course.js';

test('Yoga 1 standing lessons: no part of her goes below the mat', async () => {
  const model = await loadCharacter(), pose = prepareStandingCoach(model);
  for (const lesson of Object.values(ALL_LESSONS).filter(l => l.id.startsWith('y1-'))) for (let t = 0; t <= lesson.duration; t += .5) {
    pose(t, lesson.id, coachMotionAt(lesson.id, t));
    assert.ok(new THREE.Box3().setFromObject(model, true).min.y > -.03, `${lesson.id} ${t}s: nothing below the mat`);
  }
});
