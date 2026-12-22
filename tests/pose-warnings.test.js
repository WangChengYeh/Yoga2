// What can hurt reaches the person first (issues 1670, 1748: the checks were there, but only the joint most off was shown),
// and a forward fold is judged by what its lesson says (issue 1782 made the deep folds deep: a comfortable one read as wrong).
import test from 'node:test';
import assert from 'node:assert/strict';
import { lessonCamera, holdMid, ASPECT } from './helpers/lesson-camera.js';
import { ALL_LESSONS, motionAt } from '../src/coach/lesson/course.js';
import { PoseEvaluationEngine, bodyNow } from '../src/coach/watch/pose-evaluation.js';
import { createPoseCompare, HOLD_AT, POSE_INFO, withCompare, isOff } from '../src/coach/watch/pose-compare.js';
import { HintManager } from '../src/coach/talk/hint-manager.js';
import { drawPoseCompare } from '../src/coach/watch/pose-debug.js';
import { readPack, PackError } from '../src/courses/pack.js';
import { BUILT_IN_PACKS } from '../src/courses/index.js';

const see = await lessonCamera(), deg = Math.PI / 180;
/** Three seconds of a person doing this, through the comparison, the judging and the hint: what is told, and the seconds held. */
function told(id, options = {}) {
  let now = 0, hint = null, result = null; const compare = createPoseCompare({ now: () => now }), engine = new PoseEvaluationEngine(), hints = new HintManager({ now: () => now });
  for (; now <= 3000; now += 300) {
    const { data, frame, coach } = see(id, { ...options, at: now }), side = Boolean(frame.lesson.side), body = bodyNow(data, frame, { aspect: ASPECT });
    const compared = compare.update(data.landmarks[0], coach, id, now, ASPECT, now, side, true, body);
    result = engine.update(data, frame, { now, playing: true, aspect: ASPECT, compared }); hint = hints.acceptEvaluation(result, { scope: id });
  }
  return { message: hint.message, code: hint.code, status: result.status, held: compare.latest.held, compared: compare.latest };
}
const lower = (to) => (p) => { const d = p[27][1] - to; for (const i of [27, 29, 31]) p[i][1] -= d; };   // her left foot slides down the standing leg
const gap = (p, a, b) => Math.abs(p[a][0] - p[b][0]);

test('issue 1748: a front knee falling in is the hint, first, and no seconds are held; also in the forward lunge', () => {
  for (const id of ['y1-warrior-1', 'y1-warrior-2', 'lunge']) for (const n of [0, 1]) {
    const t = holdMid(id, n), knee = motionAt(id, t).lunge.front === 'left' ? 25 : 26;
    const r = told(id, { t, move: (p) => { p[knee][0] -= Math.sign(p[knee][0]) * .35 * gap(p, 11, 12); } });
    assert.equal(r.message, '前膝對齊第二腳趾，不要往內倒。', `${id} ${n}`); assert.equal(r.held, 0, `${id} ${n}`);
  }
});
test('issue 1748: warrior 2 bent less than hers, the knee over its own line, is not told its knee falls in', () => {
  for (const back of [3, 5, 7]) {   // she stands up a little: the back leg turns about its foot, the front knee straightens in its own plane
    const r = told('y1-warrior-2', { move(p) {
      const v = [p[23][0] - p[27][0], p[23][1] - p[27][1]], a = -back * deg, d = [v[0] * Math.cos(a) - v[1] * Math.sin(a) - v[0], v[0] * Math.sin(a) + v[1] * Math.cos(a) - v[1]];
      assert.ok(d[1] > 0, 'the hips go up'); const thigh = Math.hypot(...p[24].map((x, i) => x - p[26][i])), shin = Math.hypot(...p[28].map((x, i) => x - p[26][i]));
      for (const i of [0, 11, 12, 13, 14, 15, 16, 19, 20, 23, 24]) { p[i][0] += d[0]; p[i][1] += d[1]; } p[25][0] += d[0] / 2; p[25][1] += d[1] / 2;
      const h = p[24], f = p[28], span = Math.hypot(f[0] - h[0], f[1] - h[1]), u = [(f[0] - h[0]) / span, (f[1] - h[1]) / span], along = (thigh ** 2 - shin ** 2 + span ** 2) / 2 / span, out = Math.sqrt(thigh ** 2 - along ** 2);
      p[26] = [h[0] + u[0] * along + u[1] * out, h[1] + u[1] * along - u[0] * out, f[2]];
    } });
    assert.doesNotMatch(r.message, /往內倒/, `${back}°`); assert.ok(!r.compared.worst.warning, `${back}°`);
  }
});
test('issue 1670: knees caving in a squat is the hint, first, and no seconds are held; standing with the feet apart is not caving in', () => {
  const caving = told('y1-squat', { move(p) { const c = (p[27][0] + p[28][0]) / 2, half = gap(p, 27, 28) * .7 / 2; p[25][0] = c + half; p[26][0] = c - half; } });
  assert.equal(caving.message, '膝蓋往外推，對齊腳尖方向，不要內扣。'); assert.equal(caving.held, 0);
  const upright = told('y1-squat', { change: (m) => ({ ...m, knee: 0, shin: 0, fold: 0 }) });
  assert.equal(upright.status, 'correction'); assert.doesNotMatch(upright.message, /內扣/, 'straight legs apart have the knees closer than the feet too');
});
test('issue 1464: the tree\'s sole on the standing knee is the hint, first, and no seconds are held; on the thigh or the calf it is not told', () => {
  const y = {}; see('y1-tree', { move: (p) => { y.knee = p[26][1]; y.ankle = p[27][1]; } });
  for (const over of [.11, .065, .01]) { const r = told('y1-tree', { move: lower(y.knee + over) }); assert.equal(r.message, '腳掌放在大腿內側或小腿，避開膝蓋。', `ankle ${over} m over the knee`); assert.equal(r.held, 0); }
  for (const to of [y.ankle, y.knee + .2, y.knee - .14]) assert.ok(!told('y1-tree', { move: lower(to) }).compared.worst.warning, `ankle at ${to}`);
});
test('issue 1748: a warning is what the AI, the ring and the voice\'s hint get too, with no angle beside it', () => {
  const r = told('y1-tree', { move: lower(.55) }), scores = withCompare({ inFrame: 9 }, r.compared);
  assert.deepEqual(scores.worst, { part: 'tree-foot-knee', advice: '腳掌放在大腿內側或小腿，避開膝蓋' });
  assert.match(r.compared.hint.cue, /避開膝蓋/); assert.equal(r.code, 'joint-tree-foot-knee');
  const nothing = () => {}, ctx = new Proxy({}, { get: () => nothing, set: () => true });
  assert.equal(drawPoseCompare(ctx, { width: 480, height: 640 }, r.compared, 0).ring.label, '站立腳的膝蓋');
});

const FOLDS = ['y1-fold', 'y1-fold-flex', 'y1-evening', 'wide-fold'];
test('issue 1782: a lesson that says not to chase depth takes a shallower fold as right; the arms are not the hint', () => {
  for (const id of FOLDS) {
    assert.equal(ALL_LESSONS[id].anyDepth, true, id);
    for (const fold of [50, 70, 89]) {
      const r = told(id, { change: (m) => ({ ...m, fold: fold * deg }) });
      assert.equal(r.status, 'matched', `${id} at ${fold}°: ${r.message}`); assert.ok(r.compared.score > 95 && r.held > 2, `${id} at ${fold}°: ${r.compared.score}, held ${r.held}`);
    }
    const arms = told(id, { change: (m) => ({ ...m, left: { ...m.left, arm: 1.2, forearm: 1.2 }, right: { ...m.right, arm: 1.2, forearm: 1.2 } }) });
    assert.equal(arms.status, 'matched', `${id}: hands on the legs or in front: ${arms.message}`);
    const upright = told(id, { change: (m) => ({ ...m, fold: 0 }) });
    assert.match(upright.message, /髖部/, `${id}: standing up is no fold`); assert.ok(upright.compared.score < 40 && upright.held === 0, `${id}: standing up ${upright.compared.score}`);
  }
});
test('issue 1782: the deep fold still asks for her depth', () => {
  assert.ok(!ALL_LESSONS['y1-deep-fold'].anyDepth);
  const half = told('y1-deep-fold', { change: (m) => ({ ...m, fold: 89 * deg }) });
  assert.match(half.message, /髖部/); assert.ok(half.compared.score < HOLD_AT && half.held === 0);
});
test('issue 1782: folded, the knees hidden from the camera: still judged, by the measured fold', () => {
  for (const id of ['y1-evening', 'y1-deep-fold']) {
    const { data, frame, coach } = see(id); for (const i of [25, 26]) data.landmarks[0][i].visibility = .1;
    const r = createPoseCompare({ now: () => 0 }).update(data.landmarks[0], coach, id, 0, ASPECT, null, false, true, bodyNow(data, frame, { aspect: ASPECT }));
    assert.ok(r.score > 98 && !r.hint.none, `${id}: ${r.score} ${r.hint.text}`);
  }
});
test('issue 1782: anyDepth in a course pack is true or false, and nothing else', () => {
  const pack = structuredClone(BUILT_IN_PACKS[0]); pack.lessons[0].anyDepth = 'yes';
  assert.throws(() => readPack(pack), (e) => e instanceof PackError && /anyDepth/.test(e.message));
});

test('issue 1445: who does as the coach does scores as she does in every hold of every lesson, with nothing to put right', () => {
  let holds = 0;
  for (const [id, l] of Object.entries(ALL_LESSONS)) l.holds.forEach(([start, end], n) => {
    const { data, frame, coach } = see(id, { t: (start + end) / 2 }), c = createPoseCompare({ now: () => 0 });
    const r = c.update(data.landmarks[0], coach, id, 0, ASPECT, null, Boolean(l.side), true, bodyNow(data, frame, { aspect: ASPECT }));
    holds++; assert.ok(r.score > 98 && !isOff(r.worst), `${id} ${n}: ${r.score} ${r.worst?.j.key}`);
  });
  assert.ok(holds > 50);
});

test('issue 1496: the cautions of the original page\'s poses say the same as their lessons', () => {
  let same = 0;
  for (const l of Object.values(ALL_LESSONS)) if (POSE_INFO[l.name]) { assert.equal(POSE_INFO[l.name].caution, l.caution, l.name); same++; }
  assert.equal(same, 7);
});
test('issue 1496: folds do not tell people to straighten the knees; twists say the arms; the warriors say which foot', () => {
  const words = (id) => { const l = ALL_LESSONS[id]; return [l.tip, l.caution, ...l.guidance.map(([, s]) => s), ...l.guidance.map(([t]) => l.cue(t).cue)].join('；'); };
  for (const id of ['y1-fold', 'y1-fold-flex', 'y1-evening', 'y1-deep-fold']) { assert.doesNotMatch(words(id), /膝蓋(保持)?伸(長|直)|再伸直一點|腿重新伸長/, id); assert.match(words(id), /椎間盤/, id); }
  for (const id of ['y1-twist', 'y1-twist-both', 'y1-twist-deep']) for (const [t, s] of ALL_LESSONS[id].guidance) if (/轉/.test(s) && /吐氣(往|向)/.test(s)) {
    assert.match(s, /雙手.*平舉/, `${id}: ${s}`); assert.match(ALL_LESSONS[id].cue(t).cue, /吸氣.*雙手往前平舉.*吐氣/, id);
    const m = motionAt(id, ALL_LESSONS[id].holds.find(([h]) => h > t)[0] + 3); assert.equal(m.twist > 0, /左轉/.test(s), `${id}: ${s}: the side she shows`);
  }
  for (const id of ['y1-warrior-1', 'y1-warrior-2']) {
    assert.doesNotMatch(words(id), /微外開/); const l = ALL_LESSONS[id], steps = l.guidance.map(([t]) => l.cue(t).cue), ready = steps.filter((s) => /一大步/.test(s));
    assert.equal(ready.length, 2, id); assert.match(ready[0], id === 'y1-warrior-1' ? /^右腳往前.*左腳尖斜朝外約 45 度/ : /右腳尖轉向右邊，左腳尖微微內轉/); assert.match(ready[1], id === 'y1-warrior-1' ? /左腳往前.*右腳尖斜朝外約 45 度/ : /左腳尖轉向左邊，右腳尖微微內轉/);
    assert.doesNotMatch(steps.at(-1), /準備換邊/, 'both sides are done');
  }
});
