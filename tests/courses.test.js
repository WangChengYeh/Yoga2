import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { COURSES, ALL_LESSONS } from '../src/courses/index.js';
import { ACTIONS } from '../src/courses/kit.js';
import { classifyControl, AI_COMMANDS } from '../src/voice-controls.js';
import { validGuidance } from '../src/ai-guidance.js';

test('every lesson file in src/courses/lessons/ is listed, and every listed lesson has a file', () => {
  const files = readdirSync(new URL('../src/courses/lessons/', import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => f.replace(/\.js$/, '')).sort();
  assert.deepEqual(Object.keys(ALL_LESSONS).sort(), files);
});

test('each lesson: holds and spoken cues inside its length, in order, with a working pose and checks', () => {
  for (const lesson of Object.values(ALL_LESSONS)) {
    for (const [start, end, name] of lesson.holds) assert.ok(start >= 0 && start < end && end <= lesson.duration && name, `${lesson.id} hold ${name}`);
    const times = lesson.guidance.map(([t]) => t);
    assert.equal(times[0], 0, lesson.id); assert.deepEqual([...times].sort((a, b) => a - b), times, lesson.id);
    assert.ok(times.at(-1) < lesson.duration, lesson.id);
    for (const [time, text, check] of lesson.guidance) {
      assert.ok(text.length <= 20, `${lesson.id}:${time} cue too long`);
      assert.ok(check.need instanceof RegExp && check.allow.every((a) => ACTIONS[a]), `${lesson.id}:${time}`);
      // An AI rewrite that says what the cue needs is looked up for this exact cue.
      assert.equal(validGuidance('隨便說說好嗎', { key: `${lesson.id}:${time}` }), null);
    }
    for (const t of [0, lesson.duration / 2, lesson.duration]) {
      const m = lesson.motion(t);
      for (const v of [m.armAngle, m.lean, m.depth, m.legSpread, m.left.arm, m.right.forearm]) assert.ok(Number.isFinite(v), `${lesson.id} motion at ${t}`);
      assert.ok(lesson.cue(t).label, `${lesson.id} cue at ${t}`);
    }
  }
});

test('courses have unique ids, only known lessons, and each can be chosen by voice by name and number', () => {
  assert.equal(new Set(COURSES.map((c) => c.id)).size, COURSES.length);
  for (const [index, course] of COURSES.entries()) {
    assert.ok(course.lessons.length && course.lessons.every((id) => ALL_LESSONS[id]), course.id);
    assert.deepEqual(classifyControl(`換到${course.name}`), { op: 'course', id: course.id });
    assert.equal(classifyControl(`課程${index + 1}`)?.id, course.id);
    assert.ok(AI_COMMANDS.some(([code, phrase]) => code === `course_${index + 1}` && phrase === course.name));
  }
  assert.equal(classifyControl(`課程${COURSES.length + 1}`)?.id, undefined, 'a course that does not exist is not chosen');
});
