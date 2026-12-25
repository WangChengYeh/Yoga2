// What can hurt reaches the person first (issues 1670, 1748: the checks were there, but only the joint most off was shown),
// and a forward fold is judged by what its lesson says (issue 1782 made the deep folds deep: a comfortable one read as wrong).
import test from 'node:test';
import assert from 'node:assert/strict';
import { lessonCamera, holdMid, ASPECT } from './helpers/lesson-camera.js';
import { ALL_LESSONS, motionAt } from '../src/coach/lesson/course.js';
import { PoseEvaluationEngine, bodyNow } from '../src/coach/watch/pose-evaluation.js';
import { createPoseCompare, HOLD_AT, POSE_INFO, withCompare, isOff } from '../src/coach/watch/pose-compare.js';
import { Standing, bodyTarget, foldShort } from '../src/coach/watch/pose-body.js';
import { learnStanding } from '../src/coach/watch/pose-score.js';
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

// American Heart Association and ACE (docs/POSE_REVIEW.md): a held breath raises the blood pressure; lifted heels or a rounded back say the squat is deep enough.
test('issue 2268: the squats say to keep breathing, and none asks for a lower second hold', () => {
  for (const id of ['y1-squat', 'y1-squat-strength', 'y1-power-squat']) assert.match(ALL_LESSONS[id].caution, /不要憋氣；高血壓/, id);
  const strength = ALL_LESSONS['y1-squat-strength']; for (const [from] of strength.holds) assert.doesNotMatch(strength.cue(from + 1).cue, /更低/);
  const squat = ALL_LESSONS['y1-squat']; assert.match(squat.cue(squat.holds[0][0] + 1).cue, /腳跟踩穩.*不要憋氣/);
});
test('issue 1748: a front knee falling in is the hint, first, and no seconds are held; also in the forward lunge', () => {
  for (const id of ['y1-warrior-1', 'y1-warrior-2', 'lunge']) for (const n of [0, 1]) {
    const t = holdMid(id, n), knee = motionAt(id, t).lunge.front === 'left' ? 25 : 26;
    const r = told(id, { t, move: (p) => { p[knee][0] -= Math.sign(p[knee][0]) * .35 * gap(p, 11, 12); } });
    assert.equal(r.message, '前膝對齊第二腳趾，不要往內倒。', `${id} ${n}`); assert.equal(r.held, 0, `${id} ${n}`);
  }
});
/** Warrior II not as deep as hers: the back leg turns about its foot by so many degrees, the front knee opens in its own plane, over its line. */
const higher = (left, back) => (p) => {
  const [hip, knee, foot, bHip, bKnee, bFoot, s] = left ? [23, 25, 27, 24, 26, 28, -1] : [24, 26, 28, 23, 25, 27, 1];
  const v = [p[bHip][0] - p[bFoot][0], p[bHip][1] - p[bFoot][1]], a = -s * back * deg, d = [v[0] * Math.cos(a) - v[1] * Math.sin(a) - v[0], v[0] * Math.sin(a) + v[1] * Math.cos(a) - v[1]];
  assert.ok(back === 0 || d[1] > 0, 'the hips go up'); const thigh = Math.hypot(...p[hip].map((x, i) => x - p[knee][i])), shin = Math.hypot(...p[foot].map((x, i) => x - p[knee][i]));
  for (const i of [0, 11, 12, 13, 14, 15, 16, 19, 20, 23, 24]) { p[i][0] += d[0]; p[i][1] += d[1]; } p[bKnee][0] += d[0] / 2; p[bKnee][1] += d[1] / 2;
  const h = p[hip], f = p[foot], span = Math.hypot(f[0] - h[0], f[1] - h[1]), u = [(f[0] - h[0]) / span, (f[1] - h[1]) / span], along = (thigh ** 2 - shin ** 2 + span ** 2) / 2 / span, out = Math.sqrt(Math.max(0, thigh ** 2 - along ** 2));
  p[knee] = [h[0] + u[0] * along + s * u[1] * out, h[1] + u[1] * along - s * u[0] * out, f[2]];
};
/** One leg looks longer or shorter than the other: grown from its hip. */
const grown = (left, by) => (p) => { const h = p[left ? 23 : 24]; for (const i of left ? [25, 27, 29, 31] : [26, 28, 30, 32]) if (p[i]) p[i] = p[i].map((x, k) => h[k] + (x - h[k]) * by); };
/** The phone stands to one side of her. */
const aside = (angle) => (p) => { const c = Math.cos(angle * deg), s = Math.sin(angle * deg); for (const i in p) if (p[i]) p[i] = [p[i][0] * c + p[i][2] * s, p[i][1], p[i][2] * c - p[i][0] * s]; };
let seed = 7; const chance = () => (seed = seed * 16807 % 2147483647) / 2147483647;
/** The camera's own error: each joint up to this far (m) off, another way in every reading. */
const shaky = (by) => (p) => { for (const i in p) if (p[i]) for (const k of [0, 1]) p[i][k] += (chance() - .5) * 2 * by; };
const kneeIn = (left, by) => (p) => { const k = left ? 25 : 26; p[k][0] -= Math.sign(p[k][0]) * by * gap(p, 11, 12); };
test('issue 1748: a good warrior 2 is never told its knee falls in, however deep, whichever side, one leg looking longer, the phone aside; a knee .35 shoulder widths in is', () => {
  let good = 0;
  for (const n of [0, 1]) {
    const t = holdMid('y1-warrior-2', n), left = motionAt('y1-warrior-2', t).lunge.front === 'left';
    for (const back of [0, 3, 5, 7, 10]) for (const long of [.92, 1, 1.08]) for (const leg of [left, !left]) for (const angle of [-15, 0, 15]) {
      const all = [higher(left, back), grown(leg, long), aside(angle), shaky(.006)], name = `front ${left ? 'left' : 'right'}, ${back}° higher, ${leg === left ? 'front' : 'back'} leg × ${long}, phone ${angle}°`;
      const c = createPoseCompare({ now: () => 0 }); let now = 0;
      for (let i = 0; i < 2; i++, good++) { const { data, frame, coach } = see('y1-warrior-2', { t, move: (p) => all.forEach((f) => f(p)) }), r = c.update(data.landmarks[0], coach, 'w', now += 300, ASPECT, null, false, true, bodyNow(data, frame, { aspect: ASPECT })); assert.ok(!r.worst.warning, name); }
    }
    for (const long of [.95, 1, 1.05]) for (const angle of [-10, 0, 10]) {
      const r = told('y1-warrior-2', { t, move: (p) => [kneeIn(left, .35), grown(left, long), aside(angle), shaky(.004)].forEach((f) => f(p)) });
      assert.match(r.message, /往內倒/, `front ${left}, × ${long}, ${angle}°`);
    }
  }
  assert.ok(good > 300);
});
test('issue 1748: a warning at the edge of its limit does not come and go', () => {
  const t = holdMid('y1-warrior-1', 0), left = motionAt('y1-warrior-1', t).lunge.front === 'left', c = createPoseCompare({ now: () => 0 }); let now = 0;
  const at = (by) => { const { data, frame, coach } = see('y1-warrior-1', { t, move: kneeIn(left, by) }); return Boolean(c.update(data.landmarks[0], coach, 'w', now += 300, ASPECT, null, false, true, bodyNow(data, frame, { aspect: ASPECT })).worst?.warning); };
  let on = 0; while (!at(on)) on += .01;                       // the knee goes in until it is told
  assert.deepEqual([-.02, 0, -.03, .01, -.04].map((d) => at(on + d)), [true, true, true, true, true], 'about there: it stays');
  assert.equal(at(on - .1), false, 'put right'); assert.equal(at(on - .04), false, 'and it does not come back before the limit');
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

const FOLDS = ['y1-fold', 'y1-fold-flex', 'y1-evening', 'y1-deep-fold', 'wide-fold'];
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
test('issue 1782: a lesson that does not say so still asks for her depth (a course pack)', () => {
  const motion = motionAt('y1-deep-fold', holdMid('y1-deep-fold')), { fold, foldLeast } = bodyTarget(motion, {}); assert.equal(foldLeast, fold);
  assert.ok(foldShort({ fold, foldLeast }, { fold: 89 }) > 25); assert.equal(bodyTarget(motion, ALL_LESSONS['y1-deep-fold']).foldLeast, 40);
});
test('issue 2150: 深度前彎 says 「停在今天舒服的深度」 (#2282): a comfortable fold is not told to go further, and its breath does not ask for more either', () => {
  const l = ALL_LESSONS['y1-deep-fold']; assert.match(l.cue(l.holds[0][0] + 1).cue, /舒服的深度/);
  for (const fold of [60, 89, 100]) { const r = told('y1-deep-fold', { change: (m) => ({ ...m, fold: fold * deg }) }); assert.equal(r.status, 'matched', `${fold}°: ${r.message}`); assert.ok(r.held > 2, `${fold}°: held ${r.held}`); }
  for (const id of FOLDS) assert.doesNotMatch(ALL_LESSONS[id].breath, /再往下|加深|再深/, id);
});
test('issue 2150: a hurt shoulder does not go overhead (#2294): it stands on the screen, and arms held level are not told to go up; hanging, bent or the other arm still are', () => {
  const set = (s, arm, forearm = arm) => (m) => ({ ...m, [s]: { ...m[s], arm: arm * deg, forearm: forearm * deg } }), both = (...a) => (m) => set('right', ...a)(set('left', ...a)(m));
  for (const id of ['reach', 'alternate', 'y1-morning-sun']) assert.match(ALL_LESSONS[id].caution, /^肩、頸有傷，雙手不要舉過頭/, id);
  for (const id of ['open', 'cactus', 'arm-circles', 'forearm-turn', 'reach-behind']) assert.match(ALL_LESSONS[id].caution, /肩膀有傷或剛動過手術，先諮詢專業人員/, id);
  for (const id of ['reach', 'y1-morning-sun']) {
    for (const a of [75, 90, 110]) { const r = told(id, { change: both(a) }); assert.equal(r.status, 'matched', `${id} ${a}°: ${r.message}`); assert.ok(r.held > 2, `${id} ${a}°`); }
    for (const [name, change] of [['hanging', both(12)], ['half up', both(45)], ['one arm', set('left', 12)], ['bent', both(120, 30)]]) assert.equal(told(id, { change }).status, 'correction', `${id} ${name}`);
  }
  for (const [n, up, other] of [[0, 'left', 'right'], [1, 'right', 'left']]) { const t = holdMid('alternate', n), at = (change) => told('alternate', { t, change }).status;
    assert.equal(at(set(up, 90)), 'matched', `${up} level`); assert.equal(at(set(up, 12)), 'correction'); assert.equal(at((m) => set(other, 90)(set(up, 12)(m))), 'correction', 'the other arm'); }
});
test('issue 2150: 「雙手不要舉過頭」: an arm between level and overhead (beside the head, a V) is right as well, not told to go on up; under level, bent or hanging still is', () => {
  const both = (arm, forearm = arm) => (m) => ({ ...m, ...Object.fromEntries(['left', 'right'].map((s) => [s, { ...m[s], arm: Math.min(m[s].arm, arm * deg), forearm: Math.min(m[s].forearm, forearm * deg) }])) });
  for (const [id, n] of [['reach', 0], ['y1-morning-sun', 0], ['alternate', 0], ['alternate', 1]]) { const t = holdMid(id, n);
    for (const a of [90, 105, 116, 122, 130, 140, 150]) { const r = told(id, { t, change: both(a) }); assert.equal(r.status, 'matched', `${id} ${n} ${a}°: ${r.message}`); assert.ok(r.held > 2, `${id} ${n} ${a}°: held ${r.held}`); }
    for (const change of [both(12), both(45), both(120, 30)]) assert.equal(told(id, { t, change }).status, 'correction', `${id} ${n}`);
  }
});
test('issue 2150: 左右側伸展 with a hurt shoulder: its words say how high (the shoulders), and arms there or a little under are right on both sides; hanging, or not leaning, is told', () => {
  const both = (arm) => (m) => ({ ...m, left: { ...m.left, arm: arm * deg, forearm: arm * deg }, right: { ...m.right, arm: arm * deg, forearm: arm * deg } });
  assert.match(ALL_LESSONS.side.caution, /手只舉到肩膀高/); assert.doesNotMatch(ALL_LESSONS.side.caution, /手放低/);
  for (const n of [0, 1]) { const t = holdMid('side', n);
    for (const a of [100, 90, 80, 72]) { const r = told('side', { t, change: both(a) }); assert.equal(r.status, 'matched', `${n} ${a}°: ${r.message}`); assert.ok(r.held > 2, `${n} ${a}°`); }
    assert.equal(told('side', { t, change: both(12) }).status, 'correction', `${n} hanging`); assert.equal(told('side', { t, change: (m) => ({ ...both(90)(m), lean: 0 }) }).status, 'correction', `${n} upright`);
  }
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

test('issue 1885: the cautions of the original page\'s poses say the same as their lessons', () => {
  let same = 0;
  for (const l of Object.values(ALL_LESSONS)) if (POSE_INFO[l.name]) { assert.equal(POSE_INFO[l.name].caution, l.caution, l.name); same++; }
  assert.equal(same, 7);
});
test('issue 1885: folds do not tell people to straighten the knees; twists say the arms; the warriors say which foot', () => {
  const words = (id) => { const l = ALL_LESSONS[id]; return [l.tip, l.caution, ...l.guidance.map(([, s]) => s), ...l.guidance.map(([t]) => l.cue(t).cue)].join('；'); };
  for (const id of ['y1-fold', 'y1-fold-flex', 'y1-evening', 'y1-deep-fold']) { assert.doesNotMatch(words(id), /膝蓋(保持)?伸(長|直)|再伸直一點|腿重新伸長/, id); assert.match(words(id), /椎間盤/, id); }
  for (const id of ['y1-twist', 'y1-twist-both', 'y1-twist-deep']) {
    const turns = ALL_LESSONS[id].guidance.filter(([, s]) => /轉/.test(s) && /吐氣(往|向)/.test(s));
    // Every twist lesson turns both ways, so both turns are read here; a line worded so this misses it would leave nothing to check.
    assert.deepEqual(turns.map(([, s]) => (/左轉/.test(s) ? '左' : '右')).sort(), ['右', '左'].sort(), `${id}: one turn each way is checked`);
    for (const [t, s] of turns) {
      assert.match(s, /雙手.*平舉/, `${id}: ${s}`); assert.match(ALL_LESSONS[id].cue(t).cue, /吸氣.*雙手往前平舉.*吐氣/, id);
      const m = motionAt(id, ALL_LESSONS[id].holds.find(([h]) => h > t)[0] + 3); assert.equal(m.twist > 0, /左轉/.test(s), `${id}: ${s}: the side she shows`);
    }
  }
  for (const id of ['y1-warrior-1', 'y1-warrior-2']) {
    assert.doesNotMatch(words(id), /微外開/); const l = ALL_LESSONS[id], steps = l.guidance.map(([t]) => l.cue(t).cue), ready = steps.filter((s) => /一大步/.test(s));
    assert.equal(ready.length, 2, id); assert.match(ready[0], id === 'y1-warrior-1' ? /^右腳往前.*左腳尖斜朝外約 45 度/ : /右腳尖轉向右邊，左腳尖微微內轉/); assert.match(ready[1], id === 'y1-warrior-1' ? /左腳往前.*右腳尖斜朝外約 45 度/ : /左腳尖轉向左邊，右腳尖微微內轉/);
    assert.doesNotMatch(steps.at(-1), /準備換邊/, 'both sides are done');
  }
});
test('issue 2046: while she warns that a knee can get hurt, the score is no perfect one; done right it is', () => {
  const score = r => r.compared.score ?? r.compared.ev?.score, knees = (p) => { const c = (p[27][0] + p[28][0]) / 2, half = gap(p, 27, 28) * .7 / 2; p[25][0] = c + half; p[26][0] = c - half; };
  const caving = told('y1-squat', { move: knees }), right = told('y1-squat'); assert.ok(score(caving) <= 80, `${score(caving)}`); assert.ok(score(right) > 95, `${score(right)}`);
  for (const id of ['y1-warrior-1', 'y1-warrior-2', 'lunge']) { const t = holdMid(id, 0), k = motionAt(id, t).lunge.front === 'left' ? 25 : 26, r = told(id, { t, move: (p) => { p[k][0] -= Math.sign(p[k][0]) * .35 * gap(p, 11, 12); } }); assert.ok(score(r) <= 80, `${id} ${score(r)}`); }
});
test('issue 2055: the ideal skeleton lies on who does the pose right, also where a thigh points at the phone (戰士一式, the lunge, the squats, the twists)', () => {
  const picture = p => [p[0] * ASPECT, p[1]], far = (a, b) => Math.hypot(picture(a)[0] - picture(b)[0], picture(a)[1] - picture(b)[1]);
  for (const [id, n] of [['y1-warrior-1', 0], ['y1-warrior-1', 1], ['lunge', 0], ['y1-squat', 0], ['y1-twist', 0]]) {
    let now = 0; const c = createPoseCompare({ now: () => now });
    const read = (key, options) => { const { data, frame, coach } = see(key, { ...options, at: now }), body = bodyNow(data, frame, { aspect: ASPECT }); c.update(data.landmarks[0], coach, key, now, ASPECT, now, false, true, body); now += 300; };
    for (let i = 0; i < 8; i++) read('reach', { t: .2 }); for (let i = 0; i < 12; i++) read(id, { t: holdMid(id, n) }); // the build is learnt standing
    for (const i of [13, 14, 15, 16, 25, 26, 27, 28]) assert.ok(far(c.latest.coach[i], c.latest.user[i]) < .08, `${id} ${n}: joint ${i} is ${far(c.latest.coach[i], c.latest.user[i]).toFixed(3)} of the picture off`);
  }
});
test('issue 2066: coming up from a forward fold more slowly than she does, the person\'s own build stays learnt: the ideal skeleton lies on who stands right again', () => {
  let now = 0; const c = createPoseCompare({ now: () => now }), sizes = () => ({ ...c.diagnostics.lengths });
  const read = (id, t, late = 0) => { const person = see(id, { t: Math.max(0, t - late), at: now }), { frame, coach } = see(id, { t, at: now }); c.update(person.data.landmarks[0], coach, id, now, ASPECT, now, false, true, bodyNow(person.data, frame, { aspect: ASPECT })); now += 330; };
  for (let i = 0; i < 12; i++) read('y1-mountain', 1 + i * .33); const own = sizes(), fold = 'y1-fold'; for (let t = 0; t < ALL_LESSONS[fold].duration; t += .33) read(fold, t, 1.2);
  const after = sizes(); for (const k of ['11-13', '13-15', '23-25', '25-27']) { const v = after[k]; assert.ok(v < own[k] * 1.08, `${k}: ${own[k].toFixed(2)} → ${v.toFixed(2)}`); }
});
test('issue 2066: 前臂外轉: a forearm on its way out that looks bent up (a phone on the floor) is right; a forearm that hangs is not', () => {
  const id = 'forearm-turn', up = by => p => { for (const [el, wr, ...tips] of [[13, 15, 17, 19, 21], [14, 16, 18, 20, 22]]) { const y = p[el][1], x = p[wr][0] - p[el][0], r = Math.hypot(x, p[wr][1] - y), a = Math.atan2(p[wr][1] - y, Math.abs(x)) + by * deg, dx = Math.sign(x) * r * Math.cos(a) - x, dy = r * Math.sin(a) + y - p[wr][1]; for (const i of [wr, ...tips]) if (p[i]) { p[i][0] += dx; p[i][1] += dy; } } };
  assert.doesNotMatch(told(id, { t: 6, move: up(28) }).message, /手肘/); assert.match(told(id, { t: 6, move: up(-60) }).message, /手肘/);
});
/** The other foot in front: the whole pose the other way round, left for right. */
const otherWay = (p) => { const was = { ...p }; for (const i in was) { const n = Number(i), o = n === 0 ? 0 : n % 2 ? n + 1 : n - 1; if (was[o]) p[n] = [-was[o][0], was[o][1], was[o][2]]; } };
test('issue 2150: the wrong foot in front, or the other knee bent, with the phone to one side: change over, not a knee falling in', () => {
  for (const [id, words] of [['lunge', /^前後腳換過來/], ['y1-warrior-2', /^換邊/]]) for (const n of [0, 1]) for (const angle of [-15, -8, 0, 8, 15]) {
    const r = told(id, { t: holdMid(id, n), move: (p) => { otherWay(p); aside(angle)(p); } });
    assert.match(r.message, words, `${id} ${n}, phone ${angle}°`); assert.ok(!r.compared.worst?.warning, `${id} ${n} ${angle}: no mark on that knee`); assert.equal(r.held, 0);
  }
});
test('issue 2150: a correction whose words name no side carries the leg it is about: the other one on the second side', () => {
  const legs = [0, 1].map((n) => { const t = holdMid('y1-warrior-1', n), left = motionAt('y1-warrior-1', t).lunge.front === 'left', manager = new HintManager({ now: () => 3000 });
    let now = 0, result; const compare = createPoseCompare({ now: () => now }), engine = new PoseEvaluationEngine();
    for (; now <= 3000; now += 300) { const { data, frame, coach } = see('y1-warrior-1', { t, at: now, move: kneeIn(left, .35) }); const compared = compare.update(data.landmarks[0], coach, 'w', now, ASPECT, now, false, true, bodyNow(data, frame, { aspect: ASPECT })); result = engine.update(data, frame, { now, playing: true, aspect: ASPECT, compared }); }
    const hint = manager.acceptEvaluation(result, { scope: 'w' }); assert.match(hint.say, /^前膝/); assert.equal(hint.limb, left ? 'left' : 'right'); return hint.limb; });
  assert.notEqual(legs[0], legs[1]);
});
test('issue 2150: a squat not deep enough is told to go down, not that the knees fall in, also with shorter legs; knees in at half depth are still told', () => {
  const legs = (by) => (p) => { const hip = [23, 24].map((i) => [...p[i]]); for (const i of [25, 27, 29, 31]) p[i] = p[i].map((x, k) => hip[0][k] + (x - hip[0][k]) * by); for (const i of [26, 28, 30, 32]) p[i] = p[i].map((x, k) => hip[1][k] + (x - hip[1][k]) * by); };
  const at = (part) => (m) => ({ ...m, knee: m.knee * part, shin: m.shin * part, fold: m.fold * part });
  for (const by of [.92, 1, 1.08]) for (const part of [.2, .35, .5]) assert.doesNotMatch(told('y1-squat', { change: at(part), move: legs(by) }).message, /內扣/, `legs × ${by}, ${part} of the depth`);
  // Standing before the first squat, feet as wide as in a squat: how tall this person's legs look is learnt there, and a quarter of the depth is told as such.
  for (const by of [.92, 1, 1.08]) { let now = 0, result; const standing = new Standing(), compare = createPoseCompare({ now: () => now }), engine = new PoseEvaluationEngine();
    for (let i = 0; i < 8; i++) { const { data, frame } = see('y1-squat', { t: .5 + i * .1, move: legs(by) }); learnStanding(standing, data.landmarks[0], frame, ASPECT); } assert.ok(standing.heights.length > 5, 'learnt');
    for (; now <= 3000; now += 300) { const { data, frame, coach } = see('y1-squat', { at: now, change: at(.25), move: legs(by) }), compared = compare.update(data.landmarks[0], coach, 'y1-squat', now, ASPECT, now, false, true, bodyNow(data, frame, { aspect: ASPECT, standing })); result = engine.update(data, frame, { now, playing: true, aspect: ASPECT, compared }); }
    assert.match(result.message, /^再往下蹲一點/, `legs × ${by}`); }
  const caving = told('y1-squat', { change: at(.55), move(p) { const c = (p[27][0] + p[28][0]) / 2, half = gap(p, 27, 28) * .55 / 2; p[25][0] = c + half; p[26][0] = c - half; } });
  assert.match(caving.message, /內扣/);
});
test('issue 2150: 「膝蓋痛就減少深度」, 「撐不住就站高一點」: less than half of hers is right and held in all three squats; a quarter, or standing, is told', () => {
  const at = (part) => (m) => ({ ...m, knee: m.knee * part, shin: m.shin * part, fold: m.fold * part });
  assert.match(ALL_LESSONS['y1-squat-strength'].cue(24).cue, /站高一點/);
  for (const id of ['y1-squat', 'y1-squat-strength', 'y1-power-squat']) {
    assert.match(ALL_LESSONS[id].caution, /膝蓋痛就減少深度/, id);
    for (const [part, right] of [[.5, true], [.38, true], [.25, false], [0, false]]) { let now = 0, result; const standing = new Standing(), compare = createPoseCompare({ now: () => now }), engine = new PoseEvaluationEngine(); // how tall their legs look is learnt first
      for (let i = 0; i < 8; i++) { const { data, frame } = see('y1-mountain', { t: .5 + i * .1 }); learnStanding(standing, data.landmarks[0], frame, ASPECT); }
      for (; now <= 3000; now += 300) { const { data, frame, coach } = see(id, { at: now, change: at(part) }), compared = compare.update(data.landmarks[0], coach, id, now, ASPECT, now, false, true, bodyNow(data, frame, { aspect: ASPECT, standing })); result = engine.update(data, frame, { now, playing: true, aspect: ASPECT, compared }); }
      if (right) { assert.equal(result.status, 'matched', `${id} ${part}: ${result.message}`); assert.ok(compare.latest.held > 2, `${id} ${part}`); } else { assert.match(result.message, /^再往下蹲一點/, `${id} ${part}`); assert.equal(compare.latest.held, 0, `${id} ${part}`); } }
  }
});
test('issue 2150: half a squat is right for a sore knee, and there too the knees falling in are the hint, first, with no seconds held; the knees over the feet are not told', () => {
  const at = (part) => (m) => ({ ...m, knee: m.knee * part, shin: m.shin * part, fold: m.fold * part }), cave = (by) => (p) => { const c = (p[27][0] + p[28][0]) / 2, half = gap(p, 27, 28) * by / 2; p[25][0] = c + half; p[26][0] = c - half; };
  for (const id of ['y1-squat', 'y1-squat-strength', 'y1-power-squat']) for (const part of [.6, .5, .45, .38]) for (const by of [.45, .6, null]) {
    let now = 0, result; const standing = new Standing(), compare = createPoseCompare({ now: () => now }), engine = new PoseEvaluationEngine(), move = by ? cave(by) : () => {};
    for (let i = 0; i < 8; i++) { const { data, frame } = see('y1-mountain', { t: .5 + i * .1 }); learnStanding(standing, data.landmarks[0], frame, ASPECT); }
    for (; now <= 3000; now += 300) { const { data, frame, coach } = see(id, { at: now, change: at(part), move }), compared = compare.update(data.landmarks[0], coach, id, now, ASPECT, now, false, true, bodyNow(data, frame, { aspect: ASPECT, standing })); result = engine.update(data, frame, { now, playing: true, aspect: ASPECT, compared }); }
    const name = `${id}, ${part} of the depth, knees ${by}`; if (by) { assert.match(result.message, /內扣/, name); assert.equal(compare.latest.held, 0, name); } else { assert.equal(result.status, 'matched', `${name}: ${result.message}`); assert.ok(compare.latest.held > 2, name); }
  }
});
test('issue 2150: 向前馬步 and 戰士一式 with the phone aside: a knee fallen in is told, a knee over a foot near the middle line is not', () => {
  for (const id of ['lunge', 'y1-warrior-1']) for (const n of [0, 1]) for (const angle of [-15, -8, 0, 8, 15]) {
    const t = holdMid(id, n), left = motionAt(id, t).lunge.front === 'left', name = `${id} ${n}, phone ${angle}°`;
    // Her front foot, and the knee over it, 8 cm nearer the middle line.
    const near = (p) => { const s = Math.sign(p[left ? 27 : 28][0]), ids = left ? [27, 29, 31] : [28, 30, 32]; for (const i of ids) p[i][0] -= s * .08; p[left ? 25 : 26][0] -= s * .08; };
    assert.match(told(id, { t, move: (p) => [near, kneeIn(left, .5), aside(angle)].forEach((f) => f(p)) }).message, /往內倒/, name);
    assert.doesNotMatch(told(id, { t, move: (p) => [near, aside(angle)].forEach((f) => f(p)) }).message, /往內倒/, `${name}: right`);
  }
});
test('issue 2150: 向前馬步 and 戰士一式: a front knee 17 % of the shoulders inside its foot (as a right one can read with the phone on the floor and aside) is not told, one 30 % inside is', () => {
  for (const id of ['lunge', 'y1-warrior-1']) for (const n of [0, 1]) { const t = holdMid(id, n), left = motionAt(id, t).lunge.front === 'left', over = (p) => { p[left ? 25 : 26][0] = p[left ? 27 : 28][0]; };
    for (const [by, is] of [[.17, false], [.3, true]]) assert.equal(/往內倒/.test(told(id, { t, move: (p) => [over, kneeIn(left, by)].forEach((f) => f(p)) }).message), is, `${id} ${n} ${by}`); }
});
// Everyday Yoga and AAOS (docs/POSE_REVIEW.md): a hurt shoulder does not go overhead, and pain stops an exercise.
test('issue 2268: every arm lesson says what a hurt shoulder does, and tells the person to move, not to watch', () => {
  for (const id of ['reach', 'alternate', 'y1-morning-sun']) assert.match(ALL_LESSONS[id].tip, /不要舉過頭/, id);
  for (const id of ['reach', 'alternate', 'arm-circles', 'cactus', 'forearm-turn', 'open', 'reach-behind']) {
    const l = ALL_LESSONS[id]; assert.match((l.caution || '') + l.tip, /肩、頸有傷|肩膀有傷/, id); for (let t = 0; t < l.duration; t++) assert.doesNotMatch(l.cue(t).cue, /^(請)?觀察/, id);
  }
});
// Osteoporosis Canada (docs/POSE_REVIEW.md): a twist never goes as far as it can.
test('issue 2268: the twists name osteoporosis and never ask for more, the side stretch keeps the hips still', () => {
  for (const id of ['y1-twist', 'y1-twist-both', 'y1-twist-deep']) {
    const l = ALL_LESSONS[id]; assert.match(l.caution, /骨質疏鬆/, id); assert.match(l.cue(l.holds[0][0] + 1).cue, /轉到底/, id);
    for (const [from] of l.holds) assert.doesNotMatch(l.cue(from + 1).cue + l.breath, /加深|再深|多轉/, id);
  }
  assert.match(ALL_LESSONS.side.cue(9).cue, /骨盆不往旁邊推/);
});
// #2268, the teaching pages of docs/POSE_REVIEW.md: hips forced square twist the front knee (戰士), the lifted knee forced back turns the pelvis (樹式).
test('issue 2268: the warriors do not ask for hips forced square, 樹式 not for the knee forced back; what is said of the width is what she does', () => {
  assert.match(ALL_LESSONS['y1-warrior-1'].caution, /骨盆盡量朝前，不硬轉/); assert.match(ALL_LESSONS['y1-warrior-2'].caution, /骨盆不必硬轉正/);
  assert.match(ALL_LESSONS['y1-tree'].caution, /膝蓋朝外但不硬往後壓/); assert.match(ALL_LESSONS['y1-warrior-2'].cue(1).cue, /腳踝到手腕下方/);
});
// The teaching pages of docs/POSE_REVIEW.md: the lift is in the chest, not a sinking waist; a rounded back in 下犬式 means bent knees; the neck stays long in 眼鏡蛇式.
test('issue 2268: the floor poses say what to do with the back, the neck and the breath', () => {
  const all = (id) => { const l = ALL_LESSONS[id]; return [...l.guidance.map(([, s]) => s), ...l.guidance.map(([t]) => l.cue(t).cue)].join('；'); };
  assert.doesNotMatch(all('y1-cat-cow'), /抬頭塌腰/); assert.match(all('y1-cat-cow'), /腰不用力壓/);
  assert.match(all('y1-down-dog'), /背拱起就彎膝蓋/); assert.match(all('y1-cobra'), /不仰頭/);
  assert.match(all('y1-child'), /吐氣，臀部往後坐/); assert.match(all('y1-child'), /吸氣，雙手推地/);
});
// Royal Osteoporosis Society (docs/POSE_REVIEW.md): a rounded back on the way to the toes presses on the spine. YogaUOnline: up slowly with bent knees, a stop when dizzy.
test('issue 2268: every forward bend names osteoporosis, and none asks for more depth', () => {
  for (const id of ['y1-fold', 'y1-fold-flex', 'y1-evening', 'y1-deep-fold', 'wide-fold']) assert.match(ALL_LESSONS[id].caution, /骨質疏鬆/, id);
  const deep = ALL_LESSONS['y1-deep-fold']; assert.match(deep.tip, /彎膝蓋/); assert.doesNotMatch(deep.guidance.map(([t, s]) => s + deep.cue(t).cue).join(), /深處/);
  const wide = ALL_LESSONS['wide-fold'], up = wide.holds[0][1] + 1; assert.match(wide.cue(up).cue, /膝蓋微彎.*頭暈/);
});
