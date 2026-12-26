import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { guidanceAt } from '../src/coach/lesson/guidance.js';
// The same course.js as guidance.js reads: the course is changed in it.
const course = await import(`../src/coach/lesson/course.js?v=${JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version}`), { COURSES, useCourse, stayDown, lessonStart, courseFrame, motionAt, createPlayback, reducePlayback } = course;

const FLOOR = COURSES.find(c => c.lessons.includes('y1-cobra')), PHONE = /手機放到/;
/** The course played from a second of it to its end: what she says, and every moment. */
const play = from => { let s = { ...createPlayback(), time: from, playing: true }; const said = [], at = []; while (s.playing) { const g = guidanceAt(s.time); if (said.at(-1)?.key !== g.key) said.push(g); at.push(s.time); s = reducePlayback(s, { type: 'tick', delta: .1 }); } return { said, at }; };

test('issue 2630: the floor course says to put the phone down once, and from its first pose to its last nobody stands up; asked for alone each pose says it', () => {
  useCourse(FLOOR); const LESSONS = course.LESSONS;
  try {
    const { said, at } = play(0); assert.equal(said.filter(g => PHONE.test(g.text)).length, 1); assert.equal(said.filter(g => /起身/.test(g.text)).length, 1);
    const last = lessonStart(LESSONS.length - 1) + LESSONS.at(-1).stepsAt.at(-1)[0];
    for (const t of at.filter(t => t > 18 && t < last)) { const f = courseFrame(t); assert.equal(motionAt(f.lesson.id, f.localTime).floor.on, 1, `${f.lesson.name} ${f.localTime}`); }
    for (let i = 0; i < LESSONS.length; i++) assert.match(play(lessonStart(i)).said[0].text, PHONE, LESSONS[i].name);
  } finally { useCourse(); }
});
test('issue 2630: from one floor pose to the next she is in the same pose, and whom it may hurt has 8 s before the hold', () => {
  useCourse(FLOOR); const LESSONS = course.LESSONS;
  try {
    for (let i = 0; i + 1 < LESSONS.length; i++) {
      const { at, to } = stayDown(i), a = motionAt(LESSONS[i].id, at - lessonStart(i)).floor, b = motionAt(LESSONS[i + 1].id, to - lessonStart(i + 1)).floor;
      for (const k in a) assert.ok(Math.abs(a[k] - b[k]) < .1, `${LESSONS[i + 1].name} ${k}`);
      assert.ok(LESSONS[i + 1].holds[0][0] - (to - lessonStart(i + 1)) >= 8, LESSONS[i + 1].name);
    }
    assert.equal(stayDown(LESSONS.length - 1), null);
  } finally { useCourse(); }
  for (const c of COURSES.filter(c => c !== FLOOR)) { useCourse(c); try { c.lessons.forEach((_, i) => assert.equal(stayDown(i), null, c.name)); } finally { useCourse(); } }
});
test('issue 2630: put to a moment by hand she goes on from there: getting up, she gets up', () => {
  useCourse(FLOOR); const LESSONS = course.LESSONS;
  try { const { at } = stayDown(0); const s = reducePlayback({ ...createPlayback(), time: at + 1, playing: true }, { type: 'tick', delta: .1 }); assert.ok(Math.abs(s.time - at - 1.1) < 1e-6); } finally { useCourse(); }
});
test('issue 2150: 「跳過」 on the mat goes to the next floor pose where the person is, down; before getting down, or from a standing one, to its beginning', () => {
  useCourse(FLOOR); try {
    for (let i = 0; i + 1 < course.LESSONS.length; i++) { const { to } = stayDown(i), hold = course.LESSONS[i].holds[0][0]; assert.equal(course.nextOnFloor(lessonStart(i) + hold), to); assert.equal(course.nextOnFloor(lessonStart(i) + 1), null); }
    assert.equal(course.nextOnFloor(lessonStart(course.LESSONS.length - 1) + 30), null);
  } finally { useCourse(); } assert.equal(course.nextOnFloor(5), null);
  assert.match(readFileSync(new URL('../src/coach/talk/voice-controls.js', import.meta.url), 'utf8'), /command\.step === 1 && nextOnFloor\(state\.time\)/);
});
test('issue 2150: what is asked about later on goes the way she goes: from one floor pose to the next she does not stand up for the camera either', () => {
  useCourse(FLOOR); try {
    for (let i = 0; i + 1 < course.LESSONS.length; i++) { const { at, to } = stayDown(i); for (let t = at - 3; t <= at; t += .25) { const f = courseFrame(course.laterAt(t, 3)); assert.equal(motionAt(f.lesson.id, f.localTime).floor.on, 1, `${f.lesson.name} ${t}`); } assert.equal(course.laterAt(at, 1), to + 1); assert.equal(course.laterAt(at - 5, 3), at - 2); }
  } finally { useCourse(); }
  assert.match(readFileSync(new URL('../src/app.js', import.meta.url), 'utf8'), /courseFrame\(laterAt\(state\.time, LEAD \* state\.speed\)\)/);
});
