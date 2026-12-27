// What the app's own pose model (pose_landmarker_lite) read from pictures of Luna doing each hold, and versions of it
// (tests/fixtures/pose-readings.json: rendered 480 × 640 from the front, 960 × 640 from the side; 2026-12-23; the poses that changed read again, 2026-12-24). A person made of numbers has no reading
// errors: these have the model's. A copy of her is right; what the lesson's words offer is right; a mistake is told and not held.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lessonCamera } from './helpers/lesson-camera.js';
import { ALL_LESSONS } from '../src/coach/lesson/course.js';
import { bodyMetrics, Standing } from '../src/coach/watch/pose-body.js';
import { awayOf, coachPointsOf, evaluate, faceLike, FAINT, HOLD_AT, mirrorCoach, pointsOf } from '../src/coach/watch/pose-compare.js';
import { bodyNow, evaluatePose, facesSideways } from '../src/coach/watch/pose-evaluation.js';
import { createFacing } from '../src/coach/watch/seen.js';

const see = await lessonCamera(), readings = JSON.parse(readFileSync(new URL('./fixtures/pose-readings.json', import.meta.url), 'utf8'));
function judged({ lesson, t, image, world, aspect: upright = null }) { // aspect: a floor lesson with the phone upright
  const side = Boolean(ALL_LESSONS[lesson].side), aspect = upright ?? (side ? 960 / 640 : 480 / 640), { frame, coach } = see(lesson, { t });
  const points = Array.from({ length: 33 }, (_, i) => (image[i] ? { x: image[i][0], y: image[i][1], z: image[i][2], visibility: image[i][3], presence: .99 } : { x: .5, y: .5, z: 0, visibility: 0 }));
  const data = { landmarks: [points], worldLandmarks: [points.map((p, i) => ({ x: world[i]?.[0] ?? 0, y: world[i]?.[1] ?? 0, z: world[i]?.[2] ?? 0, visibility: p.visibility, presence: .99 }))], brightness: 100, capturedAt: 1000 };
  const person = Object.fromEntries(Object.entries(pointsOf(points)).map(([k, [x, y]]) => [k, [x * aspect, y]])), hers = side ? faceLike(coachPointsOf(coach, true), person) : mirrorCoach(coachPointsOf(coach));
  const faint = side ? Object.fromEntries(Object.entries(pointsOf(points, FAINT)).map(([k, [x, y]]) => [k, [x * aspect, y]])) : null;
  const compared = evaluate(person, hers, bodyNow(data, frame, { aspect }), null, side, awayOf(coach, side), false, null, {}, faint), e = evaluatePose(data, frame, { now: 1001, playing: true, aspect, compared });
  return { said: e.hints[0]?.say ?? null, status: e.status, score: compared.score, message: e.message };
}
// name → what she says; every other one is right.
const MISTAKES = { star: { 'feet 0': /雙腳再打開一點/ }, 'reach-behind': { 'low hangs': /手肘彎一點/ }, 'wide-fold': { 'feet 0': /雙腳再打開一點/ },
  'y1-morning-sun': { 'bent 45': /手肘伸直一點/, 'bent 70': /手肘伸直一點/ },
  lunge: { 'other foot': /換[左右]腳在前/, '1/4': /前腳再往前跨/ }, 'y1-warrior-1': { 'other foot': /換[左右]腳在前/, 'no step': /前腳再往前跨/ },
  'y1-warrior-2': { 'other foot': /換[左右]膝彎/ }, 'y1-tree': { 'other foot': /換[左右]腳抬起來/, 'foot down': /^[左右]腳抬起來/ },
  'y1-cat-cow': { 'bent arms': /手肘伸直一點/ },
  'y1-child': { 'hips 35': /臀部往後坐一點/, 'hips 45': /臀部往後坐一點/, 'hips 60': /臀部往後坐一點/ } };
// Never held: the pose is not there.
const NOT_HELD = new Set(['feet 0', 'other foot', 'no step', 'foot down', 'hips 45', 'hips 60']);
test('issue 1954: her own picture, read by the pose model, is right in every hold and is held; so is what the words offer; a mistake is told', () => {
  const held = readings.filter(r => ALL_LESSONS[r.lesson].holds.some(([from, to]) => r.t >= from && r.t < to)); // the folds' last seconds, standing again, are no hold (issue 2150)
  assert.ok(held.length > 80);
  for (const r of held) {
    const j = judged(r), wrong = MISTAKES[r.lesson]?.[r.name], what = `${r.from} ${r.lesson} ${r.t} ${r.name}: ${j.status} ${j.said ?? j.message} ${Math.round(j.score)}`;
    if (wrong) { assert.match(j.said ?? '', wrong, what); if (NOT_HELD.has(r.name)) assert.ok(j.score < HOLD_AT, what); } else { assert.equal(j.status, 'matched', what); assert.ok(j.score >= HOLD_AT, what); }
  }
});
test('issue 2737: 樹式 with the lifted foot hidden against the thigh has a score, 貓式 with straight arms is not told of an elbow; an elbow really bent there is, and a foot out of the picture is no foot', () => {
  const mine = readings.filter(r => r.from.startsWith('issue 2737')); assert.equal(mine.length, 7);
  for (const r of mine) { const j = judged(r); assert.equal(j.status, 'matched', `${r.from} ${r.lesson}: ${j.said ?? j.message}`); }
  const hidden = mine.filter(r => r.lesson === 'y1-tree' && Math.min(r.image[27][3], r.image[28][3]) < .3); assert.ok(hidden.length >= 2);
  for (const r of hidden) { const foot = r.image[27][3] < r.image[28][3] ? 27 : 28, out = { ...r, image: { ...r.image, [foot]: [r.image[foot][0], 1.02, 0, r.image[foot][3]] } }; assert.notEqual(judged(out).status, 'matched', r.from); }
  for (const r of mine.filter(x => x.lesson === 'y1-cat-cow')) { // both elbows pushed out, 20 degrees more bent than the near one reads: one alone is how a straight arm is misread (issue 2798)
    const arm = [12, 14, 16], place = i => [r.image[i][0] * 1.5, r.image[i][1]], bend = (s, p, w) => { const a = [s[0] - p[0], s[1] - p[1]], b = [w[0] - p[0], w[1] - p[1]]; return Math.acos((a[0] * b[0] + a[1] * b[1]) / Math.hypot(...a) / Math.hypot(...b)) * 180 / Math.PI; };
    const to = bend(...arm.map(place)) - 20, out = {};
    for (const [a, b, c] of [arm, [11, 13, 15]]) { const [s, e, w] = [a, b, c].map(place), mid = [(s[0] + w[0]) / 2, (s[1] + w[1]) / 2]; let k = 1, p = e; while (bend(s, p, w) > to) { k += .02; p = [mid[0] + (e[0] - mid[0]) * k, mid[1] + (e[1] - mid[1]) * k]; } out[b] = [p[0] / 1.5, p[1], r.image[b][2], r.image[b][3]]; }
    const j = judged({ ...r, image: { ...r.image, ...out } }); assert.match(j.said ?? '', /手肘伸直/, `${r.from}: ${to}`);
  }
});
test('issue 2737: 扭轉 from a phone a little to the side: an elbow half hidden by her turned trunk is no reason for no score, no arm is compared there; a knee not seen is', () => {
  const r = readings.find(x => x.from === '2737 twist yaw 12'); assert.ok(r.image[14][3] < .65); assert.equal(judged(r).status, 'matched');
  assert.notEqual(judged({ ...r, image: { ...r.image, 26: [...r.image[26].slice(0, 3), .4] } }).status, 'matched');
});
test('issue 2150: in a twist one shoulder read nearer, with the head and chest to the front, is no turn; the head turned with it is, and so is a phone to one side learned as such', () => {
  const at = (nose, tilt) => { const p = Array.from({ length: 33 }, () => ({ x: .5, y: .5, z: 0, visibility: .99 })); p[0] = { ...p[0], x: .5 + nose, y: .2 }; p[11] = { ...p[11], x: .6, y: .3, z: tilt }; p[12] = { ...p[12], x: .4, y: .3, z: -tilt }; for (const [i, x, y] of [[23, .56, .55], [24, .44, .55], [25, .56, .75], [26, .44, .75], [27, .56, .95], [28, .44, .95]]) p[i] = { ...p[i], x, y }; return p; };
  const twist = (points, standing = null, way = 46) => bodyMetrics(null, { points, standing, target: { twist: way, knee: null, fold: null } }).twist;
  assert.ok(twist(at(0, .1)) < 1); assert.ok(twist(at(.06, .1)) > 30); assert.ok(twist(at(0, -.1), null, -46) > -1); assert.ok(twist(at(-.06, -.1), null, -46) < -30);
  const aside = new Standing(), still = { knee: null, frontKnee: null, fold: null, twist: null }; for (let i = 0; i < 9; i++) aside.see(at(.02, .02), 1, still);
  assert.ok(Math.abs(aside.nose - 16) < 1); assert.ok(twist(at(.02, .1), aside) < 1, 'the phone to one side is no turn'); assert.ok(twist(at(.08, .1), aside) > 25);
});
// Beginners watch the coach on the phone: chest and arms all the way round, the face still to the front (round 106: told 「上半身往右轉」 for the whole hold).
test('issue 2150: in a twist the chest turned with both hands round to that side is a turn though the face stays to the phone; hands one on each side say nothing', () => {
  const at = (nose, tilt, hands) => { const p = Array.from({ length: 33 }, () => ({ x: .5, y: .5, z: 0, visibility: .99 })); p[0] = { ...p[0], x: .5 + nose, y: .2 }; p[11] = { ...p[11], x: .6, y: .3, z: tilt }; p[12] = { ...p[12], x: .4, y: .3, z: -tilt }; [15, 16].forEach((i, k) => { p[i] = { ...p[i], x: .5 + hands[k], y: .3 }; }); return p; };
  const twist = (way, ...a) => bodyMetrics(null, { points: at(...a), target: { twist: way, knee: null, fold: null } }).twist;
  for (const way of [1, -1]) { assert.ok(way * twist(46 * way, 0, .07 * way, [.35 * way, .1 * way]) > 23, 'hands round'); assert.ok(way * twist(46 * way, 0, .07 * way, [.15, -.15]) < 1, 'a hand on each side'); assert.ok(way * twist(46 * way, 0, 0, [.3 * way, .3 * way]) < 1, 'hands alone are no turn'); }
});
test('issue 2798: 貓式 with straight arms is right with the head to either side, though the near shoulder is read at the chin; both elbows bent are told', () => {
  const mine = readings.filter(r => r.from.startsWith('2798')); assert.equal(mine.length, 5);
  for (const r of mine) { const j = judged(r); if (r.name === 'copy') assert.equal(j.status, 'matched', `${r.from}: ${j.said ?? j.message}`); else assert.match(j.said ?? '', /手肘伸直一點/, r.from); }
});
// 阿中's build, read by the pose model: broader shoulders, and longer legs, than Luna's.
test('issue 2150: a broad person is right too: 戰士一式 with the phone 12 degrees aside, level arms from a low phone, 戰士二式 from where standing was near enough', () => {
  const mine = readings.filter(r => r.from.startsWith('2150 broad')); assert.equal(mine.length, 3); for (const r of mine) { const j = judged(r); assert.equal(j.status, 'matched', `${r.from} ${r.lesson}: ${j.said ?? j.message}`); assert.ok(j.score >= HOLD_AT); }
});
// From the mat's side, both arms, hips and knees do the same, and the far ones are half hidden.
test('issue 2150: right on the floor is right: straight arms in 下犬式 read a little bent, the high 眼鏡蛇式 on longer arms, 貓式 with the far hip read elsewhere; arms really bent and hips off are told', () => {
  const mine = readings.filter(r => r.from.startsWith('2150 floor')); assert.equal(mine.length, 4); for (const r of mine) { const j = judged(r); assert.equal(j.status, 'matched', `${r.lesson}: ${j.said ?? j.message}`); assert.ok(j.score >= HOLD_AT); }
  const moved = (r, by) => ({ ...r, image: { ...r.image, ...Object.fromEntries(Object.entries(by).map(([i, [x, y]]) => [i, [r.image[i][0] + x, r.image[i][1] + y, ...r.image[i].slice(2)]])) } });
  const dog = mine.find(r => r.lesson === 'y1-down-dog'); assert.match(judged(moved(dog, { 13: [0, .05], 14: [0, .05] })).said ?? '', /手肘伸直一點/, 'elbows 40 degrees bent');
  for (const cat of mine.filter(r => r.lesson === 'y1-cat-cow')) for (const way of [1, -1]) { const head = Math.sign(cat.image[11][0] - cat.image[23][0]); assert.match(judged(moved(cat, { 23: [way * head * .09, 0], 24: [way * head * .09, 0] })).said ?? '', way > 0 ? /臀部往後/ : /臀部往前/, 'hips off the knees: which way'); }
});
test('issue 2776: 弓箭步 before a phone 1.2 m high: the back foot half hidden still says how far the front one is ahead; a quarter of the step is told', () => {
  const at = from => readings.find(r => r.from === from), right = at('high phone copy');
  assert.ok(right.image[27][3] < .5, 'the back foot is half hidden'); assert.equal(judged(right).status, 'matched');
  assert.match(judged(at('high phone quarter')).said ?? '', /前腳再往前跨/);
});
test('issue 2822: 戰士一式 before a phone 20 cm up is a step, though both feet are as low in the picture; the wrong foot in front, seen from 12 degrees aside, is none', () => {
  const at = from => judged(readings.find(r => r.from === from));
  assert.equal(at('low phone copy').status, 'matched'); assert.match(at('aside phone other foot').said ?? '', /前腳再往前跨/);
});
test('issue 2150: with the phone on the floor a right 戰士一式 is a step and sitting on a chair is none; a forward bend with the feet cut off is asked to step back, not to bend more, and is not held', () => {
  const at = from => judged(readings.find(r => r.from === from)); assert.equal(at('floor phone copy').status, 'matched'); assert.ok(at('floor phone copy').score >= HOLD_AT); assert.ok(at('floor phone sitting').score < HOLD_AT);
  for (const r of JSON.parse(readFileSync(new URL('./fixtures/fold-feet-cut-off.json', import.meta.url), 'utf8'))) { const j = judged(r); assert.equal(j.status, 'unknown', `${r.lesson} ${j.said}`); assert.match(j.message, /看不到.*雙腳：往後退一步/); }
});
test('issue 2150: 戰士一式 with the phone 12 to 15 degrees aside and at table height: the front leg hides the back one and the step still counts; a quarter of it does not', () => {
  const at = from => judged(readings.find(r => r.from === from)); for (const from of ['hidden leg copy', 'hidden leg copy other side']) { const j = at(from); assert.equal(j.status, 'matched', `${from}: ${j.said ?? j.message}`); assert.ok(j.score >= HOLD_AT); }
  assert.match(at('hidden leg quarter').said ?? '', /前腳再往前跨/);
});
test('issue 2867: 戰士一式 with the legs on one another and neither foot ahead by the depth: hips as low as a whole step are one, unless the face is on the other side', () => {
  const at = (from, change = r => r) => judged(change(readings.find(r => r.from === from)));
  for (const from of ['2867 depth unsure', '2867 depth unsure, further aside']) {
    const j = at(from); assert.equal(j.status, 'matched', `${from}: ${j.said ?? j.message}`); assert.ok(j.score >= HOLD_AT);
    const away = at(from, r => ({ ...r, image: { ...r.image, 0: [r.image[11][0] + r.image[12][0] - r.image[0][0], ...r.image[0].slice(1)] } })); assert.match(away.said ?? '', /前腳再往前跨/, from);
  }
});
// Two readings of Luna in 戰士二式, the phone straight ahead at 1 m: on the way in, and with the head turned to the front hand, which the model takes for a back.
test('issue 2150: 戰士二式 with the face to the side: read as somebody seen from behind, it is still the person who faced the phone; a back seen from the start is told', () => {
  const [before, read] = JSON.parse(readFileSync(new URL('./fixtures/warrior-2-seen-from-behind.json', import.meta.url), 'utf8')), aspect = 480 / 640, lesson = 'y1-warrior-2';
  const data = ({ image, world }) => ({ landmarks: [image.map(([x, y, z, visibility]) => ({ x, y, z, visibility, presence: .99 }))], worldLandmarks: [world.map(([x, y, z], i) => ({ x, y, z, visibility: image[i][3], presence: .99 }))] });
  const again = d => ({ from: 'mended', lesson, t: 10, name: 'copy', image: d.landmarks[0].map(p => [p.x, p.y, p.z, p.visibility]), world: d.worldLandmarks[0].map(p => [p.x, p.y, p.z]) });
  const see2 = (...rows) => { const f = createFacing(); let out; rows.forEach(([d, now, sideways]) => { out = f.of(data(d), now, { sideways, aspect }); }); return judged(again(out)); };
  assert.notEqual(see2([read, 0, true]).status, 'matched', 'never seen from the front: told'); const right = see2([before, 0, true], [read, 330, true]); assert.equal(right.status, 'matched', right.said ?? right.message); assert.ok(right.score >= HOLD_AT);
  assert.notEqual(see2([before, 0, true], [read, 5000, true]).status, 'matched', 'gone for some seconds: it may be a back'); assert.notEqual(see2([before, 0, false], [read, 330, false], [read, 660, true]).status, 'matched', 'turned round in another pose');
  assert.equal(facesSideways({ lesson: ALL_LESSONS[lesson], localTime: 10 }), true); for (const id of ['y1-warrior-1', 'lunge', 'star']) assert.equal(facesSideways({ lesson: ALL_LESSONS[id], localTime: 10 }), false, id);
});
