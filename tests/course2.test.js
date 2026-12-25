import test from 'node:test';
import assert from 'node:assert/strict';
// The course is chosen by the page address; pick 基本課程二 before loading.
globalThis.location = { search: '?course=basic2', href: 'https://example.test/?course=basic2' };
const { COURSE, COURSES, LESSONS, ALL_LESSONS, COURSE_DURATION, courseFrame, motionAt, cueAt } = await import('../src/coach/lesson/course.js');
const { evaluatePose, coursePoseTarget, STAR_FEET_MIN } = await import('../src/coach/watch/pose-evaluation.js');
const { feedbackWindow } = await import('../src/coach/watch/pose-rules.js');
const { GUIDANCE, GUIDANCE_TIPS } = await import('../src/coach/lesson/guidance.js');

// A frontal camera sample of a person doing the course motion at `time`.
function sample(time, { feet = null, arm = {}, aspect = .75 } = {}) {
  const frame = courseFrame(time), m = motionAt(frame.lesson.id, frame.localTime);
  const p = Array.from({ length: 33 }, () => ({ x: .5, y: .5, z: 0, visibility: .99, presence: .99 }));
  const put = (i, x, y) => Object.assign(p[i], { x, y });
  put(0, .5, .3);
  const spread = feet ?? m.legSpread;
  for (const [s, side, sh, e, w, h, k, a, f] of [[1, 'left', 11, 13, 15, 23, 25, 27, 31], [-1, 'right', 12, 14, 16, 24, 26, 28, 32]]) {
    const up = (arm[side] ?? m[side].arm), fore = m[side].forearm + (up - m[side].arm), x = .5 + s * .09, y = .45;
    put(sh, x, y); put(e, x + s * Math.sin(up) * .12 / aspect, y + Math.cos(up) * .12);
    put(w, p[e].x + s * Math.sin(fore) * .11 / aspect, p[e].y + Math.cos(fore) * .11);
    put(h, .5 + s * .06, .62);
    put(k, p[h].x + s * Math.sin(spread) * .16 / aspect, .62 + Math.cos(spread) * .16);
    put(a, p[k].x + s * Math.sin(spread) * .15 / aspect, p[k].y + Math.cos(spread) * .15);
    put(f, p[a].x + s * .01, p[a].y + .02);
  }
  return { landmarks: [p], brightness: 100, capturedAt: 0, mirrored: false };
}
// 骨架對齊比對 (issue 1445): the person against the coach doing the course (the same sample without mistakes).
const { comparedWith } = await import('./helpers/pose-samples.js');
const judge = (time, options = {}) => evaluatePose(sample(time, options), courseFrame(time), { playing: true, now: 0, aspect: .75, compared: comparedWith(sample(time, options).landmarks[0], sample(time, { aspect: options.aspect }).landmarks[0]) });

test('基本課程二 is chosen by ?course=basic2 and holds three standing lessons', () => {
  assert.equal(COURSE.id, 'basic2');
  assert.deepEqual(LESSONS.map((lesson) => lesson.id), ['cactus', 'alternate', 'star']);
  assert.equal(COURSE_DURATION, 64);
  assert.deepEqual(COURSES.map((course) => course.id).slice(0, 2), ['basic', 'basic2']);
  assert.equal(courseFrame(20).lesson.id, 'alternate');
  assert.equal(courseFrame(64).complete, true);
});

test('every lesson has motion, cues, holds, spoken guidance and tips; unknown ids are refused', () => {
  for (const [id, lesson] of Object.entries(ALL_LESSONS)) {
    for (let t = 0; t <= lesson.duration; t += .5) {
      const m = motionAt(id, t);
      for (const v of [m.armAngle, m.lean, m.depth, m.legSpread, m.left.arm, m.left.forearm, m.right.arm, m.right.forearm]) assert.ok(Number.isFinite(v), `${id} ${t}`);
      assert.ok(cueAt(id, t).label);
    }
    assert.ok(lesson.holds.length >= 1 && GUIDANCE[id]?.length >= 3 && GUIDANCE_TIPS[id], id);
    for (const [start, end] of lesson.holds) assert.ok(start >= 0 && end <= lesson.duration && start < end);
  }
  assert.throws(() => motionAt('headstand', 1), /Unknown movement/);
});

test('the coach starts and ends each new lesson standing, arms down, feet together', () => {
  for (const id of ['cactus', 'alternate', 'star']) for (const t of [0, ALL_LESSONS[id].duration]) {
    const m = motionAt(id, t);
    assert.ok(m.left.arm < .2 && m.right.arm < .2 && m.legSpread === 0 && Math.abs(m.left.forearm - m.left.arm) < 1e-9, `${id} ${t}`);
  }
});

test('targets: cactus elbows at a right angle, one arm up in alternate, feet apart in star', () => {
  const cactus = coursePoseTarget(courseFrame(9));
  assert.equal(cactus.phase, 'cactus-hold'); assert.equal(cactus.leftElbow, 90); assert.equal(cactus.leftArmElevation, 90);
  const left = coursePoseTarget(courseFrame(18 + 6)), right = coursePoseTarget(courseFrame(18 + 19));
  assert.equal(left.phase, 'alternate-left'); assert.ok(left.leftArmElevation > 160 && left.rightArmElevation < 10);
  assert.equal(right.phase, 'alternate-right'); assert.ok(right.rightArmElevation > 160 && right.leftArmElevation < 10);
  const star = coursePoseTarget(courseFrame(44 + 10));
  assert.equal(star.phase, 'star-hold'); assert.equal(star.feetWidth, STAR_FEET_MIN); assert.equal(star.armElevation, 90, '#1496: arms at shoulder height (WorkoutLabs, Five Pointed Star)');
  assert.equal(feedbackWindow(courseFrame(18 + 11)), 'alternate-transition');
});

test('a person who follows the coach is matched in every hold', () => {
  for (const time of [9, 18 + 6, 18 + 19, 44 + 10]) {
    const result = judge(time);
    assert.equal(result.status, 'matched', `${time}: ${result.hints.map((h) => h.code)}`);
  }
});

test('mistakes get the right hint: the joint most off, by its cue (issue 1445)', () => {
  // Cactus with straight arms out to the side: an elbow is the one told.
  const frame = courseFrame(9), flat = sample(9); for (const [e, w, s] of [[13, 15, 1], [14, 16, -1]]) { flat.landmarks[0][w].x = flat.landmarks[0][e].x + s * .14; flat.landmarks[0][w].y = flat.landmarks[0][e].y; }
  const cactus = evaluatePose(flat, frame, { playing: true, now: 0, aspect: .75, compared: comparedWith(flat.landmarks[0], sample(9).landmarks[0]) });
  assert.equal(cactus.status, 'correction'); assert.match(cactus.hints[0].code, /^joint-(lel|rel)$/);
  // Alternate: the wrong hand raised: which one it is to be.
  const wrong = judge(18 + 6, { arm: { left: .12, right: Math.PI - .24 } }); assert.equal(wrong.status, 'correction'); assert.equal(wrong.hints[0].code, 'joint-down'); assert.match(wrong.hints[0].say, /^換[左右]手往上舉。$/);
  // Star with feet together: a hip or a knee.
  const together = judge(44 + 10, { feet: 0 }); assert.equal(together.status, 'correction'); assert.match(together.hints[0].code, /^joint-(lhip|rhip|lknee|rknee|lank|rank)$/);
});
