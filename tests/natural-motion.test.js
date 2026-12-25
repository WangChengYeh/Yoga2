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
