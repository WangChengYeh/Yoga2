import { LAG } from '../src/coach/lesson/overlap.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { LESSONS, COURSE_DURATION, courseFrame, motionAt, cueAt, lessonStart, createPlayback, reducePlayback, formatTime } from '../src/coach/lesson/course.js';

test('course: all three movements run in order with exact boundary countdowns', () => {
  assert.equal(COURSE_DURATION, 90);
  assert.equal(courseFrame(0).lesson.id, 'reach');
  assert.equal(courseFrame(15.99).lesson.id, 'reach');
  assert.equal(courseFrame(16).lesson.id, 'side');
  assert.equal(courseFrame(16).localTime, 0);
  assert.equal(courseFrame(16).remaining, 54);
  assert.equal(courseFrame(70).lesson.id, 'open');
  assert.equal(courseFrame(90).remaining, 0);
  assert.equal(courseFrame(90).complete, true);
  assert.deepEqual(LESSONS.map((_, index) => lessonStart(index)), [0, 16, 70]);
});
for (const lesson of LESSONS) {
  test(`${lesson.id}: movement starts and ends in the same standing pose with continuous phases`, () => {
    const start = motionAt(lesson.id, 0), end = motionAt(lesson.id, lesson.duration);
    for (const key of ['armAngle', 'lean', 'depth']) assert.ok(Math.abs(start[key] - end[key]) < 1e-10);
    let previous = start;
    for (let time = .01; time <= lesson.duration; time += .01) {
      const value = motionAt(lesson.id, time);
      for (const key of ['armAngle', 'lean', 'depth']) {
        assert.ok(Number.isFinite(value[key]));
        assert.ok(Math.abs(value[key] - previous[key]) < .02, `no snap in ${key} at ${time}`);
      }
      assert.ok(cueAt(lesson.id, time).label.length > 0);
      previous = value;
    }
  });
}
test('side: both sides have equal opposite holds and a neutral midpoint', () => {
  assert.ok(motionAt('side', 10).lean > .2);
  assert.equal(motionAt('side', 10).lean, -motionAt('side', 38).lean);
  assert.equal(motionAt('side', 27 + LAG.lean).lean, 0, 'the trunk passes the middle a moment after the arms (overlap.js)');
  assert.equal(cueAt('side', 10).label, '右側伸展');
  assert.equal(cueAt('side', 38).label, '左側伸展');
});
test('open: arms extend sideways with chest opening, without torso backbend', () => {
  assert.equal(motionAt('open', 10).armAngle, Math.PI / 2);
  assert.ok(motionAt('open', 10).depth < 0);
  assert.equal(motionAt('open', 10).lean, 0);
});
test('pause/resume: time freezes while paused and resumes from the same point', () => {
  let state = reducePlayback(createPlayback(), { type: 'toggle' });
  state = reducePlayback(state, { type: 'tick', delta: 5 });
  state = reducePlayback(state, { type: 'toggle' });
  state = reducePlayback(state, { type: 'tick', delta: 20 });
  assert.equal(state.time, 5);
  state = reducePlayback(state, { type: 'toggle' });
  assert.equal(reducePlayback(state, { type: 'tick', delta: 2 }).time, 7);
});
test('restart: repeated restarts reset the same clock without double counting', () => {
  let state = { ...createPlayback(), time: 42 };
  for (let i = 0; i < 10; i++) state = reducePlayback(state, { type: 'restart' });
  assert.equal(state.time, 0); assert.equal(state.playing, true);
  assert.equal(reducePlayback(state, { type: 'tick', delta: 1 }).time, 1);
});
test('speed: animation, movement countdown and course countdown share one clock', () => {
  let state = reducePlayback(createPlayback(), { type: 'restart' });
  state = reducePlayback(state, { type: 'speed', speed: .5 });
  state = reducePlayback(state, { type: 'tick', delta: 10 });
  assert.equal(state.time, 5); assert.equal(courseFrame(state.time).remaining, 11);
  state = reducePlayback(state, { type: 'speed', speed: 1.5 });
  state = reducePlayback(state, { type: 'tick', delta: 10 });
  assert.equal(state.time, 20);
  assert.equal(courseFrame(state.time).lesson.id, 'side');
  assert.equal(courseFrame(state.time).remaining, 50);
  assert.equal(COURSE_DURATION - state.time, 70);
});
test('seek and selection: paused previews do not play; bounds and completion are clamped', () => {
  let state = reducePlayback({ ...createPlayback(), playing: true }, { type: 'seek', time: lessonStart(2), pause: true });
  assert.equal(state.playing, false); assert.equal(state.time, 70);
  assert.equal(reducePlayback(state, { type: 'tick', delta: 2 }).time, 70);
  state = reducePlayback(state, { type: 'seek', time: 999 });
  assert.equal(state.time, 90); assert.equal(state.playing, false);
  state = reducePlayback(state, { type: 'toggle' });
  assert.equal(state.time, 0); assert.equal(state.playing, true);
  assert.equal(reducePlayback(state, { type: 'seek', time: -5 }).time, 0);
});
test('completion and background pause: stop exactly at end and preserve the resume point', () => {
  let state = reducePlayback(createPlayback(), { type: 'restart' });
  state = reducePlayback(state, { type: 'tick', delta: 86 });
  state = reducePlayback(state, { type: 'pause' });
  assert.equal(reducePlayback(state, { type: 'tick', delta: 60 }).time, 86);
  state = reducePlayback(state, { type: 'toggle' });
  state = reducePlayback(state, { type: 'tick', delta: 10 });
  assert.equal(state.time, 90); assert.equal(state.playing, false);
  assert.equal(reducePlayback(state, { type: 'tick', delta: 100 }).time, 90);
});
test('timing: a slow frame does not lose elapsed time and formatted countdown never goes negative', () => {
  const state = { ...createPlayback(), playing: true };
  assert.equal(reducePlayback(state, { type: 'tick', delta: 2 }).time, 2);
  assert.equal(reducePlayback(state, { type: 'tick', delta: -2 }).time, 0);
  assert.equal(reducePlayback(state, { type: 'tick', delta: NaN }).time, 0);
  assert.equal(formatTime(90), '01:30');
  assert.equal(formatTime(.1), '00:01');
  assert.equal(formatTime(-1), '00:00');
});
test('slow motion: 慢 2× and 慢 4× run the course at half and quarter speed; other speeds are refused', () => {
  let state = reducePlayback(createPlayback(), { type: 'restart' });
  state = reducePlayback(state, { type: 'speed', speed: .25 });
  state = reducePlayback(state, { type: 'tick', delta: 8 });
  assert.equal(state.speed, .25); assert.equal(state.time, 2);
  state = reducePlayback(state, { type: 'speed', speed: .5 });
  state = reducePlayback(state, { type: 'tick', delta: 8 });
  assert.equal(state.time, 6);
  for (const speed of [2, .3, 0, -1]) assert.equal(reducePlayback(state, { type: 'speed', speed }).speed, .5);
});

test('a course or lesson chosen by the address starts once: after a reload or an update the person is back where they were (issue 787)', async () => {
  const { pageChoice, begunURL, courseURL } = await import('../src/coach/lesson/course.js');
  assert.deepEqual(pageChoice('?course=basic2&lesson=2', 3), { fresh: true, lesson: 1 }); assert.deepEqual(pageChoice('?course=basic2', 3), { fresh: true, lesson: null });
  assert.deepEqual(pageChoice('?lesson=9', 3), { fresh: true, lesson: null }); assert.deepEqual(pageChoice('', 3), { fresh: false, lesson: null });
  const begun = begunURL('https://y.test/Yoga2/?course=basic2&lesson=2&report-to=x');
  assert.equal(new URL(begun).searchParams.get('course'), 'basic2', 'the course stays the page\'s'); assert.equal(new URL(begun).searchParams.get('report-to'), 'x');
  const { updateURL } = await import('../src/update.js');
  assert.deepEqual(pageChoice(new URL(updateURL(begun, '9.9.9', 1)).search, 3), { fresh: false, lesson: null }, 'an update keeps it begun');
  const own = courseURL(begun, 'mine-c'); assert.deepEqual(pageChoice(new URL(own).search, 3), { fresh: true, lesson: null }, 'a pack uploaded then opens at its first move');
  assert.equal(new URL(courseURL(begun)).searchParams.has('course'), false);
  const app = (await import('node:fs')).readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(app, /if \(choice\.fresh\) history\.replaceState\(history\.state, '', begunURL\(location\.href\)\)/); assert.match(app, /if \(at && !choice\.fresh && early === null\)/, "nor when a movement was chosen while she came down (issue 2189)");
});

test('issue 2150: 手臂旋轉: forward is from the front down, back and up over the top, as in front crawl; the second half the other way', async () => {
  const { ALL_LESSONS } = await import('../src/coach/lesson/course.js'), l = ALL_LESSONS['arm-circles'];
  for (const [[from], sign] of [[l.holds[0], -1], [l.holds[1], 1]]) { const at = t => l.motion(from + t).left, front = at(4), next = at(4.3); assert.ok(front.depth > .15, 'at the front'); assert.ok(sign * (next.arm - front.arm) > .02, sign < 0 ? 'then down' : 'then up'); }
});
