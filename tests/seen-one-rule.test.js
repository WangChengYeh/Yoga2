// #1505 「相機…數跟骨骼偵測分數要一致」 (iPhone, v0.19.88): the 在鏡頭 number and the hint under it (「看不到…」) must say
// the same thing. They used two rules for a seen joint: one counted a joint just outside the picture, one did not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { usableJoint } from '../src/coach/watch/seen.js';
import { usableJoint as skeletonRule } from '../src/coach/watch/skeleton.js';
import { visible, REQUIRED_POINTS } from '../src/coach/watch/pose-rules.js';
import { inFrameDigit, missingJoints } from '../src/coach/watch/pose-score.js';
import { framingHint, partNames } from '../src/coach/watch/framing-hint.js';

test('issue 1505: one rule for a seen joint', () => {
  const samples = [{ x: .5, y: .5, visibility: .9 }, { x: 1.02, y: .5, visibility: .9 }, { x: .5, y: -.01, visibility: .99 }, { x: .5, y: .5, visibility: .6 }, { x: .5, y: .5, visibility: .9, presence: .5 }, null];
  for (const p of samples) { assert.equal(visible(p), usableJoint(p), JSON.stringify(p)); assert.equal(skeletonRule(p), usableJoint(p), JSON.stringify(p)); }
  assert.equal(usableJoint({ x: 1.02, y: .5, visibility: .99 }), false, 'just outside the picture: not seen');
  assert.equal(usableJoint({ x: .98, y: .5, visibility: .99 }), true);
});

test('issue 1505: the 在鏡頭 number and the hint agree, frame by frame', () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 2000; n++) {
    const points = Array.from({ length: 33 }, () => ({ x: rnd() * 1.2 - .1, y: rnd() * 1.2 - .1, visibility: rnd() < .8 ? .7 + rnd() * .3 : rnd() * .6 }));
    const seen = (i) => usableJoint(points[i]), digit = inFrameDigit(seen);
    const hint = framingHint(points, REQUIRED_POINTS, visible);
    const lacking = partNames(REQUIRED_POINTS.filter((i) => !seen(i)));
    assert.deepEqual(hint.parts, lacking, 'the hint names exactly the parts the number lacks');
    assert.equal(digit === 9, hint.parts.length === 0, `在鏡頭 ${digit} and the hint 「${hint.message}」`);
    if (digit < 9) assert.ok(missingJoints(seen).length > 0);
  }
});

// The person's phone (2026-12-21): 在鏡頭 5 — both shoulders seen — while the words said 「看不到…肩膀…」. The words came
// from the steadied observation, frames behind the number. Framing words are this frame's, like the number.
test('issue 1505: framing words are this frame\'s, like the 在鏡頭 number', async () => {
  const { PoseEvaluationEngine } = await import('../src/coach/watch/pose-evaluation.js');
  const { poseSample } = await import('./helpers/pose-samples.js');
  const { courseFrame } = await import('../src/coach/lesson/course.js');
  const { framingNow } = await import('../src/coach/watch/framing-hint.js');
  const engine = new PoseEvaluationEngine(), opts = (at) => ({ now: at, playing: true, aspect: .75 });
  // Half body: only the head and shoulders in the picture, for a second.
  const half = (at) => { const s = poseSample(8, { capturedAt: at }); for (const p of s.landmarks[0]) if (p.y > .35) { p.visibility = .1; } return s; };
  let stable; for (const at of [0, 250, 500, 750, 1000]) stable = engine.update(half(at), courseFrame(8), opts(at));
  // Then the whole body, one frame.
  const whole = poseSample(8, { capturedAt: 1250 }); stable = engine.update(whole, courseFrame(8), opts(1250));
  const seen = (i) => usableJoint(whole.landmarks[0][i]);
  assert.equal(inFrameDigit(seen), 9, 'the whole body is seen: 在鏡頭 9');
  const shown = framingNow(stable, engine.raw);
  assert.doesNotMatch(shown.message || '', /看不到/, `the words say this frame: 「${shown.message}」 (steadied: 「${stable.message}」)`);
  // And the other way: whole body, then one frame with the legs gone → the words say so at once.
  const cut = half(1500); stable = engine.update(cut, courseFrame(8), opts(1500));
  assert.match(framingNow(stable, engine.raw).message, /看不到|看不清楚/);
});

test('issue 1505: framingNow takes this frame\'s framing words over held ones', async () => {
  const { framingNow } = await import('../src/coach/watch/framing-hint.js');
  const held = { code: 'uncertain', message: '看不到左手、肩膀：往後退一步', kind: 'setup', status: 'unknown' };
  assert.equal(framingNow(held, { code: 'matched', message: '很好，保持', kind: 'observed', status: 'matched' }).message, '很好，保持');
  assert.equal(framingNow({ code: 'matched', message: '很好', kind: 'observed' }, { code: 'cropped', message: '看不到雙腳：往後退一步', kind: 'setup' }).message, '看不到雙腳：往後退一步');
  const correction = { code: 'arms', message: '手再舉高', kind: 'hint', status: 'correction' };
  assert.equal(framingNow(correction, { code: 'arms', message: '手再舉高一點', kind: 'hint' }), correction, 'pose corrections stay steadied');
});

test('issue 1981: at the picture\'s edge nothing is judged, and the 在鏡頭 number is not 9 either', async () => {
  const { poseScores } = await import('../src/coach/watch/pose-score.js'), { poseSample } = await import('./helpers/pose-samples.js'), { courseFrame } = await import('../src/coach/lesson/course.js');
  const points = poseSample(8).landmarks[0].map(p => ({ ...p })); assert.equal(poseScores(points, courseFrame(8), .75).inFrame, 9); for (const i of [31, 32]) points[i].y = .985;
  const s = poseScores(points, courseFrame(8), .75); assert.equal(s.inFrame, 8); assert.ok(s.missing.length && s.missing.every(n => /腳/.test(n)), s.missing.join());
});
test('issue 1981: a floor lesson: along the mat, toward the head or the feet, whichever way she lies; back is away from the phone', async () => {
  const { edgeHint } = await import('../src/coach/watch/framing-hint.js'), { SIDE_POINTS } = await import('../src/coach/watch/pose-rules.js'), near = [...SIDE_POINTS.left];
  for (const head of [1, -1]) for (const shift of [.47, -.47]) {
    const points = Array.from({ length: 33 }, (_, i) => ({ x: .5 + shift + head * (i <= 10 ? .3 : i <= 22 ? .2 : i <= 24 ? 0 : -.3), y: .6 + (i % 2 ? .002 : -.002), visibility: .9 }));
    const off = framingHint(points, near, p => p.x >= 0 && p.x <= 1, true); assert.equal(off.step, shift * head > 0 ? 'feet' : 'head', JSON.stringify([head, shift])); assert.match(off.message, off.step === 'feet' ? /看不到.*往腳的方向移一點/ : /看不到.*往頭的方向移一點/); assert.equal(edgeHint(points, near, true).step, off.step);
  }
  const wide = Array.from({ length: 33 }, (_, i) => ({ x: i <= 10 ? 1.1 : i > 24 ? -.1 : .5, y: .6, visibility: .9 })); assert.match(framingHint(wide, near, p => p.x >= 0 && p.x <= 1, true).message, /離手機遠一點/); assert.match(framingHint(wide, near, p => p.x >= 0 && p.x <= 1).message, /往後退一步/);
});
test('issue 1981: standing beside the mat, out past one side: a step to the left or right hand, not toward the head or the feet', async () => {
  const { SIDE_POINTS } = await import('../src/coach/watch/pose-rules.js'), near = [...SIDE_POINTS.left];
  for (const sway of [.01, -.01]) { const points = Array.from({ length: 33 }, (_, i) => ({ x: .95 + (i <= 10 ? sway : 0) + (i % 2 ? .06 : -.06), y: i <= 10 ? .15 : i <= 22 ? .3 : i <= 24 ? .5 : .85, visibility: .9 })); assert.match(framingHint(points, near, p => p.x <= 1, true).message, /手邊走一步/); }
});
