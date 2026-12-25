// Issue 1445: 骨架對齊比對, copied from its page with its owner's permission (pose-compare.js), drawn in the skeleton view.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compareText, finishedText, finishedLine, tally, JOINTS, angle, torso, alignCoach, idealCoach, learnLengths, LIMBS, evaluate, hintOf, smooth, pointsOf, coachPointsOf, faceLike, headward, mirrorCoach, createPoseCompare, infoOf, HISTORY } from '../src/coach/watch/pose-compare.js';
import { drawPoseCompare } from '../src/coach/watch/pose-debug.js';

// Its 山式 (the page's own drawing of the pose).
const P=(nose,lsh,rsh,lel,rel,lwr,rwr,lidx,ridx,lhip,rhip,lknee,rknee,lank,rank,lfoot,rfoot)=>({0:nose,11:lsh,12:rsh,13:lel,14:rel,15:lwr,16:rwr,19:lidx,20:ridx,23:lhip,24:rhip,25:lknee,26:rknee,27:lank,28:rank,31:lfoot,32:rfoot});
const mountain=P([.5,.08],[.42,.18],[.58,.18],[.40,.34],[.60,.34],[.41,.50],[.59,.50],[.41,.56],[.59,.56],[.45,.48],[.55,.48],[.45,.68],[.55,.68],[.45,.88],[.55,.88],[.43,.92],[.57,.92]);

test('its twelve joints, the score 100 − 1.7 × degrees off, and the joint most off', () => {
  assert.equal(JOINTS.length, 12);
  assert.equal(Math.round(angle({ 1: [0, 0], 2: [1, 0], 3: [1, 1] }, 1, 2, 3)), 90);
  const same = evaluate(mountain, mountain); assert.equal(Math.round(same.score), 100);
  const bent = { ...mountain, 15: [.30, .40], 19: [.24, .436] } /* the hand goes with the forearm: the wrist stays straight */, ev = evaluate(bent, mountain);
  assert.ok(ev.score < 100); assert.equal(ev.worst.j.key, 'lel', 'the left elbow bent is the worst');
  const row = ev.rows.find(r => r.j.key === 'lel'); assert.equal(Math.round(row.score), Math.round(Math.max(0, 100 - row.diff * 1.7)));
  assert.equal(hintOf(ev).text, '偏差最大：左肘', 'no numbers on the picture'); assert.equal(hintOf(same).close, true);
});
test('the coach scaled and moved onto the person\'s trunk; smoothing 0.38; landmarks and her bones as points', () => {
  const user = Object.fromEntries(Object.entries(mountain).map(([k, [x, y]]) => [k, [x * .5 + .1, y * .5 + .2]]));
  const a = alignCoach(mountain, user), tu = torso(user), ta = torso(a);
  assert.ok(Math.abs(ta.cx - tu.cx) < 1e-9 && Math.abs(ta.len - tu.len) < 1e-9);
  assert.deepEqual(smooth({ 1: [0, 0] }, { 1: [1, 1] })[1], [.38, .38]);
  assert.deepEqual(Object.keys(pointsOf([{ x: .1, y: .2, visibility: .9 }, { x: .1, y: .2, visibility: .2 }])), ['0']);
  assert.deepEqual(coachPointsOf([[1, 2, 3]])[0], [1, -2], 'her stage has y up, the picture y down');
});
test('seconds held at 85 % and over, the last 360 scores, a new move starts over, a cue at most every 7 s', () => {
  const lm = pts => { const a = []; for (const [k, [x, y]] of Object.entries(pts)) a[k] = { x, y, visibility: 1 }; return a; };
  const her = []; for (const [k, [x, y]] of Object.entries(mountain)) her[k] = [x, -y, 0];
  const c = createPoseCompare();
  for (let t = 0; t <= 1000; t += 50) c.update(lm(mountain), her, 'a', t);
  assert.ok(Math.abs(c.latest.held - 1) < .06, `held ${c.latest.held}`); assert.equal(c.latest.history.length, 21);
  c.update(lm(mountain), her, 'b', 1100); assert.equal(c.latest.held, 0, 'a new move starts over');
  for (let i = 0; i < 400; i++) c.update(lm(mountain), her, 'b', 1200 + i); assert.equal(c.latest.history.length, HISTORY);
  for (const t of [4800, 4900, 5000]) c.update(lm({ ...mountain, 15: [.24, .38] }), her, 'b', t); assert.ok(c.cue(5000)); assert.equal(c.cue(6000), null); assert.ok(c.cue(12001));
  assert.equal(c.diagnostics.joints.lel.length, 3);
  assert.equal(infoOf('晨光山式').name, '山式'); assert.equal(infoOf('戰士二式').sec, 25); assert.equal(infoOf('深蹲'), null);
});
// 「camera 跟之前比就是多一副完美骨架，跟最大誤差紅圈」: on the camera only the two skeletons and the ring with the joint's name.
test('the camera shows the two skeletons and the ring, nothing else; the numbers are words under it', () => {
  const calls = []; const ctx = new Proxy({}, { get: (t, k) => k in t ? t[k] : (...a) => { calls.push([k, ...a]); }, set: (t, k, v) => { t[k] = v; return true; } });
  const user = { ...mountain, 15: [.30, .40], 19: [.24, .436] }, ev = evaluate(user, mountain);
  const cmp = { ...ev, user, coach: alignCoach(mountain, user), held: 2, history: [50, 60, 70], hint: hintOf(ev) };
  const r = drawPoseCompare(ctx, { width: 1000, height: 700 }, cmp, 0, { info: infoOf('山式') });
  assert.equal(r.ring.label, '左肘', 'the ring names the joint, no degrees');
  assert.deepEqual(calls.filter(c => c[0] === 'fillText').map(c => c[1]), ['左肘'], 'no score, seconds, curve or hint on the camera');
  assert.equal(calls.filter(c => c[0] === 'fillRect').length, 0, 'no boxes');
  assert.ok(calls.some(c => c[0] === 'scale' && c[1] === -1), 'words mirrored back');
  assert.match(readFileSync('src/coach/watch/pose-panel.js', 'utf8'), /compare\.update\(people\[0\],coachPoints\(\)\?\.points,move\.id,now,aspect,data\.capturedAt,Boolean\(move\.side\),Boolean\(data\.context\.playing\)&&evaluator\.raw\?\.status!=='unknown' .*?,bodyNow\(data,data\.context\.frame,\{aspect,standing\}\),Math\.min\(READING_GAP_MAX,readingLife\(/);
  assert.equal(compareText('左手肘伸直。', { score: 71.4, held: 2.04 }), '左手肘伸直。（吻合 71%・保持 2.0 秒）');
  const c = createPoseCompare(), lm = []; for (const [k, [x, y]] of Object.entries(user)) lm[k] = { x, y, visibility: 1 };
  const her = []; for (const [k, [x, y]] of Object.entries(mountain)) her[k] = [x, -y, 0];
  for (let t = 0; t <= 1200; t += 100) c.update(lm, her, 'a', t, 1, t - 40);
  assert.equal(c.diagnostics.latencyMs, 40); assert.equal(c.diagnostics.fps, 10); assert.equal(c.diagnostics.joints.lel.length, 3, 'every joint\'s numbers in the bundle');
  assert.ok(calls.some(c => c[0] === 'scale' && c[1] === -1), 'words mirrored back');
  assert.match(readFileSync('src/coach/watch/pose-panel.js', 'utf8'), /compare\.update\(people\[0\],coachPoints\(\)\?\.points,move\.id,now,aspect,data\.capturedAt,Boolean\(move\.side\),Boolean\(data\.context\.playing\)&&evaluator\.raw\?\.status!=='unknown' .*?,bodyNow\(data,data\.context\.frame,\{aspect,standing\}\),/);
  assert.match(readFileSync('src/coach/watch/skeleton.js', 'utf8'), /\[\[19,find\('LeftHandIndex1'\)\],\[20,find\('RightHandIndex1'\)\]\]/);
});

// The person's iPhone, 2026-12-20: only the head and shoulders in the picture showed 0 % and 很接近教練示範, and no coach.
test('only the shoulders seen: no 很接近, and the coach stands on the shoulders; nothing at all, no coach', () => {
  const half = { 0: mountain[0], 11: mountain[11], 12: mountain[12] }, ev = evaluate(half, mountain);
  assert.equal(ev.worst, null); const h = hintOf(ev); assert.equal(h.close, false); assert.equal(h.text, '看不到可以比對的關節');
  const a = alignCoach(mountain, half); assert.ok(a, 'her skeleton is drawn');
  assert.ok(Math.abs((a[11][0] + a[12][0]) / 2 - .5) < 1e-9 && Math.abs(a[11][1] - .18) < 1e-9, 'her shoulders on theirs');
  assert.equal(alignCoach(mountain, { 0: [.5, .1] }), null, 'no shoulders: not drawn in her own metres');
});

test('the person\'s head is a ring, not a disc over their face; hers is filled', () => {
  const calls = []; const ctx = new Proxy({}, { get: (t, k) => k in t ? t[k] : (...a) => { calls.push([k, ...a]); }, set: (t, k, v) => { t[k] = v; return true; } });
  const ev = evaluate(mountain, mountain), cmp = { ...ev, user: mountain, coach: null, held: 0, history: [], hint: hintOf(ev) };
  drawPoseCompare(ctx, { width: 600, height: 800 }, cmp, 0, {});
  const arc = calls.findIndex(c => c[0] === 'arc' && Math.abs(c[1] - .5 * 600) < 1e-6 && Math.abs(c[2] - .08 * 800) < 1e-6);
  assert.ok(arc >= 0); assert.equal(calls[arc + 1][0], 'stroke', 'a ring');
});

test('both skeletons are outlines over the camera: no filled shape (「對，都要用輪廓疊上去」)', () => {
  const calls = []; const ctx = new Proxy({}, { get: (t, k) => k in t ? t[k] : (...a) => { calls.push([k, ...a]); }, set: (t, k, v) => { t[k] = v; return true; } });
  const ev = evaluate(mountain, mountain), cmp = { ...ev, user: mountain, coach: mountain, held: 0, history: [], hint: hintOf(ev) };
  drawPoseCompare(ctx, { width: 300, height: 400 }, cmp, 0, {});
  const fills = calls.filter(c => c[0] === 'fill'); assert.equal(fills.length, 0, 'nothing filled: the person sees themself through it');
  assert.ok(calls.filter(c => c[0] === 'stroke').length > 20);
});

// 「改成理想骨架」: another build doing her pose lies on the green skeleton; arms and legs longer, shoulders wider, elsewhere.
test('the ideal skeleton: the person\'s own bone lengths at her angles; who does it right lies on it', () => {
  const k = { 13: 1.3, 15: 1.2, 19: 1, 14: 1.3, 16: 1.2, 20: 1, 25: .8, 27: .9, 31: 1, 26: .8, 28: .9, 32: 1 }, u = {};
  const at = ([x, y]) => [x * .7 + .2, y * .7 + .1];  // smaller, elsewhere in the picture
  for (const i of [0, 11, 12, 23, 24]) u[i] = at(mountain[i]);
  u[11] = [u[11][0] - .03, u[11][1]]; u[12] = [u[12][0] + .03, u[12][1]];  // wider shoulders
  for (const [a, b] of LIMBS) u[b] = [u[a][0] + (mountain[b][0] - mountain[a][0]) * .7 * k[b], u[a][1] + (mountain[b][1] - mountain[a][1]) * .7 * k[b]];
  u[0] = [(u[11][0] + u[12][0]) / 2 + (mountain[0][0] - (mountain[11][0] + mountain[12][0]) / 2) * .7, (u[11][1] + u[12][1]) / 2 + (mountain[0][1] - (mountain[11][1] + mountain[12][1]) / 2) * .7];
  const ideal = idealCoach(mountain, u);
  for (const i in u) assert.ok(Math.hypot(ideal[i][0] - u[i][0], ideal[i][1] - u[i][1]) < 1e-9, `point ${i} on the person`);
  assert.ok(Math.hypot(alignCoach(mountain, u)[15][0] - u[15][0], alignCoach(mountain, u)[15][1] - u[15][1]) > .02, 'her own build would not lie on them');
  // A forearm turned toward the camera looks short: the length learned standing is kept.
  const lengths = learnLengths({}, u), short = { ...u, 15: [u[13][0] + (u[15][0] - u[13][0]) * .3, u[13][1] + (u[15][1] - u[13][1]) * .3] };
  const kept = idealCoach(mountain, short, lengths);
  assert.ok(Math.abs(Math.hypot(kept[15][0] - kept[13][0], kept[15][1] - kept[13][1]) - Math.hypot(u[15][0] - u[13][0], u[15][1] - u[13][1])) < 1e-9);
});

// 「時間軸的分數也是做完給的」: the curve comes after the move, in words.
// 「保持 N 秒」 said a third of it: the page it was copied from drew 30 times a second, the camera here is read about 3 times.
test('issue 1836: the seconds held are real seconds however often the camera is read; paused, none are added', () => {
  const lm = [], her = []; for (const [k, [x, y]] of Object.entries(mountain)) { lm[k] = { x, y, visibility: 1 }; her[k] = [x, -y, 0]; }
  for (const fps of [30, 3, 1]) { const c = createPoseCompare(); for (let i = 0; i <= 10 * fps; i++) c.update(lm, her, 'a', i * 1000 / fps); assert.ok(Math.abs(c.latest.held - 10) < .01, `${fps} a second: held ${c.latest.held}`); }
  const c = createPoseCompare(); let t = 0; const go = (s, doing) => { for (let i = 0; i < s * 3; i++) c.update(lm, her, 'a', t += 1000 / 3, 1, null, false, doing); };
  go(4, true); const held = c.latest.held, curve = c.latest.history.length; go(20, false); assert.equal(c.latest.held, held); assert.equal(c.latest.history.length, curve);
  assert.ok(c.latest.score > 95, 'compared all the same');
});

test('issue 1836: 再一次 in the middle of a move: its seconds and its curve start over, and no result is given for the part left', () => {
  const lm = [], her = []; for (const [k, [x, y]] of Object.entries(mountain)) { lm[k] = { x, y, visibility: 1 }; her[k] = [x, -y, 0]; }
  const c = createPoseCompare(); let t = 0; const go = s => { for (let i = 0; i < s * 3; i++) c.update(lm, her, 'a', t += 1000 / 3); };
  go(20); c.again(); go(5); assert.ok(c.latest.held <= 5.01, `${c.latest.held}`); assert.equal(c.latest.history.length, 15); assert.equal(c.finished, null); c.finish(t); assert.ok(c.finished.held <= 5.1);
});
test('after a move: its average, best, seconds held and curve, in words', () => {
  assert.deepEqual(tally([0, 50, 100, 100], 3.04), { average: 63, best: 100, held: 3, curve: '▁▁▁▅▅▅███████'.slice(0, 12) });
  const c = createPoseCompare(), lm = []; for (const [k, [x, y]] of Object.entries(mountain)) lm[k] = { x, y, visibility: 1 };
  const her = []; for (const [k, [x, y]] of Object.entries(mountain)) her[k] = [x, -y, 0];
  for (let t = 0; t <= 2000; t += 100) c.update(lm, her, 'a', t);
  assert.equal(c.finished, null, 'nothing before the move is done');
  c.update(lm, her, 'b', 2100); const done = c.finished;
  assert.equal(done.key, 'a'); assert.equal(done.at, 2100, 'when the next one began'); assert.equal(done.best, 100); assert.equal(done.curve, '████████████');
  assert.equal(finishedText(done, '山式'), `山式做完：平均 100%，最高 100%，保持 ${done.held} 秒　████████████`);
});

// Issue 1464: a floor lesson is compared from the side: the coach's forward goes across the picture, and she lies the way
// the person lies (head on the same side), so the ideal skeleton is drawn over the person, not mirrored.
test('a floor lesson compares the coach seen from her side, lying the way the person lies', () => {
  const coach = []; coach[0] = [0, .5, .7]; coach[11] = [.1, .45, .5]; coach[12] = [-.1, .45, .5]; coach[23] = [.1, .45, 0]; coach[24] = [-.1, .45, 0];
  const front = coachPointsOf(coach), side = coachPointsOf(coach, true);
  assert.equal(front[11][0], .1); assert.equal(side[11][0], .5); assert.equal(side[0][1], -.5);
  assert.equal(headward(side), 1);
  const user = { 0: [.2, .4], 11: [.3, .45], 23: [.7, .45] };  // head on the left of the picture
  const turned = faceLike(side, user);
  assert.equal(headward(turned), -1); assert.equal(turned[0][0], -.7);
  assert.equal(faceLike(side, { 0: [.8, .4], 23: [.3, .45] }), side);  // already the same way
  const c = createPoseCompare({ now: () => 0 }), lm = Array.from({ length: 33 }, () => null);
  for (const [i, [x, y]] of Object.entries(user)) lm[i] = { x, y, visibility: .9 };
  const r = c.update(lm, coach, 'k', 0, 1, null, true);
  assert.ok(r.coach[0][0] < r.coach[23]?.[0] || r.coach[0][0] < .5, 'the ideal skeleton has its head on the person\'s side');
});

// 「確保她提供的資訊都進來」: every pose of the original page is in a lesson, with all of its card: 建議保持, 呼吸, 主要訓練,
// 注意事項 and 口令 (its 目標骨架 is the coach herself, by the person's choice: the comparison uses her bones).
test('every field of the original page\'s eight poses is in a lesson', async () => {
  const { POSE_INFO } = await import('../src/coach/watch/pose-compare.js'), { ALL_LESSONS } = await import('../src/coach/lesson/course.js');
  for (const [name, info] of Object.entries(POSE_INFO)) {
    const ls = Object.values(ALL_LESSONS).filter(l => infoOf(l.name)?.name === name);
    assert.ok(ls.length, `${name}: a lesson`);
    for (const l of ls) {
      assert.equal(l.hold, info.sec, `${l.name} 建議保持`); assert.equal(l.muscle, info.muscle, `${l.name} 主要訓練`);
      assert.ok(l.caution.includes(info.caution), `${l.name} 注意事項`); assert.ok(l.poseCue, `${l.name} 口令`); // its own, as its 3D does (#1733)
      assert.ok(l.breath.includes(info.breath), `${l.name} 呼吸`);
    }
  }
});

// 「完美骨架的每段長度應該隨著時間不大變化，但是可能因為角度，量測偏差，要記錄，好debugging」: once a second each limb of the
// ideal skeleton and of the person as seen, over the trunk, goes in the debug bundle with each limb's spread.
test('the ideal skeleton\'s limb lengths are logged once a second for the debug bundle', async () => {
  const { limbLengths, LENGTH_LOG } = await import('../src/coach/watch/pose-compare.js');
  const lm = (k = 1) => Array.from({ length: 33 }, (_, i) => mountain[i] ? { x: mountain[i][0], y: i === 15 ? .34 + (.50 - .34) * k : mountain[i][1], visibility: .9 } : null);
  const coach = []; for (const i in mountain) coach[i] = [mountain[i][0], -mountain[i][1], 0];
  const c = createPoseCompare({ now: () => 0 });
  for (let t = 0; t <= 5000; t += 250) c.update(lm(t > 2500 ? .6 : 1), coach, 'm', t, 1);
  const d = c.diagnostics;
  assert.equal(d.limbs.length, LIMBS.length); assert.equal(d.limbs[1], '13-15');
  assert.deepEqual(d.lengthLog.map(r => r.t), [0, 1, 2, 3, 4, 5]); assert.equal(d.lengthLog[0].key, 'm');
  // The left forearm looked shorter after 2.5 s (turned toward the camera): the person's spread shows it, the ideal keeps its length.
  assert.ok(d.lengthSpread.seen[1] > .1, JSON.stringify(d.lengthSpread)); assert.ok(d.lengthSpread.ideal[1] < .02, JSON.stringify(d.lengthSpread));
  assert.equal(limbLengths(null, mountain), null);
  for (let t = 5000; t < 5000 + (LENGTH_LOG + 10) * 1000; t += 1000) c.update(lm(), coach, 'm', t, 1);
  assert.equal(c.diagnostics.lengthLog.length, LENGTH_LOG);
});

// #1733 (the pose review): 山式暖身 and 晨光山式 showed the card's 「雙手自然垂放」 though Luna holds her arms out or up, and
// 樹式 said 「頭頂合掌」 with her hands apart. A lesson's 口令 says what she does.
test('issue 1733: each lesson\'s 口令 says what her 3D does', async () => {
  const { ALL_LESSONS } = await import('../src/coach/lesson/course.js');
  assert.match(ALL_LESSONS['y1-mountain'].poseCue, /平舉/); assert.match(ALL_LESSONS['y1-morning-sun'].poseCue, /上舉/);
  assert.match(ALL_LESSONS['y1-tree'].poseCue, /往上延伸/); assert.doesNotMatch(ALL_LESSONS['y1-tree'].poseCue, /合掌/);
});

test('issue 1966: both arms as low as each other: the one told stays the one while it is off, whichever is a degree worse now; one much further off takes over', async () => {
  const { lessonCamera, ASPECT } = await import('./helpers/lesson-camera.js'), see = await lessonCamera(), hers = mirrorCoach(coachPointsOf(see('y1-mountain').coach));
  const told = (left, right, holding) => { const { data } = see('y1-mountain', { change: m => { m.left.arm *= left; m.left.forearm *= left; m.right.arm *= right; m.right.forearm *= right; return m; } });
    return evaluate(Object.fromEntries(Object.entries(pointsOf(data.landmarks[0])).map(([k, [x, y]]) => [k, [x * ASPECT, y]])), hers, null, holding).worst.j.key; };
  assert.notEqual(told(.6, .59, null), told(.59, .6, null), 'read alone, now the one, now the other');
  for (const holding of ['lsh', 'rsh']) for (const [l, r] of [[.6, .59], [.59, .6]]) assert.equal(told(l, r, holding), holding);
  assert.equal(told(.9, .5, 'lsh'), told(.9, .5, null)); assert.equal(told(1, .6, 'lsh'), told(1, .6, null), 'put right: not told');
});

test('issue 1966: the ring, the words on the screen and her voice name the same part', async () => {
  const { lessonCamera, ASPECT } = await import('./helpers/lesson-camera.js'), see = await lessonCamera();
  const child = see('y1-child', { t: 30, change: m => ({ ...m, floor: { ...m.floor, thigh: m.floor.thigh - 45 } }) }), square = pts => Object.fromEntries(Object.entries(pointsOf(pts)).map(([k, [x, y]]) => [k, [x * ASPECT, y]]));
  const me = square(child.data.landmarks[0]), seat = evaluate(me, faceLike(coachPointsOf(child.coach, true), me), { target: { padded: true }, metrics: null }, null, true).worst;
  assert.match(seat.say, /臀部/); assert.equal(seat.j.name, '臀部'); assert.ok([23, 24].includes(seat.j.b)); assert.match(seat.j.cue, /臀部/);
  const leaning = see('y1-mountain', { change: m => ({ ...m, lean: .4 }) }), trunk = evaluate(square(leaning.data.landmarks[0]), mirrorCoach(coachPointsOf(leaning.coach))).worst;
  assert.match(trunk.say, /上半身/); assert.equal(trunk.j.name, '上半身'); assert.ok([11, 12].includes(trunk.j.b)); assert.match(trunk.j.cue, /上半身/);
});

test('issue 1970: on a phone that reads every 0.8 s the arms judged keep up with the arms seen: up in time, two readings later nothing is off', async () => {
  const { lessonCamera, ASPECT } = await import('./helpers/lesson-camera.js'), see = await lessonCamera(), low = m => { for (const s of ['left', 'right']) { m[s].arm *= .4; m[s].forearm *= .4; } return m; };
  const worst = gap => { const c = createPoseCompare({ now: () => 0 }), up = see('y1-mountain'), down = see('y1-mountain', { change: low }); let t = 0, r; for (let i = 0; i < 4; i++) r = c.update(down.data.landmarks[0], down.coach, 'm', t += gap, ASPECT); assert.equal(Boolean(r.hint.close), false, 'low arms are told'); for (let i = 0; i < Math.round(1660 / gap); i++) r = c.update(up.data.landmarks[0], up.coach, 'm', t += gap, ASPECT); return r.hint; };
  assert.ok(worst(830).close, JSON.stringify(worst(830))); assert.ok(worst(333).close);
});

test('issue 1981: the floor moves: 嬰兒式 with the arms stretched is right; 貓牛式 with the hips behind the knees is told of the hips, never of one knee; 眼鏡蛇式 flat, of the chest', async () => {
  const { lessonCamera, ASPECT } = await import('./helpers/lesson-camera.js'), see = await lessonCamera(), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const at = (id, t) => { const s = see(id, { t }), me = Object.fromEntries(Object.entries(pointsOf(s.data.landmarks[0])).map(([k, [x, y]]) => [k, [x * ASPECT, y]])); return { me, hers: faceLike(coachPointsOf(s.coach, true), me) }; };
  const child = at('y1-child', 44), p = child.me, ahead = Math.sign(p[11][0] - p[23][0]);
  for (const [s, e, w] of [[11, 13, 15], [12, 14, 16]]) { const reach = dist(p[s], p[e]) + dist(p[e], p[w]), y = p[w][1], x = p[s][0] + ahead * Math.sqrt(Math.max(0, reach ** 2 - (y - p[s][1]) ** 2)); p[w] = [x, y]; p[e] = [(x + p[s][0]) / 2, (y + p[s][1]) / 2]; }
  const right = evaluate(p, child.hers, { target: { padded: true }, metrics: null }, null, true); assert.ok(right.score >= 85, `${right.score}`); assert.ok(!right.worst || hintOf(right).close, right.worst?.say);
  for (const back of [1, -1]) {
    const cat = at('y1-cat-cow', 24), q = cat.me, way = Math.sign(q[11][0] - q[23][0]), thigh = dist(q[23], q[25]), lean = 25 * Math.PI / 180, dx = -back * way * Math.sin(lean) * thigh, dy = (1 - Math.cos(lean)) * thigh; for (const i of [...Array(25).keys()]) if (q[i]) q[i] = [q[i][0] + dx, q[i][1] + dy];
    const said = evaluate(q, cat.hers, null, null, true).worst; assert.equal(said.say, back === 1 ? '臀部往前一點' : '臀部往後一點'); assert.equal(said.j.name, '臀部'); assert.match(said.j.cue, /膝蓋正上方/);
  }
  const cobra = at('y1-cobra', 22), c = cobra.me, hip = c[23], turn = Math.atan2(hip[1] - c[11][1], Math.abs(c[11][0] - hip[0])) * .9, sg = Math.sign(c[11][0] - hip[0]);
  for (const i of [0, 7, 8, 11, 12, 13, 14, 15, 16]) if (c[i]) { const x = c[i][0] - hip[0], y = c[i][1] - hip[1], a = sg * turn; c[i] = [hip[0] + x * Math.cos(a) - y * Math.sin(a), hip[1] + x * Math.sin(a) + y * Math.cos(a)]; }
  const flat = evaluate(c, cobra.hers, { target: { lower: true }, metrics: null }, null, true).worst; assert.doesNotMatch(flat?.say ?? '', /手肘伸直/);
});
test('issue 1981: 嬰兒式 with the seat well off the heels is not right, a towel under it is; 眼鏡蛇式 pushed up off the mat is told of the pelvis', async () => {
  const { seatUp, spokenCue } = await import('../src/coach/watch/spoken-cue.js'), kneel = up => ({ 11: [.6, .8], 12: [.6, .8], 23: [.3, .9 - up * .3], 24: [.3, .9 - up * .3], 27: [.1, .9], 28: [.1, .9] });
  const hers = kneel(.26); assert.equal(seatUp(kneel(.34), hers), false); assert.equal(seatUp(kneel(.45), hers), true);
  const lying = (hip, chest) => ({ 11: [.6, .9 - chest], 12: [.6, .9 - chest], 23: [.3, .9 - hip], 24: [.3, .9 - hip], 25: [.1, .9], 26: [.1, .9], 27: [-.1, .9], 28: [-.1, .9] }), row = { j: { key: 'rknee' }, tgt: 175, cur: 150 };
  assert.equal(spokenCue(row, lying(.14, .3), lying(.02, .22), { side: true, lower: true }), '骨盆放低一點'); assert.notEqual(spokenCue(row, lying(.03, .2), lying(.02, .22), { side: true, lower: true }), '骨盆放低一點');
});
test('issue 1985: 嬰兒式 not all the way down: the chest or the seat is told, never an arm to lift or bend', async () => {
  const { spokenCue } = await import('../src/coach/watch/spoken-cue.js'), body = (hip, chest) => ({ 11: [.65, .9 - chest], 12: [.65, .9 - chest], 23: [.3, .9 - hip], 24: [.3, .9 - hip], 27: [.1, .9], 28: [.1, .9] });
  const hers = body(.1, .08), row = (key, tgt, cur) => ({ j: { key }, tgt, cur }), how = { side: true, seat: true };
  assert.equal(spokenCue(row('rsh', 170, 140), body(.1, .25), hers, how), '上半身再低一點');
  assert.equal(spokenCue(row('rel', 140, 175), body(.3, .3), hers, how), '臀部往後坐一點');
  assert.doesNotMatch(spokenCue(row('rsh', 170, 30), body(.1, .25), hers, how), /上半身|臀部/); // arms along the body, a bigger one
});
test('issue 2050: bent toward the phone the trunk looks short: no limb is learnt too long from it, and the ideal skeleton keeps the person\'s own build after a fold', () => {
  const u = pointsOf(Array.from({ length: 33 }, (_, i) => ({ x: .5, y: .5, visibility: 1 }))) && Object.fromEntries(Object.entries({ 11: [.6, .3], 12: [.4, .3], 13: [.65, .45], 14: [.35, .45], 15: [.66, .58], 16: [.34, .58], 23: [.56, .6], 24: [.44, .6], 25: [.57, .78], 26: [.43, .78], 27: [.57, .95], 28: [.43, .95] }));
  const standing = learnLengths({}, u), folded = { ...u }; for (const i of [11, 12]) folded[i] = [u[i][0], .5]; // the shoulders come down toward the hips, the trunk still upright in the picture
  const after = learnLengths({ ...standing }, folded); assert.ok(standing['11-13'] > .3); assert.deepEqual(after, standing);
});
test('issue 2099: a move\'s result is two lines on a phone held upright, its curve too, and the words on a small phone lying down have three', () => {
  const text = finishedText({ average: 92, best: 98, held: 12.5, curve: '████████████' }, '站姿上舉伸展'), wide = [...text].reduce((n, c) => n + (/[\u2e80-\uffef█]/.test(c) ? 1 : .56), 0); assert.ok(wide <= 40, `${wide.toFixed(1)}: ${text}`);
  const css = readFileSync('src/style.css', 'utf8'); assert.match(css, /orientation:landscape\) and \(max-width:740px\)\{[^\n]*#stage-hint-message\{-webkit-line-clamp:3\}/); assert.match(css, /max-width:380px\) and \(orientation:portrait\)\{[^\n]*data-kind=observed\]\{font-size:\.9375rem/);
});
test('issue 2099: the picture is moved over for the lesson\'s bars only while the lesson has it', () => {
  assert.match(readFileSync('src/app.js', 'utf8'), /else if\(framedLesson\)\{framedLesson=false;stageCamera\?\.shift\(\);\}/);
});
test('issue 2107: 「身體再往前彎」 is the upper body on the screen too, and 「左腳往右一點」 that foot, never a hip', async () => {
  const { lessonCamera, ASPECT } = await import('./helpers/lesson-camera.js'), see = await lessonCamera(), square = pts => Object.fromEntries(Object.entries(pointsOf(pts)).map(([k, [x, y]]) => [k, [x * ASPECT, y]]));
  const { bodyNow } = await import('../src/coach/watch/pose-evaluation.js'), half = see('y1-deep-fold', { t: 20, change: m => ({ ...m, fold: (m.fold || 0) * .2 }) }), hers = see('y1-deep-fold', { t: 20 });
  const fold = evaluate(square(half.data.landmarks[0]), mirrorCoach(coachPointsOf(hers.coach)), bodyNow(half.data, hers.frame, { aspect: ASPECT })).worst;
  assert.equal(fold.say, '身體再往前彎'); assert.equal(fold.j.name, '上半身'); assert.ok([11, 12].includes(fold.j.b)); assert.match(fold.j.cue, /上半身.*往前彎/);
  const stand = see('y1-mountain'), wide = see('y1-mountain', { change: m => ({ ...m, legSpread: 1.2 }) }), feet = evaluate(square(wide.data.landmarks[0]), mirrorCoach(coachPointsOf(stand.coach))).worst;
  assert.match(feet.say, /^[左右]腳往/); assert.equal(feet.j.name, feet.say.slice(0, 2)); assert.equal(feet.j.b, feet.say[0] === '左' ? 27 : 28); assert.equal(feet.j.cue, feet.say);
});
// 貓牛式: she said 「臀部往前一點」 or 「往後一點」, and the screen 「臀部移到膝蓋正上方」 for both; the second time she says nothing for 30 s, and it was all there was.
test('issue 2150: 貓牛式 with the hips behind or ahead of the knees: the big line says which way, as she does', async () => {
  const { lessonCamera, ASPECT } = await import('./helpers/lesson-camera.js'), see = await lessonCamera(), square = pts => Object.fromEntries(Object.entries(pointsOf(pts)).map(([k, [x, y]]) => [k, [x * ASPECT, y]]));
  const told = by => { const { data, coach } = see('y1-cat-cow', { t: 24, move: p => { for (let i = 0; i < 25; i++) if (p[i]) p[i] = [p[i][0], p[i][1], p[i][2] + by]; } }), user = square(data.landmarks[0]); return evaluate(user, faceLike(coachPointsOf(coach, true), user), null, null, true).worst; };
  for (const [by, way] of [[-.17, '前'], [.17, '後']]) { const w = told(by); assert.equal(w.say, `臀部往${way}一點`); assert.ok(w.j.cue.startsWith(w.say), w.j.cue); assert.equal(w.j.name, '臀部'); }
});
// 站姿上舉伸展's result, the first a visitor sees: 38.8 characters where a 390 px phone holds 38.5. It turned pages, and the seconds and the curve stood on the second, which never came.
test('issue 2150: a move\'s result stands whole on the phone\'s two lines, whatever its name and seconds', async () => {
  const { ALL_LESSONS } = await import('../src/coach/lesson/course.js'), curve = '▇'.repeat(12), wide = t => [...t].reduce((n, c) => n + (c < '\u2000' ? .6 : 1), 0); // hint.js wide()
  for (const px of [330, 336, 339, 348]) for (const l of Object.values(ALL_LESSONS)) for (const held of [4, 2.1, 12.3, 44.9]) { const text = finishedLine({ average: 96, best: 100, held, curve }, l.name); assert.ok(wide(text) <= px / 17 * 2 - 1, `${px}: ${text}`);
    const [first, rest] = text.split(/(?=保持)/); assert.ok(wide(first) + 1 <= px / 17 && wide(rest) <= px / 17, `${px}: a line of its own each: ${text}`); }
});

// 手後背接觸 with the other arm on top heard 「左手放低一點」 (or 「右手抬高一點」, the hand behind the back) again and again, and 保持 stayed 0 to the hold's end.
test('issue 2150: one arm up, one down, and the person has the other one up: told to change over, and which one it is to be', async () => {
  const { lessonCamera, ASPECT } = await import('./helpers/lesson-camera.js'), { ALL_LESSONS } = await import('../src/coach/lesson/course.js'), { bodyNow } = await import('../src/coach/watch/pose-evaluation.js');
  const { isOff, evaluate: judge, mirrorCoach: mirror, coachPointsOf: hers, pointsOf: seen } = await import('../src/coach/watch/pose-compare.js'), see = await lessonCamera();
  const other = i => (i === 0 ? 0 : i <= 6 ? (i <= 3 ? i + 3 : i - 3) : i % 2 ? i + 1 : i - 1), turned = p => { const q = p.map(a => a && [...a]); for (let i = 0; i < 33; i++) if (q[other(i)]) { const [x, y, z] = q[other(i)]; p[i] = [-x, y, z]; } };
  const hears = (id, t, move) => { const { data, frame, coach } = see(id, { t, move }), p = Object.fromEntries(Object.entries(seen(data.landmarks[0])).map(([k, [x, y]]) => [k, [x * ASPECT, y]])), w = judge(p, mirror(hers(coach)), bodyNow(data, frame, { aspect: ASPECT })).worst; return isOff(w) ? w.say : null; };
  for (const [id, words] of [['reach-behind', /^換([左右])手在上$/], ['alternate', /^換([左右])手往上舉$/]]) { const told = [];
    for (const [a, b] of ALL_LESSONS[id].holds) { const t = (a + b) / 2; assert.equal(hears(id, t), null, id); const say = hears(id, t, turned); assert.match(say ?? '', words, `${id} ${t}`); told.push(say.match(words)[1]); }
    assert.equal(new Set(told).size, 2, `${id}: one side, then the other`); }
  const [a, b] = ALL_LESSONS['y1-triangle'].holds[0]; assert.doesNotMatch(hears('y1-triangle', (a + b) / 2, turned) ?? '', /手/);
});
