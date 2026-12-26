import test from 'node:test';
import assert from 'node:assert/strict';
import { overlapped } from '../src/coach/lesson/overlap.js';
import { lifeAt, LIFE } from '../src/coach/lesson/life.js';
import { ALL_LESSONS, motionAt } from '../src/coach/lesson/course.js';

// The person, 2026-12-15: 「人體動作還是僵硬，研究一些要怎麼做自然」 → 「做 1 和 2」.
const flat = (o, p = '', out = {}) => { for (const [k, v] of Object.entries(o || {})) { if (typeof v === 'number') out[p + k] = v; else if (v && typeof v === 'object') flat(v, p + k + '.', out); } return out; };

test('2 overlap: the parts start one after another, not on the same frame', () => {
  const move = t => ({ lean: t > 1 ? 1 : 0, left: { arm: t > 1 ? 1 : 0, forearm: t > 1 ? 1 : 0 }, right: { arm: t > 1 ? 1 : 0, forearm: t > 1 ? 1 : 0 } });
  const m = overlapped(move, 10);
  const at = t => flat(m(t));
  assert.equal(at(1.03)['left.arm'], 0); assert.equal(at(1.05)['left.arm'], 1, 'the upper arm leads');
  assert.equal(at(1.15)['left.forearm'], 0); assert.equal(at(1.21)['left.forearm'], 1, 'the forearm follows');
  assert.equal(at(1.21)['right.forearm'], 0, 'the right side a moment after the left'); assert.equal(at(1.27)['right.forearm'], 1);
  assert.equal(at(1.1).lean, 0); assert.equal(at(1.16).lean, 1, 'the trunk follows the arms');
});

test('2 overlap: every lesson still starts and ends standing, and its holds are the same pose', () => {
  for (const [id, L] of Object.entries(ALL_LESSONS)) {
    const a = flat(motionAt(id, 0)), b = flat(motionAt(id, L.duration)), raw = flat(L.motion(L.duration));
    for (const k in a) assert.ok(Math.abs(a[k] - b[k]) < 1e-9 && Math.abs(b[k] - raw[k]) < 1e-9, `${id} ${k}`);
    for (const [s, e] of L.holds) { const mid = (s + e) / 2, now = flat(motionAt(id, mid)), want = flat(L.motion(mid)); const still = JSON.stringify(L.motion(mid - .3)) === JSON.stringify(L.motion(mid + .3)); /* a hold that is a still pose (arm circles keep turning) */ if (e - s > 1 && still) for (const k in want) assert.ok(Math.abs(now[k] - want[k]) < 1e-9, `${id} hold ${k}`); }
  }
});

test('1 life: she always breathes, and every motion stays under 3°', () => {
  const deg = r => Math.abs(r) * 180 / Math.PI; let moving = 0;
  let prev = lifeAt(0);
  for (let t = .1; t < 60; t += .1) { const l = lifeAt(t); for (const k in l) assert.ok(deg(l[k]) <= 3, `${k} ${deg(l[k])}`); if (Object.keys(l).some(k => Math.abs(l[k] - prev[k]) > 1e-6)) moving++; prev = l; }
  assert.equal(moving, 599, 'not one frame of a statue');
  assert.ok(LIFE.breathS > 3 && LIFE.breathS < 6, 'a calm breath');
});

test('1 life: the rig lays it on only when given a clock (the app does; tests and checks hold still)', async () => {
  const { readFileSync } = await import('node:fs');
  assert.match(readFileSync(new URL('../src/app.js', import.meta.url), 'utf8'), /prepareStandingCoach\(model, \{ life: lifeClock \}\)/);
  assert.match(readFileSync(new URL('../src/coach/lesson/rig.js', import.meta.url), 'utf8'), /if \(life\) \{\n\s+const l = lifeAt\(life\(\)\);/);
});

// Issue 640 (「相機距離錯誤」, v0.17.76): a note put on the envelope's line in v0.17.75 turned the envelope into a
// comment: no automatic framing at all, the camera left at a show's close-up.
test('issue 640: the coach envelope is made (its line is not inside a comment)', async () => {
  const { readFileSync } = await import('node:fs');
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  for (const [code, what] of [['envelope = createAvatarEnvelope(model)', 'made'], ['coachEnvelope = envelope', 'used']]) {
    const line = app.split('\n').find(l => l.includes(code)); assert.ok(line, `the envelope is ${what}`); assert.ok(!line.slice(0, line.indexOf(code)).includes('//'), 'and not after a //');
  }
});

test('issue 640: the glide to the mat ends at the lesson\'s front view', async () => {
  const { readFileSync } = await import('node:fs');
  assert.match(readFileSync(new URL('../src/coach/show/player.js', import.meta.url), 'utf8'), /const front = practiceView\?\.\(\)[\s\S]{0,2200}\n\s+settle = \{ start: reducedMotion\(\) \? -Infinity : now\(\), shot, view: front \? \{ pos: front\.pos, target: front\.target, fov: front\.fov \}/);
  assert.match(readFileSync(new URL('../src/app.js', import.meta.url), 'utf8'), /practiceView: \(\) => practiceView\?\.front\(ORBIT\.fov\)/);
});

// Round 93: from 28 to 40 s of 嬰兒式, 眼鏡蛇式 and 下犬式 not one of her joints moved, while she says 「慢慢呼吸」.
test('issue 2150: down on the mat she breathes in a hold too: her head goes up and down with her chest, her hands and feet stay where they bear her', async () => {
  const { loadCharacter } = await import('./helpers/character.js'), { prepareStandingCoach } = await import('../src/coach/lesson/rig.js'), THREE = await import('three');
  let clock = 0; const model = await loadCharacter(), pose = prepareStandingCoach(model, { life: () => clock }), bones = {}; model.traverse(o => { if (o.isBone) bones[o.name.replace(/^mixamorig:?/, '')] ??= o; });
  const where = (id, t, at) => { clock = at; pose(t, id, motionAt(id, t)); model.updateMatrixWorld(true); return n => bones[n].getWorldPosition(new THREE.Vector3()); };
  for (const id of ['y1-child', 'y1-cobra', 'y1-down-dog']) {
    const [s, e] = ALL_LESSONS[id].holds[0], t = (s + e) / 2, out = where(id, t, 3 * LIFE.breathS / 4), a = Object.fromEntries(['Head', 'Hips', 'LeftFoot', 'RightFoot', 'LeftHand', 'RightHand'].map(n => [n, out(n)])), full = where(id, t, LIFE.breathS / 4);
    const moved = n => full(n).distanceTo(a[n]); assert.ok(moved('Head') > .004 && moved('Head') < .03, `${id}: her head ${(moved('Head') * 1000).toFixed(1)} mm`);
    for (const n of ['Hips', 'LeftFoot', 'RightFoot']) assert.ok(moved(n) < .001, `${id}: ${n} ${moved(n)}`); for (const n of ['LeftHand', 'RightHand']) assert.ok(moved(n) < .005, `${id}: ${n} ${moved(n)}`);
  }
});
test('issue 2150: between standing and the mat she takes her time: her head never faster than 2 m/s', async () => {
  const { loadCharacter } = await import('./helpers/character.js'), { prepareStandingCoach } = await import('../src/coach/lesson/rig.js'), THREE = await import('three');
  const model = await loadCharacter(), pose = prepareStandingCoach(model); let head = null; model.traverse(o => { if (o.isBone && /Head$/.test(o.name)) head ??= o; });
  for (const id of ['y1-cat-cow', 'y1-child', 'y1-cobra', 'y1-down-dog']) { let was = null, most = 0; for (let t = 0; t <= 24; t += .05) { pose(t, id, motionAt(id, t)); model.updateMatrixWorld(true); const now = head.getWorldPosition(new THREE.Vector3()); if (was) most = Math.max(most, now.distanceTo(was) / .05); was = now; } assert.ok(most > .5 && most < 2, `${id}: ${most.toFixed(2)} m/s`); }
});
