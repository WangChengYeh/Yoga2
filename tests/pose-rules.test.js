import test from 'node:test';
import assert from 'node:assert/strict';
import { observePose, feedbackWindow, feedbackKey, REQUIRED_POINTS, isFreshResult } from '../src/coach/watch/pose-rules.js';
import { courseFrame } from '../src/coach/lesson/course.js';

function body() {
  const points = Array.from({ length: 33 }, () => ({ x: .5, y: .5, visibility: .99, presence: .99 }));
  const coords = { 0:[.5,.14],11:[.6,.32],12:[.4,.32],13:[.65,.45],14:[.35,.45],15:[.64,.54],16:[.36,.54],23:[.55,.58],24:[.45,.58],25:[.56,.75],26:[.44,.75],27:[.56,.89],28:[.44,.89],31:[.58,.92],32:[.42,.92] };
  for (const [index, [x,y]] of Object.entries(coords)) Object.assign(points[index], { x,y });
  return points;
}
const up = () => { const points = body(); points[15].y = points[16].y = .07; return points; };
const check = (points, time, options = {}) => observePose([points], courseFrame(time), { playing: true, aspect: .75, ...options });

test('stale results from a previous lesson, pause state or delayed frame are rejected', () => {
  const key = feedbackKey(courseFrame(8), true), data = { context:{ key }, capturedAt:100 };
  assert.equal(isFreshResult(data,key,300),true);
  assert.equal(isFreshResult(data,feedbackKey(courseFrame(26),true),300),false);
  assert.equal(isFreshResult(data,feedbackKey(courseFrame(8),false),300),false);
  assert.equal(isFreshResult(data,key,1700),false);
  assert.equal(isFreshResult(data,key,50),false);
});

test('reach feedback: both wrists above the nose are observed; low hands get a limited hint', () => {
  assert.equal(check(up(), 8).code, 'reach-seen');
  assert.equal(check(body(), 8).code, 'reach-hands');
  const one = up(); one[16].y = .5;
  assert.equal(check(one, 8).code, 'reach-hands');
});
test('side feedback: right and left holds follow anatomical directions even when mirrored', () => {
  for (const [time, dx] of [[26,-.08],[38,.08]]) {
    const points = up();
    for (const index of [0,11,12,13,14,15,16]) points[index].x += dx;
    assert.equal(check(points, time).code, 'side-seen');
    assert.equal(check(points.map((p) => ({ ...p, x: 1 - p.x })), time).code, 'side-seen');
    assert.equal(check(points, time === 26 ? 38 : 26).code, 'side-direction');
  }
  assert.equal(check(body(), 26).code, 'side-hands');
});
test('open feedback: only spread and shoulder-level wrists are observed, no depth claim', () => {
  const points = body(); points[15].x = .8; points[16].x = .2; points[15].y = points[16].y = .32;
  const observed = check(points, 58);
  assert.equal(observed.code, 'open-seen'); assert.match(observed.message, /無法確認/);
  points[16].y = .55; assert.equal(check(points, 58).code, 'open-level');
  points[16].y = .32; points[15].x = .61; points[16].x = .39;
  assert.equal(check(points, 58).code, 'open-level');
});
test('confidence gate: each required joint can independently suppress all pose feedback', () => {
  for (const index of REQUIRED_POINTS) {
    const points = up(); points[index].visibility = .3;
    const value = check(points, 8);
    assert.equal(value.code, 'uncertain'); assert.equal(value.valid, false);
  }
  const points = up(); delete points[15].visibility;
  assert.equal(check(points, 8).code, 'uncertain');
  points[15].visibility = .99; points[15].presence = .1;
  assert.equal(check(points, 8).code, 'uncertain');
});
test('framing gate: missing person, multiple people, out-of-frame feet and hands stop judgment', () => {
  assert.equal(observePose([], courseFrame(8)).code, 'missing');
  assert.equal(observePose([up(), up()], courseFrame(8)).code, 'multiple');
  for (const index of [0,15,16,27,28,31,32]) {
    const points = up(); points[index].y = 1.02;
    assert.equal(check(points, 8).code, 'cropped');
  }
});
test('lighting and orientation: dark, sideways, malformed and too-small frames do not judge', () => {
  assert.equal(check(up(), 8, { brightness: 20 }).code, 'dark');
  const side = up(); side[11].x = .51; side[12].x = .49;
  assert.equal(check(side, 8).code, 'front');
  const invalid = up(); invalid[15].x = NaN;
  assert.equal(check(invalid, 8).code, 'uncertain');
  const small = up().map((p) => ({ ...p, x: .5 + (p.x - .5)*.4, y: .5 + (p.y - .5)*.4 }));
  assert.equal(check(small, 8).code, 'small');
});
test('transitions, paused playback and course completion never judge a yoga movement', () => {
  for (const time of [2,17,30,45,50,65]) assert.equal(check(up(), time).code, 'transition');
  assert.equal(check(up(), 8, { playing: false }).code, 'positioned');
  assert.equal(check(up(), 68).code, 'positioned');
  assert.equal(feedbackWindow(courseFrame(26)), 'side-right');
  assert.equal(feedbackWindow(courseFrame(38)), 'side-left');
  assert.notEqual(feedbackKey(courseFrame(8), true), feedbackKey(courseFrame(8), false));
});

test('course 2 holds: cactus, one hand at a time, and star each have their own camera hints', async () => {
  const { ALL_LESSONS } = await import('../src/coach/lesson/course.js');
  const at = (id, localTime, points) => observePose([points], { lesson: ALL_LESSONS[id], localTime, complete: false }, { playing: true, aspect: .75 }).code;
  const cactus = body(); cactus[13].y = cactus[14].y = .32; cactus[15].y = cactus[16].y = .15;
  assert.equal(at('cactus', 8, cactus), 'cactus-seen');
  assert.equal(at('cactus', 8, body()), 'cactus-elbows');
  cactus[15].y = cactus[16].y = .32; assert.equal(at('cactus', 8, cactus), 'cactus-forearms');
  const left = body(); left[15].y = .07;
  assert.equal(at('alternate', 6, left), 'alternate-seen');
  assert.equal(at('alternate', 19, left), 'alternate-other', 'the left hand up while the right is asked');
  assert.equal(at('alternate', 6, body()), 'alternate-hand');
  const right = body(); right[16].y = .07; assert.equal(at('alternate', 19, right), 'alternate-seen');
  // #1496: arms at shoulder height (WorkoutLabs, Five Pointed Star), no longer a V overhead.
  const star = body(); star[15].x = .9; star[16].x = .1; star[15].y = star[16].y = .33;
  assert.equal(at('star', 10, star), 'star-feet');
  star[27].x = star[31].x = .7; star[28].x = star[32].x = .3; assert.equal(at('star', 10, star), 'star-seen');
  star[15].y = star[16].y = .5; assert.equal(at('star', 10, star), 'star-arms');
  star[15].y = star[16].y = .1; assert.equal(at('star', 10, star), 'star-arms', 'a V overhead is not the star');
  assert.equal(at('star', 2, star), 'transition');
});

// Issue 1464 (「開始做側面拍的地板四個」): a floor lesson is filmed from the side. Lying across the picture, the far side
// hidden behind the body, she is in the frame: not 請正面面向手機, not 「有點小」.
test('a floor lesson is checked from the side: the head and the near side are enough', async () => {
  const { ALL_LESSONS } = await import('../src/courses/index.js');
  const lesson = ALL_LESSONS['y1-cat-cow'];
  assert.equal(lesson.side, true); assert.equal(ALL_LESSONS['y1-tree'].side, false);
  const frame = { lesson, localTime: 1, complete: false };
  // On all fours seen from her left: head right, hips left; the right arm and leg hidden.
  const points = Array.from({ length: 33 }, () => ({ x: .5, y: .5, visibility: .2, presence: .99 }));
  const near = { 0:[.82,.42],11:[.72,.46],13:[.72,.6],15:[.72,.74],23:[.32,.46],25:[.32,.62],27:[.14,.64],31:[.08,.65] };
  for (const [i, [x, y]] of Object.entries(near)) Object.assign(points[i], { x, y, visibility: .95 });
  const seen = observePose([points], frame, { playing: false, aspect: 16 / 9 });
  assert.equal(seen.valid, true, seen.message);
  // The same picture in a standing lesson misses the far side.
  assert.equal(observePose([points], { ...frame, lesson: ALL_LESSONS['y1-tree'] }, { playing: false, aspect: 16 / 9 }).valid, false);
  // Without the near knee she is not in the frame.
  points[25].visibility = .2;
  assert.equal(observePose([points], frame, { playing: false, aspect: 16 / 9 }).valid, false);
});

test('issue 2150: on the way down to the mat, checked as the page does it (evaluatePose), nobody far away is asked to come nearer; standing still before it, they are', async () => {
  const { ALL_LESSONS } = await import('../src/courses/index.js'), { evaluatePose } = await import('../src/coach/watch/pose-evaluation.js'), lesson = ALL_LESSONS['y1-cat-cow'];
  const small = Array.from({ length: 33 }, (_, i) => ({ x: .5 + (i % 2 ? .01 : -.01), y: .5 + .18 * i / 32, visibility: .95, presence: .99 }));
  const code = playing => evaluatePose({ landmarks: [small], capturedAt: 1000, brightness: 120 }, { lesson, localTime: 3, complete: false }, { now: 1000, playing, aspect: 9 / 16 }).code;
  assert.equal(code(false), 'small'); assert.notEqual(code(true), 'small');
});

// 力量深蹲 goes down once more after its hold: 「力量深蹲做完：平均 100%」 stood under 「第二次…慢慢蹲下」.
test('issue 2150: how a move went is told once she only comes back, not before she goes down once more', async () => {
  const { heldAll } = await import('../src/coach/watch/pose-rules.js'), { ALL_LESSONS } = await import('../src/coach/lesson/course.js');
  const from = l => { for (let t = 0; t < l.duration; t += .25) if (heldAll({ lesson: { id: l.id }, localTime: t })) return t; return null; };
  for (const l of Object.values(ALL_LESSONS)) { const t = from(l); assert.ok(t !== null && l.duration - t >= 3, `${l.name}: time to read it`); if (l.id !== 'y1-power-squat') assert.ok(t - l.holds.at(-1)[1] <= .25, l.name); else assert.match(l.cue(t).cue, /站起來/); }
});
