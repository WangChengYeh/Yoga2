import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { COURSES, ALL_LESSONS, PACKS } from '../src/courses/index.js';
import { classifyControl, AI_COMMANDS } from '../src/coach/talk/voice-controls.js';

test('every lesson file in src/courses/lessons/ is listed, and every code lesson has a file (pack lessons come from packs/)', () => {
  const files = readdirSync(new URL('../src/courses/lessons/', import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => f.replace(/\.js$/, '')).sort();
  const fromPacks = new Set(PACKS.flatMap((p) => p.lessons.map((l) => l.id)));
  assert.deepEqual(Object.keys(ALL_LESSONS).filter((id) => !fromPacks.has(id)).sort(), files);
});

test('each lesson: holds and spoken cues inside its length, in order, with a working pose and checks', () => {
  for (const lesson of Object.values(ALL_LESSONS)) {
    for (const [start, end, name] of lesson.holds) assert.ok(start >= 0 && start < end && end <= lesson.duration && name, `${lesson.id} hold ${name}`);
    const times = lesson.guidance.map(([t]) => t);
    assert.equal(times[0], 0, lesson.id); assert.deepEqual([...times].sort((a, b) => a - b), times, lesson.id);
    assert.ok(times.at(-1) < lesson.duration, lesson.id);
    for (const [time, text] of lesson.guidance) assert.ok(text.length <= 20, `${lesson.id}:${time} cue too long`);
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

// Issue 1401 「剛進來有全部課程，點了tour, yoga, 就只有一堂」.
test('issue 1401: the course menu lists every course while a level, the Tour or Yoga teaches one of them', async () => {
  const { COURSES, useCourse, courseOf, menuCourses } = await import('../src/coach/lesson/course.js');
  const two = COURSES[1], used = useCourse({ id: `yoga:${two.id}`, from: two.id, name: `瑜伽館・${two.name}`, lessons: two.lessons });
  assert.equal(courseOf(used), two.id); assert.deepEqual(menuCourses(used).map(c => c.id), COURSES.map(c => c.id));
  const own = { id: 'level:x', name: 'x', lessons: [] }; assert.equal(menuCourses(own).length, COURSES.length + 1, 'a course of no list is shown beside them');
  useCourse(null);
  const src = (await import('node:fs')).readFileSync('src/flow/play-levels.js', 'utf8');
  const uses = src.split('\n').filter(l => l.includes('course.use(')); assert.ok(uses.length >= 3); for (const l of uses) assert.match(l, /course\.use\(\{ id: .*, from: /, 'every course a level uses says which course it is');
});
// 進階左右扭轉 held twelve seconds under 「把旋轉集中在胸椎」, and began with 「先建立穩定基底」: words of a teacher's course, not for who stands on the mat for the first time.
test('issue 2150: the big line says each step in everyday words', async () => {
  const { ALL_LESSONS } = await import('../src/coach/lesson/course.js');
  for (const l of Object.values(ALL_LESSONS)) for (let t = 0; t < l.duration; t += .5) assert.doesNotMatch(l.cue(t).cue, /胸椎|中立|基底|下行|背側線條/, `${l.name} ${t}`);
});
// Round 74 changed the words on the screen; from the mat they are heard: 「骨盆與脊椎回正中」, 「控制下行」 and 「回到中立站姿」 were still said over them.
test('issue 2150: she says each step in the same everyday words, and 力量深蹲 is told as standing up and going down', async () => {
  const pack = (await import('../src/courses/packs/yoga1-standing.js')).default;
  for (const l of pack.lessons) for (const s of l.steps) { assert.doesNotMatch(s.say, /胸椎|中立|基底|下行|背側線條|骨盆與脊椎/, `${l.name}: ${s.say}`); assert.doesNotMatch(s.show, /高位|輸出力量|充分喚醒/, `${l.name}: ${s.show}`); }
});
