// The first gate of the camera (coach/watch/pose-rules.js): each lesson done as the coach does it is judged, in every hold; a person
// turned away, or a phone lying on its side, is told so.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lessonCamera, ASPECT } from './helpers/lesson-camera.js';
import { ALL_LESSONS } from '../src/coach/lesson/course.js';
import { observePose } from '../src/coach/watch/pose-rules.js';
import { coursePoseTarget } from '../src/coach/watch/pose-evaluation.js';

const see = await lessonCamera();
const gate = (id, t, options) => { const { data } = see(id, { t, ...options }), frame = { lesson: ALL_LESSONS[id], localTime: t }, body = coursePoseTarget(frame).body;
  return observePose(data.landmarks, frame, { aspect: ASPECT, bent: body.fold !== null || body.knee !== null, turned: body.twist !== null }).code; };
const turned = degrees => points => { const r = degrees * Math.PI / 180; for (const i in points) if (points[i]) { const [x, y, z] = points[i]; points[i] = [x * Math.cos(r) + z * Math.sin(r), y, z * Math.cos(r) - x * Math.sin(r)]; } };

test('issue 1445: every standing hold done as deep as she does it: she faces the phone, 三角式 too', () => {
  const told = Object.values(ALL_LESSONS).filter(l => !l.side).flatMap(l => (l.holds || []).map(([a, b]) => [l.id, (a + b) / 2])).filter(([id, t]) => gate(id, t) === 'front');
  assert.deepEqual(told, []);
});

test('issue 1445: turned away from the phone, or the phone on its side: told to face it', () => {
  for (const id of ['reach', 'y1-warrior-2']) { const [a, b] = ALL_LESSONS[id].holds[0]; assert.equal(gate(id, (a + b) / 2, { move: turned(80) }), 'front', id); }
  const { data } = see('reach', { t: 7 }), lying = data.landmarks[0].map(p => ({ ...p, x: p.y, y: p.x }));
  assert.equal(observePose([lying], { lesson: ALL_LESSONS.reach, localTime: 7 }, { aspect: 1 }).code, 'front');
});
