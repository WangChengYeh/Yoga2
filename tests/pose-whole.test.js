// What the angles of the arms and legs do not show (coach/watch/pose-compare.js): how far a person went down, stepped or leaned; a limb that
// points at the phone; hands before the chest where the lesson's own words offer it. The person is the coach's own body doing the lesson, changed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lessonCamera, holdMid, ASPECT } from './helpers/lesson-camera.js';
import { ALL_LESSONS } from '../src/coach/lesson/course.js';
import { awayOf, createPoseCompare, HOLD_AT, isOff } from '../src/coach/watch/pose-compare.js';
import { bodyNow } from '../src/coach/watch/pose-evaluation.js';

const see = await lessonCamera();
/** Two seconds of it at the middle of hold n. → { say: what is put right, null: nothing; held: seconds } */
function seen(id, options = {}, n = 0) {
  let now = 0; const compare = createPoseCompare({ now: () => now }), side = Boolean(ALL_LESSONS[id].side); let ev;
  for (; now <= 2000; now += 250) { const { data, frame, coach } = see(id, { t: holdMid(id, n), ...options, at: now }); ev = compare.update(data.landmarks[0], coach, id, now, ASPECT, now, side, true, bodyNow(data, frame, { aspect: ASPECT })); }
  return { say: isOff(ev.worst) ? ev.worst.say : null, held: ev.held, score: ev.score };
}
const arms = f => m => { for (const s of ['left', 'right']) f(m[s], s); return m; }, stride = k => m => ({ ...m, lunge: { ...m.lunge, stride: m.lunge.stride * k } });
const down = k => m => ({ ...m, knee: m.knee * k, shin: m.shin * k, fold: m.fold * k }), toesOut = p => { for (const [a, toe, s] of [[27, 31, 1], [28, 32, -1]]) p[toe][0] = p[a][0] + s * .09; };

test('issue 1944: not down, no step or not leaning: told what to do, and no seconds are held; as she does it, nothing is', () => {
  for (const [id, change, words] of [['y1-squat', down(.15), ['再往下蹲一點']], ['y1-squat-strength', down(0), ['再往下蹲一點']], ['lunge', stride(0), ['前腳再往前跨', '前腳再往前跨']], ['y1-warrior-1', stride(0), ['前腳再往前跨', '前腳再往前跨']],
    ['side', m => ({ ...m, lean: 0 }), ['上半身往右一點', '上半身往左一點']]]) words.forEach((say, n) => {
    assert.deepEqual([seen(id, { change }, n).say, seen(id, { change }, n).held], [say, 0], `${id} ${n}`);
    const right = seen(id, {}, n); assert.equal(right.say, null, `${id} ${n}`); assert.ok(right.held > 1.5, `${id} ${n} is held`);
  });
  assert.equal(seen('side', { change: m => ({ ...m, lean: m.lean * .8 }) }).say, null, 'a little less than she does is right');
  assert.equal(seen('side', { change: m => ({ ...m, lean: -m.lean }) }).say, '上半身往右一點', 'the other way is not');
});
test('issue 1944: a limb that points at the phone in her pose is not judged by the picture, nor a foot from the front', () => {
  const away = id => { return [...awayOf(see(id).coach, Boolean(ALL_LESSONS[id].side))]; };
  for (const [id, key] of [['y1-squat', 'lel'], ['y1-squat', 'rel'], ['forearm-turn', 'lel'], ['y1-squat', 'lknee']]) assert.ok(away(id).includes(key), `${id} ${key}`);
  for (const id of ['open', 'reach', 'y1-mountain']) assert.deepEqual(away(id).filter(k => /sh|el|hip|knee/.test(k)), [], id);
  assert.equal(seen('y1-squat', { change: arms(a => { a.forearm += .5; }) }).say, null, 'her arms reach to the phone: a little bent there is not seen');
  for (const id of ['y1-mountain', 'y1-triangle', 'y1-morning-sun']) assert.equal(seen(id, { move: toesOut }).say, null, `${id}: toes out`);
});
test('issue 1944: hands before the chest, where the lesson offers that instead of over the head, are right and held; elsewhere they are not', () => {
  const change = arms(a => { a.arm = .5; a.forearm = -2.3; });
  for (const id of ['y1-tree', 'y1-warrior-1', 'y1-morning-sun', 'reach', 'side'] /* issue 2386: every lesson with the arms over the head */) { const r = seen(id, { change }); assert.equal(r.say, null, id); assert.ok(r.score >= HOLD_AT && r.held > 1.5, id); }
  assert.notEqual(seen('y1-mountain', { change }).say, null); assert.notEqual(seen('y1-tree', { change: arms(a => { a.arm = .19; a.forearm = .19; }) }).say, null, 'hanging arms');
});
test('issue 1949: what the lesson\'s own words offer is right and held: the sole on the calf or a hand on the wall in 樹式, a lower chest in 眼鏡蛇式, the hand on the shin in 三角式, a shallower squat', () => {
  const calf = k => p => { const [hip, knee, foot, toe, stands, other] = p[27][1] > p[28][1] ? [23, 25, 27, 31, 28, 26] : [24, 26, 28, 32, 27, 25], top = p[foot][1]; p[foot][1] = p[stands][1] + (p[other][1] - p[stands][1]) * k; p[toe][1] += p[foot][1] - top; p[knee][1] -= (top - p[foot][1]) * .4; assert.ok(p[hip][1] > p[knee][1]); };
  const wall = p => { p[13] = [p[11][0] + .27, p[11][1] - .02, p[11][2]]; p[15] = [p[11][0] + .5, p[11][1] + .03, p[11][2]]; p[19] = [p[15][0] + .02, p[15][1] + .09, p[15][2]]; };
  const lower = k => p => { const hip = [p[23], p[24]].map(q => q[1]).reduce((a, b) => a + b) / 2; for (const i of [0, 11, 12]) p[i][1] = hip + (p[i][1] - hip) * k; for (const i of [13, 14]) { p[i][1] -= .02; p[i][2] -= .08; } };
  for (const [name, id, options] of [['calf', 'y1-tree', { move: calf(.55) }], ['wall', 'y1-tree', { move: wall }], ['lower', 'y1-cobra', { move: lower(.7) }], ['shin', 'y1-triangle', { change: m => ({ ...m, tilt: m.tilt * .82 }) }], ['shallow', 'y1-squat', { change: down(.6) }]]) {
    const r = seen(id, options); assert.equal(r.say, null, name); assert.ok(r.held > 1.5, `${name} is held`);
  }
  for (const [name, id, options] of [['foot down', 'y1-tree', { change: m => ({ ...m, tree: { left: 0, right: 0 } }) }], ['lying flat', 'y1-cobra', { move: lower(0) }], ['no tilt', 'y1-triangle', { change: m => ({ ...m, tilt: 0 }) }],
    ['前臂外轉, arms hanging', 'forearm-turn', { change: arms(a => { a.arm = .19; a.forearm = .19; a.depth = .06; a.forearmDepth = .06; }) }]]) { const r = seen(id, options); assert.notEqual(r.say, null, name); assert.equal(r.held, 0, name); }
});
test('issue 2030: 仙人掌手臂: forearms hanging down or pointing ahead are told to turn up and are not held; up, a little bent or low, they are right', () => {
  const D = Math.PI / 180, set = (arm, fore, depth = .06) => ({ change: arms(a => { a.arm = arm * D; a.forearm = fore * D; a.depth = .06; a.forearmDepth = depth; }) });
  for (const [arm, fore, depth] of [[90, 0], [90, 20], [80, -5], [90, 90, 6]]) { const r = seen('cactus', set(arm, fore, depth)); assert.equal(r.say, '前臂往上轉', `${arm} ${fore}`); assert.equal(r.held, 0, `${arm} ${fore}`); }
  for (const [arm, fore] of [[90, 180], [90, 170], [80, 175], [90, 165]]) { const r = seen('cactus', set(arm, fore)); assert.equal(r.say, null, `${arm} ${fore}`); assert.ok(r.held > 1.5, `${arm} ${fore}`); }
});
test('issue 2030: whoever only stands through a lunge or a twist holds nothing, whatever the score', () => {
  for (const [id, k] of [['lunge', 'lunge'], ['y1-warrior-1', 'lunge'], ['y1-twist', 'twist'], ['y1-twist-deep', 'twist']]) for (const part of [0, .12]) {
    const r = seen(id, { change: m => ({ ...m, knee: 0, shin: 0, ...(k === 'twist' ? { twist: m.twist * part } : { lunge: { ...m.lunge, stride: m.lunge.stride * part, back: 0 } }) }) });
    assert.ok(r.say, `${id} ${part}: told`); assert.equal(r.held, 0, `${id} ${part}: ${r.score}`);
  }
});

// Round 78: the first mistake every teacher names in Warrior II. The feet 90 cm apart (hers: 1.2 m): 「右膝彎一點」 until the knee was past the toes, then 「右髖再彎一點」 to the hold's end.
test('issue 2150: 戰士二式 with the feet too near each other: the feet go wider first, no knee and no hip is told; bent as far with room enough, right', () => {
  // The feet on the floor `gap` apart, the back leg straight, the front knee at `knee` degrees: where the hips are follows from it.
  const stands = (gap, knee, side) => p => {
    const o = side === 'left' ? 0 : 1, s = o ? -1 : 1, b = 1 - o, d = (x, y) => Math.hypot(p[x][0] - p[y][0], p[x][1] - p[y][1]), [A, B] = [d(23 + o, 25 + o), d(25 + o, 27 + o)], low = p[27 + o][1];
    const front = Math.sqrt(A * A + B * B - 2 * A * B * Math.cos(knee * Math.PI / 180)), back = A + B, wide = gap - Math.abs(p[23][0] - p[24][0]), along = (back * back - front * front + wide * wide) / 2 / wide, high = Math.sqrt(back * back - along * along);
    const hip = { [b]: [-s * gap / 2 + s * along, low + high], [o]: [s * gap / 2 - s * (wide - along), low + high] }, shift = [(hip[0][0] + hip[1][0]) / 2 - (p[23][0] + p[24][0]) / 2, low + high - p[23][1]];
    for (let i = 0; i < 23; i++) if (p[i]) { p[i][0] += shift[0]; p[i][1] += shift[1]; }
    for (const i of [o, b]) { const foot = [(i === o ? s : -s) * gap / 2, low], from = p[27 + i].slice(), dx = foot[0] - hip[i][0], dy = foot[1] - hip[i][1], long = Math.hypot(dx, dy), k = (A * A - B * B + long * long) / 2 / long, out = Math.sqrt(Math.max(0, A * A - k * k)); // the knee goes out over the foot
      p[23 + i] = [...hip[i], p[23 + i][2]]; p[25 + i] = [hip[i][0] + dx / long * k - dy / long * out * s, hip[i][1] + dy / long * k + dx / long * out * s, p[25 + i][2]];
      for (const q of [27, 29, 31]) if (p[q + i]) p[q + i] = [p[q + i][0] + foot[0] - from[0], p[q + i][1], p[q + i][2]]; }
  };
  for (const [n, side] of [[0, 'right'], [1, 'left']]) {
    for (const [gap, knee] of [[.5, 165], [.75, 150], [.75, 105], [.9, 135], [.9, 105]]) assert.equal(seen('y1-warrior-2', { move: stands(gap, knee, side) }, n).say, '雙腳再打開一點', `${side} ${gap} ${knee}`);
    for (const gap of [1.05, 1.2, 1.35]) assert.equal(seen('y1-warrior-2', { move: stands(gap, 108, side) }, n).say, null, `${side} ${gap}: right`);
    assert.equal(seen('y1-warrior-2', { move: stands(1.2, 150, side) }, n).say, `${side === 'left' ? '左' : '右'}膝彎一點`, 'wide enough: the knee');
    assert.equal(seen('y1-warrior-2', { change: m => ({ ...m, lunge: { ...m.lunge, front: side === 'left' ? 'right' : 'left' } }) }, n).say, `換${side === 'left' ? '左' : '右'}膝彎`, 'the other leg: that first');
  }
});
