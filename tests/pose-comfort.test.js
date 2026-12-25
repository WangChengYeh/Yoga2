// What a lesson's words allow is right and is not corrected: a comfortable fold (issue 1782 made the deep folds deep: a comfortable one read as wrong),
// the hands no higher than the shoulders, a shallower squat (issue 2150).
import test from 'node:test';
import assert from 'node:assert/strict';
import { lessonCamera, holdMid, ASPECT } from './helpers/lesson-camera.js';
import { told, FOLDS } from './helpers/lesson-told.js';
import { ALL_LESSONS, motionAt } from '../src/coach/lesson/course.js';
import { PoseEvaluationEngine, bodyNow } from '../src/coach/watch/pose-evaluation.js';
import { createPoseCompare } from '../src/coach/watch/pose-compare.js';
import { Standing, bodyTarget, foldShort } from '../src/coach/watch/pose-body.js';
import { learnStanding } from '../src/coach/watch/pose-score.js';
import { readPack, PackError } from '../src/courses/pack.js';
import { BUILT_IN_PACKS } from '../src/courses/index.js';

const see = await lessonCamera(), deg = Math.PI / 180;
const gap = (p, a, b) => Math.abs(p[a][0] - p[b][0]);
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
test('issue 2311: 眼鏡蛇式, 「腰有壓迫感就降低高度」: the chest about 6 cm off the mat or more is right and held; lying flat is told to lift it, also when the camera reads the chest a little higher', () => {
  const low = (part) => ({ change: (m) => ({ ...m, floor: { ...m.floor, trunk: m.floor.trunk * part, arch: m.floor.arch * part, head: m.floor.head * part } }) });
  const chest = (part) => { let y; see('y1-cobra', { ...low(part), move: (p) => { y = (p[11][1] + p[12][1]) / 2; } }); return y; }, up = (part) => (chest(part) - chest(0)) * 100; // cm
  assert.match(ALL_LESSONS['y1-cobra'].caution, /腰有壓迫感就降低高度/);
  let least = 1; for (let part = 1; part >= 0; part -= .01) if (up(part) >= 6) least = part;
  for (const part of [.75, .5, .35, .3, least]) { const r = told('y1-cobra', low(part)); assert.equal(r.status, 'matched', `${up(part).toFixed(1)} cm: ${r.message}`); assert.ok(r.held > 2, `${up(part).toFixed(1)} cm: held ${r.held}`); }
  const error = (degrees) => (p) => { const hip = p[23][2], y = Math.abs(p[11][2] - hip) * Math.tan(degrees * deg); for (const i of [0, 11, 12]) p[i][1] += y; }; // the model reads a low chest 2 to 5 degrees high
  for (const move of [() => {}, error(3), error(5)]) { const r = told('y1-cobra', { ...low(0), move }); assert.match(r.message, /上半身抬高一點/, r.message); assert.equal(r.held, 0); }
});
test('issue 2150: 向前馬步, the deepest single-knee move, says who should take care, and 「膝蓋痛就少彎一點」 is right and held', () => {
  const l = ALL_LESSONS.lunge; assert.match(l.caution, /^膝蓋痛就少彎一點；.*有傷.*先諮詢專業人員/); // the only one of 訓練重點課程 that had none
  for (const part of [1, .7, .55]) for (const n of [0, 1]) { const r = told('lunge', { t: holdMid('lunge', n), change: (m) => ({ ...m, lunge: { ...m.lunge, stride: m.lunge.stride * part, back: m.lunge.back * part } }) }); assert.equal(r.status, 'matched', `${part} ${n}: ${r.message}`); assert.ok(r.held > 2, `${part} ${n}`); }
  assert.match(told('lunge', { change: (m) => ({ ...m, lunge: { ...m.lunge, stride: 0, back: 0 } }) }).message, /前腳再往前跨/, 'standing is no lunge');
});
