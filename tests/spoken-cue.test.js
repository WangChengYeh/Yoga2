// What she says to put a pose right (coach/watch/spoken-cue.js; the person, 2026-12-23: 「改短」): short, and the right way. The person
// is the coach's own body with one limb or the trunk turned; the picture's right is the person's left.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lessonCamera, ASPECT } from './helpers/lesson-camera.js';
import { ALL_LESSONS } from '../src/coach/lesson/course.js';
import { coachPointsOf, evaluate, faceLike, isOff, JOINTS, mirrorCoach, pointsOf } from '../src/coach/watch/pose-compare.js';
import { bodyNow } from '../src/coach/watch/pose-evaluation.js';
import { spokenCue } from '../src/coach/watch/spoken-cue.js';
import { speechMs } from '../src/devices/sound-out/speaker.js';

const see = await lessonCamera(), square = p => Object.fromEntries(Object.entries(p).map(([k, [x, y]]) => [k, [x * ASPECT, y]]));
const ARM = [11, [13, 15, 19]], FOREARM = [13, [15, 19]], LEG = [23, [25, 27, 31]], TRUNK = [null, Array.from({ length: 23 }, (_, i) => i)];
/** She sees `part` turned by `degrees`: from the front toward the person's left (an arm that hangs goes up), from the side toward the head's end. */
function said(id, [at, moved], degrees) {
  const side = Boolean(ALL_LESSONS[id].side), r = degrees * Math.PI / 180, k = side ? 2 : 0;
  const { data, coach } = see(id, { move: p => { const o = at == null ? [0, 1, 2].map(i => (p[23][i] + p[24][i]) / 2) : [...p[at]];
    for (const j of moved) if (p[j]) { const q = [...p[j]], a = q[k] - o[k], y = q[1] - o[1]; q[k] = o[k] + a * Math.cos(r) - y * Math.sin(r); q[1] = o[1] + y * Math.cos(r) + a * Math.sin(r); p[j] = q; } } });
  const person = square(pointsOf(data.landmarks[0])), hers = side ? faceLike(coachPointsOf(coach, true), person) : mirrorCoach(coachPointsOf(coach));
  return evaluate(person, hers, null, null, side).worst.say;
}

test('issue 1445: which way to move, standing, in 三角式 and on the floor', () => {
  for (const [id, part, degrees, words] of [
    ['open', ARM, -25, '左手抬高一點'], ['open', ARM, 25, '左手放低一點'], ['reach', ARM, -25, '左手抬高一點'], ['reach', FOREARM, 25, '左手肘伸直一點'],
    ['y1-mountain', LEG, 25, '左腳往右一點'], ['y1-warrior-2', LEG, -25, '左腳往左一點'],
    ['open', TRUNK, 15, '上半身往左一點'], ['y1-warrior-2', TRUNK, -15, '上半身往右一點'], ['y1-triangle', TRUNK, 15, '上半身抬高一點'], ['y1-triangle', ARM, 25, '左手往左一點'],
    ['y1-cobra', TRUNK, 15, '上半身再低一點'], ['y1-cobra', TRUNK, -15, '上半身抬高一點']]) assert.equal(said(id, part, degrees), words, `${id} ${degrees}`);
});

test('issue 1445: every one is short enough for a short hold, says how, and is never the words on the screen', () => {
  for (const j of JOINTS) for (const [cur, tgt] of [[150, 90], [90, 150]]) for (const folding of [true, false]) { const words = spokenCue({ j, cur, tgt }, {}, {}, { folding });
    assert.ok(speechMs(`${words}。`) < 2300, words); assert.notEqual(words, j.cue); if (!/踩穩|放鬆/.test(words)) assert.notEqual(words, spokenCue({ j, cur: tgt, tgt: cur }, {}, {}, { folding })); }
});

// As in the app: with what the camera measures of the whole body.
const hears = (id, { t, change, move } = {}) => { const { data, frame, coach } = see(id, { t, change, move }), w = evaluate(square(pointsOf(data.landmarks[0])), mirrorCoach(coachPointsOf(coach)), bodyNow(data, frame, { aspect: ASPECT })).worst; return isOff(w) ? w.say : null; };
const softKnees = p => { for (const [k, out] of [[25, .045], [26, -.045]]) p[k] = [p[k][0] + out, p[k][1], p[k][2] + .04]; };

test('issue 1445: what her own words allow is not put right: soft knees in a fold, 山式 and 三角式; a smaller turn; the hand seen on its edge', () => {
  for (const id of ['y1-fold', 'y1-fold-flex', 'y1-evening', 'y1-deep-fold', 'wide-fold', 'y1-mountain', 'y1-triangle']) assert.equal(hears(id, { move: softKnees }), null, id);
  for (const l of Object.values(ALL_LESSONS)) if (/twist/.test(l.id)) for (const [a, b] of l.holds) assert.equal(hears(l.id, { t: (a + b) / 2, change: m => ({ ...m, twist: m.twist * .5 }) }), null, `${l.id}, half her turn`);
});

test('issue 1445: 向前馬步 a little too shallow: the knee, never the front foot toward the middle', () => {
  for (const [a, b] of ALL_LESSONS.lunge.holds) assert.match(hears('lunge', { t: (a + b) / 2, change: m => ({ ...m, lunge: { ...m.lunge, stride: m.lunge.stride * .85 } }) }) ?? '膝彎一點', /膝彎一點|髖再彎一點/);
});

test('issue 1445: 前臂外轉 done as she does it, a second behind: no word about the wrists', () => {
  const l = Object.values(ALL_LESSONS).find(x => x.name === '前臂外轉');
  for (const [a, b] of l.holds) for (let t = a + 1; t < b; t += .5) { const person = see(l.id, { t: t - 1 }).data, now = see(l.id, { t });
    const w = evaluate(square(pointsOf(person.landmarks[0])), mirrorCoach(coachPointsOf(now.coach)), bodyNow({ ...person }, now.frame, { aspect: ASPECT })).worst; assert.ok(!isOff(w) || !/手腕/.test(w.say), `${t}: ${w?.say}`); }
});

test('issue 1445: a twist: not turned, or the other way, is told which way, and is not 很接近; half her turn is right', () => {
  for (const id of ['y1-twist', 'y1-twist-both', 'y1-twist-deep']) for (const [a, b] of ALL_LESSONS[id].holds) { const t = (a + b) / 2, way = ALL_LESSONS[id].motion(t).twist > 0 ? '左' : '右';
    for (const by of [0, -1]) assert.equal(hears(id, { t, change: m => ({ ...m, twist: m.twist * by }) }), `上半身往${way}轉`, `${id} at ${t}, × ${by}`); }
});

test('issue 1445: a knee bent where hers is straight: up to 15 degrees is right for the hip and the foot too; more is the knee, not the foot', () => {
  // The knee goes out to the side, the foot stays: the thigh and the shin as long as before.
  const bend = degrees => p => { for (const [h, k, f, out] of [[23, 25, 27, 1], [24, 26, 28, -1]]) { const up = Math.hypot(p[h][0] - p[k][0], p[h][1] - p[k][1]), r = degrees * Math.PI / 360; p[k] = [p[k][0] + out * Math.sin(r) * up, p[k][1], p[k][2]]; } };
  for (const id of ['y1-triangle', 'y1-mountain', 'star', 'reach']) { assert.equal(hears(id, { move: bend(14) }), null, `${id}, 14`); assert.match(hears(id, { move: bend(40) }) ?? '', /膝伸直一點/, `${id}, 40`); }
});

test('issue 2150: 前臂外轉 with the elbows away from the body: the elbow is told to come in, on the screen too, not the hand to go down', () => {
  const l = ALL_LESSONS['forearm-turn'], [from, to] = l.holds[0], out = by => m => ({ ...m, left: { ...m.left, arm: m.left.arm + by * Math.PI / 180 }, right: { ...m.right, arm: m.right.arm + by * Math.PI / 180 } });
  for (const by of [30, 40, 55]) for (let t = from + 1; t < to; t += 3) {
    const { data, frame, coach } = see(l.id, { t, change: out(by) }), w = evaluate(square(pointsOf(data.landmarks[0])), mirrorCoach(coachPointsOf(coach)), bodyNow(data, frame, { aspect: ASPECT })).worst;
    assert.match(w.say, /^[左右]手肘靠近身體$/, `${by} at ${t}`); assert.equal(w.j.name, w.say.slice(0, 3)); assert.ok(w.j.cue.startsWith(w.say)); assert.ok([13, 14].includes(w.j.b), 'the ring goes round the elbow');
  }
});

// Round 74: whoever only stood through 地板課程 heard 「臀部往前一點」 and 「臀部往後一點」 by turns, 「骨盆放低一點」, and 「臀部往上推一點」.
test('issue 2150: a floor lesson and the person still stands: she says how to get down, whichever way they face; on the mat the pose\'s own words', () => {
  const words = { 'y1-cat-cow': '先雙手雙膝跪地', 'y1-child': '先雙手雙膝跪地', 'y1-cobra': '先趴到墊子上', 'y1-down-dog': '先雙手雙膝跪地' };
  const standing = square(pointsOf(see('y1-mountain', {}).data.landmarks[0])), narrow = Object.fromEntries(Object.entries(standing).map(([k, [x, y]]) => [k, [.5 + (x - .5) * .15, y]]));
  for (const [id, say] of Object.entries(words)) for (const [a, b] of ALL_LESSONS[id].holds) { const t = (a + b) / 2, { data, frame, coach } = see(id, { t }), body = bodyNow(data, frame, { aspect: ASPECT }), judge = p => evaluate(p, faceLike(coachPointsOf(coach, true), p), body, null, true).worst;
    for (const p of [standing, narrow]) { const w = judge(p); assert.ok(isOff(w), id); assert.equal(w.say, say, `${id} ${t}`); assert.ok(w.j.cue.startsWith(say)); }
    const own = judge(square(pointsOf(data.landmarks[0]))); assert.ok(!/^先/.test(own.say ?? ''), `${id}: done as she does it`);
    const kneels = { ...narrow }, hip = [narrow[23], narrow[24]], down = .42 * (narrow[27][1] - hip[0][1]); for (const i of [27, 28, 31, 32]) kneels[i] = [narrow[i][0] - .15, narrow[i][1] - down]; for (const i of [25, 26]) kneels[i] = [narrow[i][0], narrow[27][1] - down]; const up = judge(kneels).say; if (id === 'y1-child') assert.doesNotMatch(up, /^先/, 'from the knees the hips go to the heels'); else assert.equal(up, say, `${id}: kneeling up`); }
});

// Upright on the knees the hips are over them already: 「臀部往後一點」 sent them to the heels, there 「臀部往前一點」 sent them back up, to the lesson's end; and in 眼鏡蛇式 「骨盆貼回墊子」, on the heels 「右膝伸直一點」.
test('issue 2150: on the mat with the trunk still up, on the knees, on the heels or on a chair: she says how to get down, not a hip a little forward or back', () => {
  const at = ([x, y], deg, long) => [x + Math.cos(deg * Math.PI / 180) * long, y - Math.sin(deg * Math.PI / 180) * long];
  const person = (shank, thigh, trunk) => { const ankle = [.4, .9], knee = at(ankle, shank, .4), hip = at(knee, thigh, .41), chest = at(hip, trunk, .48), elbow = at(chest, -85, .28), hand = at(elbow, -60, .25), p = {};
    for (const i of [0, 1]) Object.assign(p, { [11 + i]: chest, [13 + i]: elbow, [15 + i]: hand, [19 + i]: at(hand, -60, .1), [23 + i]: hip, [25 + i]: knee, [27 + i]: ankle, [31 + i]: at(ankle, 180, .15) }); p[0] = at(chest, trunk - 15, .2); return p; };
  const up = { 'on the knees': person(0, 90, 90), 'on the heels': person(0, 165, 86), 'on a chair': person(88, 180, 86) };
  for (const [id, say] of Object.entries({ 'y1-cat-cow': '先雙手雙膝跪地', 'y1-cobra': '先趴到墊子上', 'y1-down-dog': '先雙手雙膝跪地' })) for (const [name, p] of Object.entries(up)) {
    const t = ALL_LESSONS[id].holds[0][0] + 2, { data, frame, coach } = see(id, { t }), w = evaluate(p, faceLike(coachPointsOf(coach, true), p), bodyNow(data, frame, { aspect: ASPECT }), null, true).worst; assert.ok(isOff(w), `${id}, ${name}`); assert.equal(w.say, say, `${id}, ${name}`); }
});

// Up from 嬰兒式 to read the phone, bent over with the hands on the thighs: 「很接近教練示範」 in 眼鏡蛇式, its seconds counting, and in 貓牛式 「臀部往前一點」.
test('issue 2150: bent over on the feet is not on the mat: she says how to get down, and no seconds count; on hands and knees, seated or lying her way none of it is said', () => {
  const at = ([x, y], deg, long) => [x + Math.cos(deg * Math.PI / 180) * long, y - Math.sin(deg * Math.PI / 180) * long];
  const person = (shank, thigh, trunk) => { const ankle = [.4, .9], knee = at(ankle, shank, .4), hip = at(knee, thigh, .41), chest = at(hip, trunk, .48), elbow = at(chest, trunk - 125, .28), hand = at(elbow, trunk - 165, .25), p = {};
    for (const i of [0, 1]) Object.assign(p, { [11 + i]: chest, [13 + i]: elbow, [15 + i]: hand, [19 + i]: at(hand, trunk - 165, .1), [23 + i]: hip, [25 + i]: knee, [27 + i]: ankle, [31 + i]: at(ankle, 0, .15) }); p[0] = at(chest, trunk + 10, .2); return p; };
  for (const [id, say] of Object.entries({ 'y1-cat-cow': '先雙手雙膝跪地', 'y1-child': '先雙手雙膝跪地', 'y1-cobra': '先趴到墊子上' })) for (const [from, to] of ALL_LESSONS[id].holds) for (const t of [from + 1, to - 1]) {
    const { data, frame, coach } = see(id, { t }), body = bodyNow(data, frame, { aspect: ASPECT }), judge = p => evaluate(p, faceLike(coachPointsOf(coach, true), p), body, null, true);
    for (const trunk of [0, 20, 35, 50]) for (const [shank, thigh] of [[80, 100], [70, 115]]) { const r = judge(person(shank, thigh, trunk)); assert.ok(isOff(r.worst), `${id} ${t} ${trunk}`); assert.equal(r.worst.say, say, `${id} ${t} ${trunk}`); assert.ok(r.score < 85, `${id} ${trunk}: ${r.score}`); }
    const own = judge(square(pointsOf(data.landmarks[0]))); assert.ok(!isOff(own.worst), `${id} ${t}: as she does it`);
  }
  const { data, frame, coach } = see('y1-down-dog', {}), own = square(pointsOf(data.landmarks[0])); assert.ok(!isOff(evaluate(own, faceLike(coachPointsOf(coach, true), own), bodyNow(data, frame, { aspect: ASPECT }), null, true).worst), '下犬式 is done on the feet');
});

// Bent to the right with their back to the phone: 「上半身再往右邊側彎一點」, further and further.
test('issue 2150: their back to the phone: told to turn round, and nothing of left and right; facing it, also 35 degrees aside, never', async () => {
  const { observePose } = await import('../src/coach/watch/pose-rules.js'), { hiddenNow } = await import('../src/coach/watch/pose-evaluation.js');
  for (const id of ['side', 'alternate', 'y1-mountain', 'y1-tree', 'y1-triangle', 'y1-warrior-2', 'y1-twist', 'reach-behind']) for (const [from, to] of ALL_LESSONS[id].holds) for (const [yaw, away] of [[0, false], [35, false], [-35, false], [165, true], [180, true], [-165, true]]) {
    if (away && yaw !== 180 && /warrior|triangle/.test(id)) continue; // she looks along her arm
    const t = (from + to) / 2, { data, frame } = see(id, { t }), c = Math.cos(yaw * Math.PI / 180), s = Math.sin(yaw * Math.PI / 180), world = data.worldLandmarks[0], mid = (world[23].x + world[24].x) / 2;
    const seen = data.landmarks[0].map((p, i) => ({ ...p, x: .5 + ((world[i].x - mid) * c - world[i].z * s) * .35, z: (world[i].z * c + (world[i].x - mid) * s) * .35 })), r = observePose([seen], frame, { practising: true, aspect: ASPECT, turned: id === 'y1-twist', hidden: hiddenNow(frame) });
    assert.equal(/背對著手機/.test(r.message), away, `${id} ${t} ${yaw}: ${r.message}`);
  }
});

// Round 77: up from hands and knees without stepping back, the hands .8 m from the feet (hers: 1.1 m): 「右髖伸直一點」, on the screen and in her voice, for the whole hold of 下犬式.
test('issue 2150: 下犬式 with the hands and the feet too near each other: the feet go back, no hip is told', () => {
  const going = (p, d, l) => [p[0] + Math.cos(d * Math.PI / 180) * l, p[1] + Math.sin(d * Math.PI / 180) * l];
  const dog = (leg, arm) => p => { // from the ankle up the leg, down the trunk and the arm, in degrees off the mat
    const an = [0, .08], kn = going(an, leg, .4), hip = going(kn, leg, .41), sh = going(hip, arm, .48), el = going(sh, arm, .28), wr = going(el, arm, .25), fin = going(wr, arm, .1), nose = going(sh, arm, .18);
    for (const [i, at] of [[11, sh], [13, el], [15, wr], [17, fin], [19, fin], [21, fin], [23, hip], [25, kn], [27, an], [29, an], [31, [.15, .08]]]) for (const k of [0, 1]) p[i + k] = [k ? -.1 : .1, at[1], at[0] - .5];
    for (let i = 0; i <= 10; i++) p[i] = [0, nose[1], nose[0] - .5]; };
  const worst = (leg, arm) => { const { data, frame, coach } = see('y1-down-dog', { move: dog(leg, arm) }), own = square(pointsOf(data.landmarks[0])); return evaluate(own, faceLike(coachPointsOf(coach, true), own), bodyNow(data, frame, { aspect: ASPECT }), null, true).worst; };
  for (const [leg, arm] of [[78, -58], [84, -60]]) { const w = worst(leg, arm); assert.ok(isOff(w)); assert.equal(w.say, '雙腳往後退一點'); assert.match(w.j.cue, /^雙腳往後退一點，離手遠一點/); assert.equal(w.j.name, '雙腳'); }
  assert.ok(!isOff(worst(66, -52)), 'the feet back: right'); assert.equal(worst(45, -25).say, '臀部往上推一點');
});
