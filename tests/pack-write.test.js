// A course that is there comes back as the words of a pack, and read again it is the same (issue 2477): courses/pack-write.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const V = JSON.parse(readFileSync('version.json', 'utf8')).version, { COURSES, ALL_LESSONS } = await import(`../src/courses/index.js?v=${V}`), { readPack } = await import('../src/courses/pack.js');
import { writePose, writeLesson, writeCourse, movePose } from '../src/courses/pack-write.js';
import { EXAMPLE } from '../src/flow/remote-packs.js';
const flat = (v, at = '') => (typeof v === 'number' ? [[at, v]] : v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => flat(x, `${at}.${k}`)) : []);

test('issue 2477: every pose of every lesson, held, is written and read again as it was', () => {
  let n = 0; for (const l of Object.values(ALL_LESSONS)) for (const [a, b] of l.holds) {
    const m = l.motion((a + b) / 2), pack = { ...structuredClone(EXAMPLE), poses: { it: writePose(m) } }; pack.lessons[0].steps[1].pose = pack.lessons[0].steps[2].pose = 'it'; const x = readPack(pack).lessons[0], now = Object.fromEntries(flat(x.motion(x.checkAt[0])));
    for (const [k, v] of flat(m)) if (k in now && !/^\.(depth|armAngle|legSwing)|\.plant|lunge\.(wide|back)/.test(k)) assert.ok(Math.abs(now[k] - v) < .02, `${l.id} ${a}: ${k} ${v} → ${now[k]}`); n++;
  } assert.ok(n > 40);
});

test('issue 2477: a course written in code is taken down as a pack that can be put in beside it', () => {
  for (const course of COURSES.filter(c => !c.pack)) { const p = readPack(writeCourse(course, ALL_LESSONS)); assert.equal(p.lessons.length, course.lessons.length); assert.notEqual(p.courses[0].name, course.name); p.lessons.forEach((l, i) => { const was = ALL_LESSONS[course.lessons[i]]; assert.equal(l.name, was.name); assert.equal(Boolean(l.anyDepth), Boolean(was.anyDepth), `issue 2150: ${l.id}: a comfortable fold stays right`); assert.ok(Math.abs(l.duration - was.duration) < was.duration * .5 + 8, `${l.id}: ${l.duration} for ${was.duration}`); }); }
  assert.ok(writeLesson(ALL_LESSONS.reach).steps.some(s => s.state === 'HOLD'));
});

test('issue 2477: a pose moved is another one from then on, in that lesson alone, wherever it had the same', () => {
  const pack = structuredClone(EXAMPLE), more = [{ joint: 'trunk', toward: 'up', degrees: 20 }]; assert.equal(movePose(pack, 'easy-squat', 2, more), 2, 'on the way there, and held'); assert.deepEqual(pack.lessons[0].steps.map(s => s.pose), ['stand', 'squat-moved-2', 'squat-moved-2', 'stand']); assert.deepEqual(pack.poses.squat, EXAMPLE.poses.squat);
  movePose(pack, 'easy-squat', 2, [{ joint: 'head', toward: 'up', degrees: 5 }]); const l = readPack(pack).lessons[0]; assert.deepEqual(l.motion(l.checkAt[0]).adjust.map(a => a.joint), ['trunk', 'head'], 'once more, on top of it');
  const p2 = structuredClone(EXAMPLE); p2.lessons[0].steps[2].pose = { knee: 50 }; assert.equal(movePose(p2, 'easy-squat', 2, more), 1); assert.deepEqual(p2.lessons[0].steps[2].pose, { knee: 50, adjust: more });
});
