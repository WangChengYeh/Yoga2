// The first gate of the camera (coach/watch/pose-rules.js): each lesson done as the coach does it is judged, in every hold; a person
// turned away, or a phone lying on its side, is told so.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lessonCamera, ASPECT } from './helpers/lesson-camera.js';
import { ALL_LESSONS } from '../src/coach/lesson/course.js';
import { observePose } from '../src/coach/watch/pose-rules.js';
import { coursePoseTarget, evaluatePose } from '../src/coach/watch/pose-evaluation.js';

const see = await lessonCamera();
const gate = (id, t, options) => { const { data } = see(id, { t, ...options }), frame = { lesson: ALL_LESSONS[id], localTime: t }, body = coursePoseTarget(frame).body;
  return observePose(data.landmarks, frame, { aspect: ASPECT, bent: body.fold !== null || body.knee !== null, turned: body.twist !== null }).code; };
const turned = degrees => points => { const r = degrees * Math.PI / 180; for (const i in points) if (points[i]) { const [x, y, z] = points[i]; points[i] = [x * Math.cos(r) + z * Math.sin(r), y, z * Math.cos(r) - x * Math.sin(r)]; } };

test('issue 1445: every standing hold done as deep as she does it: she faces the phone, 三角式 too', () => {
  const told = Object.values(ALL_LESSONS).filter(l => !l.side).flatMap(l => (l.holds || []).map(([a, b]) => [l.id, (a + b) / 2])).filter(([id, t]) => gate(id, t) === 'front');
  assert.deepEqual(told, []);
});

test('issue 1464: on the way down to the floor and up from it nobody is told to come nearer', () => {
  const told = Object.values(ALL_LESSONS).filter(l => l.side).flatMap(l => { const out = []; for (let t = 0; t < l.duration; t += .25) { const { data } = see(l.id, { t }); for (const p of data.landmarks[0]) { p.x = .5 + (p.x - .5) * .8; p.y = .95 - (.95 - p.y) * .8; } if (observePose(data.landmarks, { lesson: l, localTime: t }, { aspect: ASPECT, playing: true }).code === 'small') out.push(t); } const holds = l.holds || []; return out.filter(t => !holds.some(([a, b]) => t >= a && t <= b)).map(t => [l.id, t]); });
  assert.deepEqual(told, []);
});

test('issue 1445: turned away from the phone, or the phone on its side: told to face it', () => {
  for (const id of ['reach', 'y1-warrior-2']) { const [a, b] = ALL_LESSONS[id].holds[0]; assert.equal(gate(id, (a + b) / 2, { move: turned(80) }), 'front', id); }
  const { data } = see('reach', { t: 7 }), lying = data.landmarks[0].map(p => ({ ...p, x: p.y, y: p.x }));
  assert.equal(observePose([lying], { lesson: ALL_LESSONS.reach, localTime: 7 }, { aspect: 1 }).code, 'front');
});
test('issue 2150: down into a forward bend and up from it her arms may hide the knees: no word about the light over 「慢慢起身」; in the hold, and for a hand, it is said', () => {
  const id = 'y1-fold', l = ALL_LESSONS[id], hold = l.holds[0], look = (t, joints) => { const { data } = see(id, { t: hold[0] + 1 }), points = data.landmarks[0].map((p, i) => (joints.includes(i) ? { ...p, visibility: .1 } : p)); return observePose([points], { lesson: l, localTime: t }, { aspect: ASPECT, bent: true, practising: true }); };
  assert.equal(look(hold[0] - 1, [25, 26]).code, 'transition'); assert.equal(look(l.holds.at(-1)[1] + 1, [25, 27]).code, 'transition'); assert.match(look(hold[0] + 1, [25, 26]).message, /膝蓋看不清楚/); assert.match(look(hold[0] - 1, [15]).message, /看不清楚/);
});
test('issue 2150: a wide shirt or loose hair hangs before the legs in a forward bend: the fold is measured and right; bent too little it is still told, and legs out of the picture are asked for', async () => {
  const { createPoseCompare } = await import('../src/coach/watch/pose-compare.js'), { bodyNow } = await import('../src/coach/watch/pose-evaluation.js');
  const id = 'y1-fold', t = ALL_LESSONS[id].holds[0][0] + 2, look = (change, out = false) => { let now = 0, ev, e; const c = createPoseCompare({ now: () => now });
    for (; now <= 2000; now += 500) { const { data, frame, coach } = see(id, { t, change, at: now }), dim = p => p.map((q, i) => (i >= 25 ? { ...q, visibility: .1, ...(i >= 27 ? { y: out ? 1.05 : Math.min(q.y, .8) } : {}) } : q)), d = { ...data, landmarks: [dim(data.landmarks[0])], worldLandmarks: [data.worldLandmarks[0].map((q, i) => (i >= 25 ? { ...q, visibility: .1 } : q))] };
      ev = c.update(d.landmarks[0], coach, id, now, ASPECT, now, false, true, bodyNow(d, frame, { aspect: ASPECT })); e = evaluatePose(d, frame, { now: data.capturedAt + 1, playing: true, aspect: ASPECT, compared: ev }); } return e; };
  const right = look(m => m); assert.equal(right.status, 'matched', right.message); assert.equal(look(m => ({ ...m, fold: .2 })).status, 'correction'); assert.match(look(m => m, true).message, /看不到.*腳/);
});
