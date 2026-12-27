// The number on the screen and what is told, of a person who does it wrong on purpose (coach/watch/pose-compare.js, pose-body.js): only standing
// there, a step too short, the phone askew, a knee falling in. The person is the coach's own body doing the lesson, changed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lessonCamera, holdMid, ASPECT } from './helpers/lesson-camera.js';
import { motionAt, ALL_LESSONS } from '../src/coach/lesson/course.js';
import { readFileSync } from 'node:fs';
import { createPoseCompare, isOff, withCompare, tallyText } from '../src/coach/watch/pose-compare.js';
import { ScoreDisplay } from '../src/coach/watch/pose-score.js';
import { createBars } from '../src/devices/bars/index.js';
import { bodyNow } from '../src/coach/watch/pose-evaluation.js';

const see = await lessonCamera(), arms = f => m => { for (const s of ['left', 'right']) f(m[s], s); return m; };
// Round of 2026-12-26: a person who only stood there had 9 of 9, and an unsafe knee a green 7.
const digit = r => withCompare({}, r).match, still = () => { const m = structuredClone(motionAt('y1-mountain', 0)); for (const s of ['left', 'right']) { m[s].arm = 7 * Math.PI / 180; m[s].forearm = 7 * Math.PI / 180; } return m; };
const full = (id, options, n = 0) => { let now = 0, ev; const c = createPoseCompare({ now: () => now }); for (; now <= 2000; now += 500) { const { data, frame, coach } = see(id, { t: holdMid(id, n), ...options, at: now }); ev = c.update(data.landmarks[0], coach, id, now, ASPECT, now, false, true, bodyNow(data, frame, { aspect: ASPECT })); } return ev; };
test('issue 2621: arms hanging or hands on the hips are not hands before the chest: told, nothing held, no high number; palms together at the chest are right', () => {
  const hips = p => { for (const [sh, el, w, h, s] of [[11, 13, 15, 23, 1], [12, 14, 16, 24, -1]]) { p[el] = [p[sh][0] + s * .16, (p[sh][1] + p[h][1]) / 2, p[sh][2]]; p[w] = [p[h][0] + s * .03, p[h][1] + .06, p[h][2] + .05]; p[w + 4] = [p[h][0], p[h][1] + .03, p[h][2] + .1]; } };
  const chest = arms(a => { a.arm = .5; a.forearm = -2.3; }), hang = arms(a => { a.arm = a.forearm = 7 * Math.PI / 180; });
  for (const [id, n] of [['reach', 0], ['alternate', 0], ['alternate', 1], ['y1-morning-sun', 0], ['y1-warrior-1', 0], ['y1-tree', 0]]) {
    for (const [name, options] of [['hanging', { change: hang }], ['on the hips', { move: hips }]]) { const r = full(id, options, n); assert.ok(isOff(r.worst), `${id} ${n} ${name}: told`); assert.equal(r.held, 0, `${id} ${n} ${name}`); assert.ok(digit(r) < 7, `${id} ${n} ${name}: ${digit(r)}`); }
    const at = id === 'alternate' ? arms((a, s) => { if (s === ['left', 'right'][n]) { a.arm = .5; a.forearm = -2.3; } }) : chest; const r = full(id, { change: at }, n); assert.ok(!isOff(r.worst) && r.held > 1.5, `${id} ${n}: at the chest: ${r.worst?.say}`);
  }
});
test('issue 2622: 弓箭步 and 戰士一式 with a step of 12 or 25 cm: told to step on, nothing held; seven tenths of her step, or all of it, is right', () => {
  const step = (id, cm, n) => { const at = k => { const { data } = see(id, { t: holdMid(id, n), change: part(k) }), w = data.worldLandmarks[0]; return Math.abs(w[27].z - w[28].z) * 100; }; let low = 0, high = .5; for (let i = 0; i < 5; i++) { const k = (low + high) / 2; if (at(k) < cm) low = k; else high = k; } return high; }, part = k => m => ({ ...m, lunge: { ...m.lunge, stride: m.lunge.stride * k, back: (m.lunge.back || 0) * k } });
  for (const id of ['lunge', 'y1-warrior-1']) for (const n of [0, 1]) {
    for (const cm of [12, 25]) { const r = full(id, { change: part(step(id, cm, n)) }, n); assert.equal(isOff(r.worst) && r.worst.say, '前腳再往前跨', `${id} ${n} ${cm} cm`); assert.equal(r.held, 0, `${id} ${n} ${cm} cm`); assert.ok(digit(r) < 7, `${id} ${n} ${cm} cm: ${digit(r)}`); }
    for (const k of [.7, 1]) { const r = full(id, { change: part(k) }, n); assert.ok(!isOff(r.worst) && r.held > 1.5 && digit(r) >= 8, `${id} ${n} ${k}: ${r.worst?.say}`); }
  }
});
/** What a phone on the floor two metres away sees, standing askew by so many degrees. */
const onFloor = degrees => p => { const a = degrees * Math.PI / 180, far = 2, eye = .1; for (const i in p) if (p[i]) { const k = far / (far - p[i][2]), x = p[i][0] * k, y = (p[i][1] - eye) * k; p[i] = [x * Math.cos(a) - y * Math.sin(a), eye + x * Math.sin(a) + y * Math.cos(a), p[i][2]]; } };
test('issue 2623: the phone 8 degrees askew either way: a right front knee has no warning, one fallen in has', () => {
  const falls = (n, id) => p => { const [k, a] = holdSide(id, n) === 'left' ? [25, 27] : [26, 28], s = k === 25 ? -1 : 1; p[k] = [p[a][0] + s * .16, p[k][1], p[k][2]]; }, holdSide = (id, n) => motionAt(id, holdMid(id, n)).lunge.front;
  for (const id of ['lunge', 'y1-warrior-1']) for (const n of [0, 1]) for (const d of [-8, 0, 8]) {
    const r = full(id, { move: onFloor(d) }, n); assert.ok(!r.worst?.warning, `${id} ${n} ${d}°: ${r.worst?.say}`); assert.ok(r.held > 1.5, `${id} ${n} ${d}° held ${r.held} ${r.worst?.say}`);
    const bad = full(id, { move: p => { falls(n, id)(p); onFloor(d)(p); } }, n); assert.ok(bad.worst?.warning, `${id} ${n} ${d}°: fallen in`); assert.equal(bad.held, 0);
  }
});
test('issue 2624: while a knee can get hurt, or the one thing the pose is about is not done, the big number is not green (under 7); done right it is', () => {
  const none = m => ({ ...m, knee: 0, shin: 0, fold: 0, twist: 0, lunge: m.lunge && { ...m.lunge, stride: 0, back: 0 } });
  for (const id of ['lunge', 'y1-warrior-1', 'y1-twist', 'y1-twist-both', 'y1-twist-deep', 'y1-squat', 'y1-squat-strength', 'y1-power-squat']) for (const change of [none, still]) { const r = full(id, { change }); assert.ok(digit(r) < 7, `${id}: ${digit(r)}`); assert.ok(digit(full(id)) >= 8, id); }
  const caving = p => { for (const [k, a] of [[25, 27], [26, 28]]) p[k] = [p[a][0] * .45, p[k][1], p[k][2]]; }, r = full('y1-squat', { move: caving }); assert.ok(r.worst.warning); assert.ok(digit(r) < 4, `red: ${digit(r)}`);
});
test('issue 2150: red is for a knee that she speaks of: someone who goes down into the squat and comes up right never reads a red number', () => {
  for (const change of [undefined, 'in']) { let now = 0, low = 9, told = false; const c = createPoseCompare({ now: () => now }), l = ALL_LESSONS['y1-squat'], caving = p => { for (const [k, a] of [[25, 27], [26, 28]]) p[k] = [p[a][0] * .45, p[k][1], p[k][2]]; };
    for (let t = 2; t < l.duration - 1; t += .3, now += 300) { const { data, frame, coach } = see('y1-squat', { t, at: now, ...(change ? { move: caving } : {}) }), hold = l.holds.some(([a, b]) => t >= a && t < b); const ev = c.update(data.landmarks[0], coach, 'y1-squat', now, ASPECT, now, false, true, bodyNow(data, frame, { aspect: ASPECT }), 1500, { now: hold, share: 1 }); if (!ev) continue; told ||= hold && Boolean(ev.worst?.warning) && digit(ev) < 4; if (!change) low = Math.min(low, digit(ev)); else if (!hold) assert.ok(digit(ev) >= 4 || told, `before it is told: ${digit(ev)} at ${t}`); }
    if (change) assert.ok(told, 'knees in, in the hold: red'); else assert.ok(low >= 4, `right: ${low}`); }
});
test('issue 2150: half a second behind her on the way up and down is no red number', () => {
  for (const id of ['y1-warrior-1', 'y1-tree']) { let now = 0; const c = createPoseCompare({ now: () => now }), l = ALL_LESSONS[id];
    for (let t = 1; t < l.duration - 1; t += .3, now += 300) { const { data, frame } = see(id, { t: t - .6, at: now }), { coach } = see(id, { t, at: now }), hold = l.holds.some(([a, b]) => t >= a && t < b), ev = c.update(data.landmarks[0], coach, id, now, ASPECT, now, false, true, bodyNow(data, frame, { aspect: ASPECT }), 1500, { now: hold, share: 1 }); if (ev && !hold) assert.ok(digit(ev) >= 4, `${id} ${t.toFixed(1)}: ${digit(ev)}`); } }
});
test('issue 2614: a wrong pose has no score: a knee that can get hurt, no squat at all; the X goes as soon as it is right, an elbow a little off has its number', () => {
  const caving = p => { for (const [k, a] of [[25, 27], [26, 28]]) p[k] = [p[a][0] * .45, p[k][1], p[k][2]]; };
  for (const [id, options] of [['y1-squat', { move: caving }], ['y1-squat', { change: still }], ['y1-twist', { change: still }], ['lunge', { change: still }]]) {
    const r = full(id, options), s = withCompare({ inFrame: 9 }, r); assert.equal(r.wrong, true, id); assert.equal(s.match, 0); assert.equal(s.wrong, true); assert.equal(r.held, 0); assert.doesNotMatch(tallyText(r), /吻合/); assert.match(tallyText(r), /^保持/);
  }
  for (const id of ['y1-squat', 'y1-twist', 'lunge', 'y1-tree', 'reach']) { const r = full(id); assert.equal(r.wrong, false, id); assert.match(tallyText(r), /^吻合 \d+%/); }
  let now = 0, r; const c = createPoseCompare({ now: () => now }), look = options => { const { data, frame, coach } = see('y1-squat', { t: holdMid('y1-squat', 0), ...options, at: now }); r = c.update(data.landmarks[0], coach, 'y1-squat', now, ASPECT, now, false, true, bodyNow(data, frame, { aspect: ASPECT })); now += 400; return r.wrong; };
  const seen = Array.from({ length: 6 }, () => look({ move: caving })); assert.equal(seen[0], false, 'one reading in passing is no X'); assert.equal(seen.at(-1), true);
  assert.equal(look({}), true, 'one reading that misses it: no number for a moment'); assert.equal(look({ move: caving }), true);
  let n = 0; while (look({}) && n < 9) n++; assert.ok(n <= 5, `right again, the X stayed ${n} readings`);
});
test('issue 2150: who comes two seconds after her is no red X as the hold begins; who never turns is; 戰士二式 with the feet a little too near is told, with its number', () => {
  const run = late => { let now = 0, x = 0; const id = 'y1-twist', c = createPoseCompare({ now: () => now }), l = ALL_LESSONS[id], [from, to] = l.holds[0];
    for (let t = 1; t < to; t += .4, now += 400) { const { data, frame } = see(id, { t: Math.max(0, late(t)), at: now }), { coach } = see(id, { t, at: now }), hold = t >= from, ev = c.update(data.landmarks[0], coach, id, now, ASPECT, now, false, true, bodyNow(data, { ...frame, localTime: t }, { aspect: ASPECT }), 1500, { now: hold, share: 1 }); if (ev?.wrong) x++; } return x; };
  assert.equal(run(t => t - 2), 0); assert.ok(run(() => 0) > 0);
  const near = k => p => { for (const [n, by] of [[25, .5], [26, .5], [27, 1], [28, 1], [31, 1], [32, 1]]) if (p[n]) p[n] = [p[n][0] * (1 - (1 - k) * by), p[n][1], p[n][2]]; };
  const some = full('y1-warrior-2', { move: near(.5) }); assert.match(some.worst.say, /雙腳再打開一點/); assert.equal(some.wrong, false); assert.equal(some.held, 0);
  assert.equal(full('y1-warrior-2', { move: near(.3) }).wrong, true);
});
test('issue 2614: the two numbers at the top are a red X each while the pose is wrong, and say so to a screen reader', () => {
  const node = () => ({ textContent: '', dataset: {}, hidden: true, said: '', getAttribute() { return this.said; }, setAttribute(_, v) { this.said = v; } }), els = { 'pose-digits': node(), 'pose-digit-frame': node(), 'pose-digit-match': node() }, bars = createBars({ getElementById: id => els[id] ?? null });
  const display = new ScoreDisplay(), show = s => bars.scores.set(display.update(s)), both = () => ['pose-digit-frame', 'pose-digit-match'].map(id => [els[id].textContent, els[id].dataset.level]);
  show({ inFrame: 9, match: 8 }); assert.deepEqual(both(), [['9', 'good'], ['8', 'good']]);
  show({ inFrame: 9, match: 0, wrong: true }); assert.deepEqual(both(), [['X', 'wrong'], ['X', 'wrong']]); assert.equal(els['pose-digits'].said, '姿勢不對，沒有分數');
  show({ inFrame: 9, match: 8 }); assert.deepEqual(both(), [['9', 'good'], ['8', 'good']]); assert.match(els['pose-digits'].said, /0 到 9/);
  assert.match(readFileSync(new URL('../src/style.css', import.meta.url), 'utf8'), /data-level=wrong\]\{color:#c8102e\}/);
});
test('issue 2150: 手臂旋轉 with the arms hanging has no score, anywhere on her circle is right; a reading that had to be put right gets no X', () => {
  const hang = m => { for (const s of ['left', 'right']) Object.assign(m[s], { arm: .3, forearm: .3, depth: .06, forearmDepth: .06 }); return m; };
  const down = full('arm-circles', { change: hang }); assert.match(down.worst.say, /抬高一點/); assert.equal(down.wrong, true); assert.equal(full('arm-circles').wrong, false);
  let now = 0, ev; const id = 'y1-warrior-2', c = createPoseCompare({ now: () => now }); for (; now <= 2500; now += 500) { const { data, frame, coach } = see(id, { t: holdMid(id, 0), change: still, at: now }); ev = c.update(data.landmarks[0], coach, id, now, ASPECT, now, false, true, bodyNow({ ...data, mended: true }, frame, { aspect: ASPECT })); } assert.equal(ev.wrong, false); assert.equal(ev.held, 0);
});
test('issue 2150: resting on a chair is no 弓箭步: with both feet found side by side the bent knees are no step; a right step, and one half behind the other leg, count', () => {
  const sit = m => ({ ...m, lunge: undefined, knee: 1.45, shin: .05, legSpread: .1 }), told = full('lunge', { change: sit }); assert.match(told.worst.say, /前腳再往前跨/); assert.equal(told.held, 0);
  for (const id of ['lunge', 'y1-warrior-1']) assert.ok(full(id).held > 0, id);
});
