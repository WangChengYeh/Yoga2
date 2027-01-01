// pose-warnings.test.js goes on here, for the time a file may take: with the phone to one side, and who does it right seen against the ideal skeleton.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lessonCamera, holdMid, ASPECT } from './helpers/lesson-camera.js';
import { told } from './helpers/lesson-told.js';
import { aside, otherWay } from './helpers/lesson-move.js';
import { ALL_LESSONS, motionAt } from '../src/coach/lesson/course.js';
import { PoseEvaluationEngine, bodyNow } from '../src/coach/watch/pose-evaluation.js';
import { createPoseCompare } from '../src/coach/watch/pose-compare.js';
import { Standing } from '../src/coach/watch/pose-body.js';
import { learnStanding } from '../src/coach/watch/pose-score.js';
import { HintManager } from '../src/coach/talk/hint-manager.js';

const see = await lessonCamera(), deg = Math.PI / 180;
const gap = (p, a, b) => Math.abs(p[a][0] - p[b][0]);
const kneeIn = (left, by) => (p) => { const k = left ? 25 : 26; p[k][0] -= Math.sign(p[k][0]) * by * gap(p, 11, 12); };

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
test('issue 2150: 弓箭步 and 戰士一式 with the phone aside: a knee fallen in is told, a knee over a foot near the middle line is not', () => {
  for (const id of ['lunge', 'y1-warrior-1']) for (const n of [0, 1]) for (const angle of [-15, -8, 0, 8, 15]) {
    const t = holdMid(id, n), left = motionAt(id, t).lunge.front === 'left', name = `${id} ${n}, phone ${angle}°`;
    // Her front foot, and the knee over it, 8 cm nearer the middle line.
    const near = (p) => { const s = Math.sign(p[left ? 27 : 28][0]), ids = left ? [27, 29, 31] : [28, 30, 32]; for (const i of ids) p[i][0] -= s * .08; p[left ? 25 : 26][0] -= s * .08; };
    assert.match(told(id, { t, move: (p) => [near, kneeIn(left, .5), aside(angle)].forEach((f) => f(p)) }).message, /往內倒/, name);
    assert.doesNotMatch(told(id, { t, move: (p) => [near, aside(angle)].forEach((f) => f(p)) }).message, /往內倒/, `${name}: right`);
  }
});
test('issue 2150: 弓箭步 and 戰士一式: a front knee 17 % of the shoulders inside its foot (as a right one can read with the phone on the floor and aside) is not told, one 30 % inside is', () => {
  for (const id of ['lunge', 'y1-warrior-1']) for (const n of [0, 1]) { const t = holdMid(id, n), left = motionAt(id, t).lunge.front === 'left', over = (p) => { p[left ? 25 : 26][0] = p[left ? 27 : 28][0]; };
    for (const [by, is] of [[.17, false], [.3, true]]) assert.equal(/往內倒/.test(told(id, { t, move: (p) => [over, kneeIn(left, by)].forEach((f) => f(p)) }).message), is, `${id} ${n} ${by}`); }
});
