// The camera picture is a mirror (the person, 2026-12-21: 「頭向右，但是相機出來是向左」): moving to their right, the person
// moves to the right of the screen. The picture and everything drawn on it are turned round together, once, by CSS; words
// on it are drawn turned back so they read the right way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('the camera picture and its skeleton are mirrored together', () => {
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  const rule = css.match(/\.camera-source\.camera-debug-visible video,\.camera-source\.camera-debug-visible canvas\{[^}]*\}/)?.[0] || '';
  assert.match(rule, /scaleX\(-1\)/, 'the video and the canvas, one rule');
  // Every rule that sets a transform on the camera's video or canvas keeps the turn (0.19.108: the canvas's own rule,
  // transform:translateZ(0), took the turn away from the skeleton while the picture was turned; this check read the wrong rule).
  const rules = [...css.matchAll(/([^{}]*)\{([^}]*)\}/g)].filter(([, sel, body]) => /camera-source[^,{]*\b(video|canvas)/.test(sel) && /transform\s*:/.test(body));
  assert.ok(rules.length >= 2, 'the shared rule and the canvas\'s own');
  for (const [, sel, body] of rules) assert.match(body, /transform:[^;}]*scaleX\(-1\)/, sel.trim().slice(-80));
});

// Issue 1603: run the drawing, not read its source. A recording canvas keeps the transform; CSS then turns the canvas
// round (screen x = width - canvas x, scripts/check-mirror.mjs checks that part in Chrome).
test('issue 1603: the ring\'s name reads the right way round on the mirrored camera, and sits on its ring', async () => {
  const { drawPoseCompare } = await import('../src/coach/watch/pose-debug.js');
  const { evaluate, alignCoach } = await import('../src/coach/watch/pose-compare.js');
  const P = (...p) => Object.fromEntries([0, 11, 12, 13, 14, 15, 16, 19, 20, 23, 24, 25, 26, 27, 28, 31, 32].map((k, i) => [k, p[i]]));
  const mountain = P([.5, .08], [.42, .18], [.58, .18], [.40, .34], [.60, .34], [.41, .50], [.59, .50], [.41, .56], [.59, .56], [.45, .48], [.55, .48], [.45, .68], [.55, .68], [.45, .88], [.55, .88], [.43, .92], [.57, .92]);
  const user = { ...mountain, 15: [.30, .40], 19: [.24, .436] }, cmp = { ...evaluate(user, mountain), user, coach: alignCoach(mountain, user) };
  let m = [1, 0, 0, 1, 0, 0]; const stack = [], texts = [], rings = [];        // [a b c d e f]: x' = a x + c y + e
  const ctx = new Proxy({
    save: () => stack.push(m), restore: () => { m = stack.pop(); },
    translate: (x, y) => { m = [m[0], m[1], m[2], m[3], m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; },
    scale: (x, y) => { m = [m[0] * x, m[1] * x, m[2] * y, m[3] * y, m[4], m[5]]; },
    arc: (x, y) => rings.push(m[0] * x + m[2] * y + m[4]),
    fillText: (t, x, y) => texts.push({ t, x: m[0] * x + m[2] * y + m[4], xScale: m[0] }),
  }, { get: (o, k) => k in o ? o[k] : () => {}, set: (o, k, v) => { o[k] = v; return true; } });
  const w = 1000, r = drawPoseCompare(ctx, { width: w, height: 700 }, cmp, 0);
  assert.equal(texts.length, 1); const [label] = texts;
  assert.equal(label.t, r.ring.label);
  assert.equal(label.xScale, -1, 'drawn turned back: with the CSS turn its letters read left to right');
  assert.ok(Math.abs((w - label.x) - (w - r.ring.x)) < 1, `on screen over its ring: ${w - label.x} vs ${w - r.ring.x}`);
  assert.equal(stack.length, 0, 'every save restored');
});

// 鏡子跟練 (the person, 2026-12-21: 「教練向右=教練的左手，我的向右，我的影像的mirror」).
test('Luna does the person\'s mirror image: the person\'s right is her left, on the right of the screen', async () => {
  const { motionAt, coachMotionAt, mirrorMotion } = await import('../src/coach/lesson/course.js');
  const mine = motionAt('side', 10), hers = coachMotionAt('side', 10);           // 右側伸展
  assert.ok(Math.abs(mine.lean) > .1 && hers.lean === -mine.lean, 'she leans the other way of her own');
  const up = motionAt('alternate', 19.5), she = coachMotionAt('alternate', 19.5);
  assert.deepEqual(she.left, up.right); assert.deepEqual(she.right, up.left);
  assert.deepEqual(mirrorMotion(mirrorMotion(up)), up, 'twice is as it was');
  assert.ok(motionAt('y1-cobra', 20).floor.on > 0); assert.deepEqual(coachMotionAt('y1-cobra', 20), motionAt('y1-cobra', 20), 'a floor lesson, filmed from the side, is not turned');
});

test('her skeleton on the camera\'s mirror picture bends to the side of the screen she bends to', async () => {
  const THREE = await import('three');
  const { loadCharacter } = await import('./helpers/character.js');
  const { prepareStandingCoach } = await import('../src/coach/lesson/rig.js');
  const { coachMotionAt } = await import('../src/coach/lesson/course.js');
  const { mirrorCoach, coachPointsOf } = await import('../src/coach/watch/pose-compare.js');
  const model = await loadCharacter(), pose = prepareStandingCoach(model);
  pose(10, 'side', coachMotionAt('side', 10)); model.updateMatrixWorld(true);
  const at = (n) => { let b; model.traverse((o) => { if (o.isBone && o.name.endsWith(n) && (!b || o.name.length < b.name.length)) b = o; }); return b.getWorldPosition(new THREE.Vector3()).toArray(); };
  const luna = []; luna[11] = at('LeftArm'); luna[12] = at('RightArm'); luna[23] = at('LeftUpLeg'); luna[24] = at('RightUpLeg');
  const mid = (a, b) => (luna[a][0] + luna[b][0]) / 2;
  const onScreen = mid(11, 12) - mid(23, 24);                                     // stage x: + is the right of the screen
  assert.ok(onScreen > .02, `右側伸展: her shoulders are to the right of the screen (${onScreen.toFixed(3)})`);
  const target = mirrorCoach(coachPointsOf(luna));                               // in the camera picture, before CSS turns it round
  const inPicture = (target[11][0] + target[12][0]) / 2 - (target[23][0] + target[24][0]) / 2;
  assert.ok(-inPicture > .02, 'turned round by CSS, the target leans to the right of the screen too');
  assert.deepEqual(target[12], [-luna[11][0], -luna[11][1]], 'the person\'s right shoulder follows her left one');
});
