import test from 'node:test';
import assert from 'node:assert/strict';
import { readPack, keepPack, dropPack, savedPacks, PackError } from '../src/courses/pack.js';
import { BUILT_IN_PACKS, COURSES } from '../src/courses/index.js';
import { mergePacks } from '../src/coach/lesson/course.js';

// The person, 2026-12-12: a coach takes the file, changes it (with an AI), uploads it, and the coach
// in the app does what it says.
const template = () => structuredClone(BUILT_IN_PACKS[0]);
const one = (fields = {}) => ({ format: 'yoga2-course-pack/1', id: 'mine', name: '我的課', poses: { up: { arms: 160 } },
  lessons: [{ id: 'reach', name: '上舉', steps: [{ state: 'SETUP', seconds: 3, pose: 'stand', show: '站好', say: '站好' }, { state: 'HOLD', seconds: 6, pose: 'up', show: '雙手上舉，停留', say: '停留' }] }],
  courses: [{ id: 'c1', name: '我的上舉課', lessons: ['reach'] }], ...fields });
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };

test('the template (built-in pack) reads, its file is plain JSON, and unknown keys like 說明 are ignored', () => {
  const text = JSON.stringify(template());
  const pack = readPack(text);
  assert.equal(pack.courses.length, 7); assert.equal(pack.lessons.length, 21);  // 平衡與側伸課程: 樹式, 三角式; 地板課程: 貓牛式, 嬰兒式, 眼鏡蛇式, 下犬式 (issue 1464)
  assert.ok(template()['說明']);
  assert.deepEqual(readPack({ ...one(), notes: 'anything', lessons: [{ ...one().lessons[0], extra: 1 }] }).courses[0].lessons, ['mine-reach']);
});

test('a lesson from a pack: steps become timing, holds, cues, short spoken lines, and the poses it names', () => {
  const [lesson] = readPack(one()).lessons;
  assert.equal(lesson.id, 'mine-reach'); assert.equal(lesson.duration, 9);
  assert.deepEqual(lesson.holds.map((h) => h.slice(0, 2)), [[3, 9]]);
  assert.deepEqual(lesson.guidance, [[0, '站好'], [3, '停留']]);
  assert.equal(lesson.cue(5).cue, '雙手上舉，停留'); assert.equal(lesson.cue(5).label, '停留');
  assert.ok(Math.abs(lesson.motion(8).armAngle - 160 * Math.PI / 180) < 1e-9);
  assert.ok(lesson.motion(0).armAngle < .2);
});

test('an edited copy of the built-in pack (same id) replaces it; removing it brings the built-in back', () => {
  const edited = template();
  edited.courses[0].name = '早安山式'; edited.lessons[0].steps[0].seconds = 9; edited.poses.tall.arms = 40;
  const merged = mergePacks([JSON.stringify(edited)]);
  assert.equal(merged.errors.length, 0);
  assert.equal(merged.courses.length, COURSES.length);
  assert.ok(merged.courses.some((c) => c.name === '早安山式') && !merged.courses.some((c) => c.name === '山式課程'));
  assert.equal(merged.lessons['y1-mountain'].duration, COURSES && readPack(template()).lessons[0].duration + 9 - template().lessons[0].steps[0].seconds);
  const entry = merged.packs.find((p) => p.id === 'y1');
  assert.equal(entry.builtIn, true); assert.equal(entry.uploaded, true);
  const storage = memory(); keepPack(JSON.stringify(edited), 'y1', storage); assert.equal(savedPacks(storage).length, 1);
  keepPack(JSON.stringify(edited), 'y1', storage); assert.equal(savedPacks(storage).length, 1, 'a new upload with the same id replaces the saved one');
  dropPack('y1', storage); assert.equal(savedPacks(storage).length, 0);
  assert.ok(mergePacks(savedPacks(storage)).courses.some((c) => c.name === '山式課程'));
});

test('a pack with a new id adds its courses after the others', () => {
  const merged = mergePacks([JSON.stringify(one())]);
  assert.equal(merged.courses.length, COURSES.length + 1);
  assert.deepEqual(merged.courses.at(-1), { id: 'mine-c1', name: '我的上舉課', pack: 'mine', lessons: ['mine-reach'] });
  assert.ok(merged.lessons['mine-reach'] && merged.lessons['y1-mountain'] && merged.lessons.reach);
});

test('mistakes are told in plain words, and a bad saved pack is skipped, not fatal', () => {
  const bad = (pack, pattern) => assert.throws(() => readPack(typeof pack === 'string' ? pack : JSON.stringify(pack)), (e) => e instanceof PackError && pattern.test(e.message));
  bad('{ not json', /JSON/);
  bad({ ...one(), format: 'x' }, /format/);
  bad(one({ lessons: [{ ...one().lessons[0], steps: [{ state: 'HOLD', seconds: 3, pose: 'flying', show: '飛' }] }] }), /沒有叫「flying」的姿勢/);
  bad(one({ lessons: [{ ...one().lessons[0], steps: [{ state: 'HOLD', seconds: 3, show: '這一句太長了，教練唸出來的話要在二十個字以內才行喔' }] }] }), /say：最多 20 個字/);
  bad(one({ lessons: [{ ...one().lessons[0], steps: [{ state: 'REST', seconds: 3, show: '休息' }] }] }), /state/);
  bad(one({ courses: [{ id: 'c1', name: '我的課', lessons: ['nope'] }] }), /沒有叫「nope」的動作/);
  bad(one({ id: 'Bad Id' }), /小寫英文/);
  const clash = mergePacks([JSON.stringify(one({ courses: [{ id: 'c1', name: '基本課程一', lessons: ['reach'] }] })), '{ broken', JSON.stringify(one({ id: 'ok' }))]);
  assert.equal(clash.errors.length, 2); assert.match(clash.errors[0].message, /名字已經有課程用了/);
  assert.ok(clash.courses.some((c) => c.id === 'ok-c1'), 'the good pack after two bad ones still loads');
});

test('numbers out of range are brought back into range, and nothing in a pack runs as code', () => {
  const [lesson] = readPack(one({ poses: { up: { arms: 999, fold: -40, twist: 500 } } })).lessons;
  const m = lesson.motion(8);
  assert.ok(Math.abs(m.armAngle - Math.PI) < 1e-9); assert.equal(m.fold, 0); assert.ok(Math.abs(m.twist - 70 * Math.PI / 180) < 1e-9);
  const sneaky = readPack(one({ name: '<img src=x onerror=alert(1)>', lessons: [{ ...one().lessons[0], name: '<b>x</b>' }] }));
  assert.equal(sneaky.name, '<img src=x onerror=alert(1)>', 'kept as text; the page shows it with textContent');
  assert.throws(() => readPack(one({ poses: { up: { arms: '90; alert(1)' } } })), /數字/);
});

test('course-packs/yoga1-standing.json (the file on GitHub) is the built-in pack, word for word', async () => {
  const { readFileSync } = await import('node:fs');
  assert.deepEqual(JSON.parse(readFileSync(new URL('../course-packs/yoga1-standing.json', import.meta.url), 'utf8')), template());
});

// The person, 2026-12-12: 「就我们 default 的 JSON 档就出问题了啊」: in 晨光山式 the coach stood still, and
// a fold seen from the front looked like standing. Every held pose of the built-in pack has to show.
test('every held pose of the built-in pack can be seen: arms, twist or side bend from the front, or the coach turns', async () => {
  const { coachTurn, SIDE_TURN } = await import('../src/coach/lesson/course.js');
  const pack = readPack(template()), standing = pack.lessons[0].motion(0), deg = Math.PI / 180;
  const written = Object.fromEntries(template().lessons.map((l) => [`y1-${l.id}`, l.steps]));
  for (const lesson of pack.lessons) for (const [start, end, name] of lesson.holds) {
    if (written[lesson.id][Number(name.split('-').at(-1)) - 1].pose === 'stand') continue; // a hold on standing, at the end
    const m = lesson.motion((start + end) / 2);
    const arms = Math.max(Math.abs(m.left.arm - standing.left.arm), Math.abs(m.right.arm - standing.right.arm));
    const front = arms > 30 * deg || Math.abs(m.twist || 0) > 20 * deg || Math.abs(m.lean || 0) > 10 * deg || (m.lunge?.wide && m.lunge.stride > 10 * deg) || Math.max(m.sideSquat?.left || 0, m.sideSquat?.right || 0) > 10 * deg || Math.max(m.tree?.left || 0, m.tree?.right || 0) > .5;
    assert.ok(front || coachTurn(m) > SIDE_TURN / 2, `${lesson.id} (${name}) looks like standing from the front`);
  }
  assert.equal(coachTurn(standing), 0);
  assert.equal(coachTurn({ fold: 50 * deg }), SIDE_TURN);
  assert.equal(coachTurn({ lunge: { front: 'left', stride: 30 * deg, wide: 1 } }), 0);
});

// Issue 688: one course id once in a pack.
test('issue 688: two courses with one id are refused; one name twice too; a pack of several courses is fine', () => {
  const twoIds = one({ courses: [{ id: 'c1', name: '甲課', lessons: ['reach'] }, { id: 'c1', name: '乙課', lessons: ['reach'] }] });
  assert.throws(() => readPack(twoIds), e => e instanceof PackError && /c1/.test(e.message) && /這個包裡已經有/.test(e.message));
  assert.throws(() => readPack(one({ courses: [{ id: 'c1', name: '甲課', lessons: ['reach'] }, { id: 'c2', name: '甲課', lessons: ['reach'] }] })), PackError);
  assert.deepEqual(readPack(one({ courses: [{ id: 'c1', name: '甲課', lessons: ['reach'] }, { id: 'c2', name: '乙課', lessons: ['reach'] }] })).courses.map(c => c.id), ['mine-c1', 'mine-c2']);
  const storage = memory(); assert.throws(() => keepPack(JSON.stringify(twoIds), 'y1', storage), PackError); assert.equal(savedPacks(storage).length, 0, 'a bad pack is not kept');
});

// Issue 1464: 樹式 lifts one foot (tree: left|right), 三角式 hinges to the side at the hips (tilt, degrees).
test('a pack pose can lift a foot to the thigh (tree) and hinge to the side (tilt)', () => {
  const pack = readPack(template()), tree = pack.lessons.find((x) => x.name === '樹式'), tri = pack.lessons.find((x) => x.name === '三角式');
  const mid = (l, n) => (l.holds[n][0] + l.holds[n][1]) / 2;
  assert.deepEqual([tree.motion(mid(tree, 0)).tree, tree.motion(mid(tree, 2)).tree], [{ left: 1, right: 0 }, { left: 0, right: 1 }], 'left foot up, then right');
  assert.equal(Math.round(tri.motion(mid(tri, 0)).tilt * 180 / Math.PI), 70); assert.equal(Math.round(tri.motion(mid(tri, 1)).tilt * 180 / Math.PI), -70);
  const t = template(); t.poses['tree-left'].tree = 'up'; assert.throws(() => readPack(t), (e) => e instanceof PackError && e.message.includes('tree'));
  const k = template(); k.poses['triangle-right'].tilt = 200; const big = readPack(k).lessons.find((x) => x.name === '三角式');
  assert.equal(Math.round(big.motion(mid(big, 0)).tilt * 180 / Math.PI), 80, 'tilt kept within 80°');
});

// 「改成建議秒數，課程會變長」: in the original page's eight poses, she holds for its 建議保持, each side once
// (貓牛式: cow and cat in turn, 40 s in all).
// 2026-12-21 「注意事項有合併進來嗎？」: every pack lesson now says its hold (the eight from the page, the rest as long as they hold).
test('every pose holds for its 建議保持, each side once', async () => {
  const { ALL_LESSONS } = await import('../src/courses/index.js');
  const ls = Object.values(ALL_LESSONS).filter((l) => l.hold);
  assert.ok(ls.length >= 20);
  for (const l of ls) {
    const sides = {};
    for (const [start, end, key] of l.holds) { const t = (start + end) / 2, m = l.motion(t), side = m.tree?.left || m.sideSquat?.left || m.tilt > 0 || m.twist > 0 || (m.lunge?.stride > .1 && m.lunge.front === 'left') ? 'left' : m.tree?.right || m.sideSquat?.right || m.tilt < 0 || m.twist < 0 || (m.lunge?.stride > .1 && m.lunge.front === 'right') ? 'right' : 'one'; sides[side] = (sides[side] || 0) + (end - start); }
    for (const [side, seconds] of Object.entries(sides)) assert.equal(Math.round(seconds), l.hold, `${l.name} ${side}`);
  }
});

// 「語音一句多長應該事先就知道，就應該講完」「動作跟說話要一致」: every lesson line can be said in full before the next
// one, by the speaker's own estimate, so the coach's move and her words go together.
test('every lesson line is said in full before the next', async () => {
  const { ALL_LESSONS } = await import('../src/courses/index.js'), { speechMs } = await import('../src/devices/sound-out/speaker.js');
  for (const l of Object.values(ALL_LESSONS)) l.guidance.forEach(([at, text], i) => {
    const next = i + 1 < l.guidance.length ? l.guidance[i + 1][0] : l.duration;
    if (text) assert.ok(speechMs(text) / 1000 <= next - at + 1e-9, `${l.name} ${at}s 「${text}」 takes ${speechMs(text) / 1000}s, has ${next - at}s`);
  });
});

test('issue 1839: a pack cannot take the place of a move that is not its own; its own it may replace', () => {
  const clash = one({ id: 'reach', lessons: [{ ...one().lessons[0], id: 'behind', name: '我的動作' }], courses: [{ id: 'c1', name: '我的上舉課', lessons: ['behind'] }] });
  const bad = mergePacks([JSON.stringify(clash)]);
  assert.match(bad.errors[0].message, /reach-behind/); assert.notEqual(bad.lessons['reach-behind'].name, '我的動作');
  const again = mergePacks([JSON.stringify(one()), JSON.stringify(one({ name: '新版' })), JSON.stringify(template())]);
  assert.deepEqual(again.errors, []); assert.equal(again.packs.find(p => p.id === 'mine').name, '新版');
});

// Round 74: the last three seconds of 站姿前彎, standing again, were a HOLD: whoever never bent forward read 「很接近教練示範」 and 「最高 100%，保持 2.8 秒」.
test('issue 2150: standing up again after the pose is no hold: a lesson whose holds are a pose has none in plain standing, and none longer than it says', async () => {
  const { ALL_LESSONS, motionAt } = await import('../src/coach/lesson/course.js');
  const still = (id, t) => { const m = motionAt(id, t), f = v => Math.abs(v || 0) < .02; return f(m.fold) && f(m.knee) && f(m.twist) && f(m.tilt) && f(m.lean) && f(m.legSpread) && f(m.lunge?.stride) && f(m.tree?.left) && f(m.tree?.right) && f(m.floor?.on) && Math.max(m.left.arm, m.right.arm, m.left.forearm, m.right.forearm) < .3; };
  for (const [id, l] of Object.entries(ALL_LESSONS)) for (const [from, to] of l.holds) assert.ok(!still(id, (from + to) / 2), `${id} ${from}-${to}: she only stands`);
  for (const id of ['y1-fold', 'y1-fold-flex', 'y1-evening']) assert.equal(ALL_LESSONS[id].holds.reduce((sum, [a, b]) => sum + b - a, 0), ALL_LESSONS[id].hold, id);
});
