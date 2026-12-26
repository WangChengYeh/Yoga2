// What a lesson's words allow is right and is not corrected: a shallower squat, a lower 眼鏡蛇式, a knee bent less in 向前馬步 (issues 2150, 2311).
// Folds and arms: pose-comfort.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lessonCamera, holdMid, ASPECT } from './helpers/lesson-camera.js';
import { told } from './helpers/lesson-told.js';
import { ALL_LESSONS } from '../src/coach/lesson/course.js';
import { PoseEvaluationEngine, bodyNow } from '../src/coach/watch/pose-evaluation.js';
import { createPoseCompare } from '../src/coach/watch/pose-compare.js';
import { Standing } from '../src/coach/watch/pose-body.js';
import { learnStanding } from '../src/coach/watch/pose-score.js';

const see = await lessonCamera(), deg = Math.PI / 180;
const gap = (p, a, b) => Math.abs(p[a][0] - p[b][0]);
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
  const high = holdMid('y1-cobra', 1), low = (part) => ({ t: high, change: (m) => ({ ...m, floor: { ...m.floor, trunk: m.floor.trunk * part, arch: m.floor.arch * part, head: m.floor.head * part } }) });
  const chest = (part) => { let y; see('y1-cobra', { ...low(part), move: (p) => { y = (p[11][1] + p[12][1]) / 2; } }); return y; }, up = (part) => (chest(part) - chest(0)) * 100; // cm
  assert.match(ALL_LESSONS['y1-cobra'].caution, /腰有壓迫感就降低高度/);
  let least = 1; for (let part = 1; part >= 0; part -= .01) if (up(part) >= 6) least = part;
  for (const part of [.75, .5, .35, .3, least]) { const r = told('y1-cobra', low(part)); assert.equal(r.status, 'matched', `${up(part).toFixed(1)} cm: ${r.message}`); assert.ok(r.held > 2, `${up(part).toFixed(1)} cm: held ${r.held}`); }
  const error = (degrees) => (p) => { const hip = p[23][2], y = Math.abs(p[11][2] - hip) * Math.tan(degrees * deg); for (const i of [0, 11, 12]) p[i][1] += y; }; // the model reads a low chest 2 to 5 degrees high
  for (const move of [() => {}, error(3), error(5)]) { const r = told('y1-cobra', { ...low(0), move }); assert.match(r.message, /上半身抬高一點/, r.message); assert.equal(r.held, 0); }
});
// The beginner sees the low one first (issue 2692); which of the two the coach shows does not matter: low, between and high are each right in both holds.
test('issue 2692: 眼鏡蛇式 shows the low one first and the high one as a choice; either is right and held while she shows the other, lying flat is told in both', () => {
  const l = ALL_LESSONS['y1-cobra'], at = [0, 1].map((n) => holdMid('y1-cobra', n)), floors = at.map((t) => l.motion(t).floor), between = Object.fromEntries(Object.keys(floors[0]).map((k) => [k, (floors[0][k] + floors[1][k]) / 2])), flat = l.motion(17.5).floor;
  assert.equal(l.holds.length, 2); assert.ok(floors[0].trunk < 30 && floors[1].trunk > 45, 'low, then high'); assert.match(l.cue(l.holds[1][0] - 1).cue, /腰舒服的話，可以再高一點.*低的，一樣算對/); assert.match(l.guidance.find(([t]) => t === l.holds[0][0])[1], /這裡就很好/);
  for (const t of at) { for (const [name, floor] of [['low', floors[0]], ['between', between], ['high', floors[1]]]) { const r = told('y1-cobra', { t, change: (m) => ({ ...m, floor }) }); assert.equal(r.status, 'matched', `${t} s, ${name}: ${r.message}`); assert.ok(r.held > 2, `${t} s, ${name}`); }
    for (const up of [0, 3]) { const r = told('y1-cobra', { t, change: (m) => ({ ...m, floor: flat }), move: (p) => { const y = Math.abs(p[11][2] - p[23][2]) * Math.tan(up * deg); for (const i of [0, 11, 12]) p[i][1] += y; } }); assert.notEqual(r.status, 'matched', `${t} s, flat + ${up}`); assert.equal(r.held, 0, `${t} s, flat + ${up}`); assert.match(r.message, /上半身抬高一點/); } }
});
test('issue 2150: 向前馬步, the deepest single-knee move, says who should take care, and 「膝蓋痛就少彎一點」 is right and held', () => {
  const l = ALL_LESSONS.lunge; assert.match(l.caution, /^膝蓋痛就少彎一點；.*有傷.*先諮詢專業人員/); // the only one of 訓練重點課程 that had none
  for (const part of [1, .7, .55]) for (const n of [0, 1]) { const r = told('lunge', { t: holdMid('lunge', n), change: (m) => ({ ...m, lunge: { ...m.lunge, stride: m.lunge.stride * part, back: m.lunge.back * part } }) }); assert.equal(r.status, 'matched', `${part} ${n}: ${r.message}`); assert.ok(r.held > 2, `${part} ${n}`); }
  assert.match(told('lunge', { change: (m) => ({ ...m, lunge: { ...m.lunge, stride: 0, back: 0 } }) }).message, /前腳再往前跨/, 'standing is no lunge');
});
// 樹式 (issue 2634): the hands before the chest first, over the head once she stands well, as YogaUOnline teaches it. Which of the two she shows does not matter.
test('issue 2634: 樹式 shows the hands before the chest first and over the head as a choice; either is right and held while she shows the other, hanging arms are told in both', () => {
  const id = 'y1-tree', l = ALL_LESSONS[id], at = [0, 1, 2, 3].map((n) => holdMid(id, n)), arms = at.map((t) => l.motion(t).left.arm / deg);
  assert.equal(l.holds.length, 4); for (const n of [0, 2]) { assert.ok(arms[n] < 30 && arms[n + 1] > 160, `chest, then up: ${arms}`); assert.match(l.cue(l.holds[n + 1][0] - 1).cue, /可以的話雙手往上舉.*胸前也一樣算對/); }
  assert.match(l.guidance.find(([t]) => t > 0 && t < l.holds[0][0])[1], /雙手放胸前/); assert.match(l.caution, /高血壓雙手不要高舉，放胸前/);
  const from = (t) => (m) => { const o = l.motion(t); return { ...m, armAngle: o.armAngle, left: o.left, right: o.right, adjust: o.adjust }; };
  for (const t of at) {
    for (const [name, other] of [['chest', at[0]], ['up', at[1]]]) { const r = told(id, { t, change: from(other) }); assert.equal(r.status, 'matched', `${t} s, ${name}: ${r.message}`); assert.ok(r.held > 2, `${t} s, ${name}`); }
    const r = told(id, { t, change: (m) => ({ ...from(1)(m), left: { arm: .1, forearm: .1 }, right: { arm: .1, forearm: .1 } }) }); assert.notEqual(r.status, 'matched', `${t} s, hanging`); assert.match(r.message, at.indexOf(t) % 2 ? /手(肘|再)?.*(抬高|往上|伸直)/ : /雙手放到胸前/, r.message);
  }
});
