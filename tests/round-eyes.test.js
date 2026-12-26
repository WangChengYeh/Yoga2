// Issue 907 (「一直都是人眼爲中心移動相機水平垂直，zoom in out」「不該有例外」): the one rule of how the person moves the camera.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three';
import { roundEyes, seen, changeTo, FLOOR, BODY } from '../src/devices/stage-camera/round-eyes.js';
import { STREET, closeShot, rideShot, rowShot } from '../src/devices/stage-camera/director.js';

const EYES = [0, 1.5, 0];
// Every kind of shot there is: the town's, close, the taxi's, three in a row, the lesson's (a long lens at her middle), shows' that look beside and past her.
const SHOTS = { street: [STREET, 35], close: [closeShot(.4, 35), 35], ride: [rideShot(.6), 35], row: [rowShot(35, .5), 35], lesson: [{ pos: [0, .95, 9], target: [0, .95, 0] }, 12], show: [{ pos: [2.5, 1.25, 4], target: [.8, .9, -.6] }, 50], past: [{ pos: [-3, 2.4, 3], target: [1.2, .6, -2] }, 45] };
const far = s => Math.hypot(...s.pos.map((v, i) => v - EYES[i])), look = s => { const v = s.target.map((n, i) => n - s.pos[i]), l = Math.hypot(...v); return v.map(n => n / l); };
// How far from the middle of the picture her eyes are (radians).
const off = s => { const o = EYES.map((v, i) => v - s.pos[i]), l = Math.hypot(...o); return Math.acos(Math.min(1, look(s).reduce((t, v, i) => t + v * o[i] / l, 0))); };

for (const [name, [shot, fov]] of Object.entries(SHOTS)) {
  const at = change => roundEyes(shot, EYES, { turnDeg: 0, upDeg: 0, zoom: 1, ...change }, { fov }), own = seen(shot, EYES);
  test(`${name}: nothing changed is the place's own shot, and the first bit of a change moves it a bit`, () => {
    assert.deepEqual(at({}).pos, [...shot.pos]); assert.deepEqual(at({}).target, [...shot.target]);
    let was = at({});
    for (let i = 1; i <= 200; i++) { const s = at({ turnDeg: i * .2, upDeg: i * .05, zoom: 1 - i * .002 }); assert.ok(Math.hypot(...s.pos.map((v, j) => v - was.pos[j])) < far(shot) * .02, `${i}`); assert.ok(Math.hypot(...look(s).map((v, j) => v - look(was)[j])) < .04, `${i}: the way it looks`); was = s; }
  });
  test(`${name}: left, right, up and down go round her eyes, as far from them as it was, and she stays in the picture`, () => {
    const side = Math.hypot(...own.aim.map((v, i) => v - EYES[i]));
    for (const turnDeg of [-170, -60, 1, 45, 120]) for (const upDeg of [-4, 0, 3, 12]) {
      const s = at({ turnDeg, upDeg }), now = seen(s, EYES);
      assert.ok(Math.abs(far(s) - far(shot)) < 1e-9); assert.ok(Math.abs(Math.sin((now.az - own.az) - turnDeg * Math.PI / 180)) < 1e-6, 'turned as much as asked');
      assert.ok(off(s) <= Math.asin(Math.min(1, side / far(shot))) + 1e-6, 'no farther from the middle than what the shot looks at'); assert.ok(s.pos[1] >= Math.min(shot.pos[1], FLOOR) - 1e-9, 'never under the floor');
    }
  });
  test(`${name}: nearer and farther goes along the line to her eyes; near, it is eye to eye`, () => {
    // The same line out, until the floor: there the camera stops on it (issue 1331, every shot), as far out and the same way round.
    for (const zoom of [1.2, 1.6, 2.5, 4]) { const s = at({ zoom }), now = seen(s, EYES), onLine = EYES[1] + own.r * zoom * Math.sin(own.el) >= FLOOR; assert.ok(Math.abs(now.r - own.r * zoom) < 1e-6 && Math.abs(now.az - own.az) < 1e-6 && (onLine ? Math.abs(now.el - own.el) < 1e-6 : Math.abs(s.pos[1] - FLOOR) < 1e-6), `${zoom}: the same line, or on the floor`); }
    let was = null; for (const zoom of [1, .9, .75, .6, .5]) { const s = at({ zoom }), e = Math.abs(seen(s, EYES).el); if (was) { assert.ok(off(s) <= was[0] + .02, `${zoom}: ${was[0]} → ${off(s)}`); assert.ok(e <= was[1] + 1e-6); } was = [off(s), e]; }
    const near = at({ zoom: 1.2 / own.r }); assert.ok(off(near) < 1e-6 && Math.abs(seen(near, EYES).el) < 1e-6);
  });
  test(`${name}: a command puts the camera where it says`, () => {
    for (const to of [{ az: 1, el: .3, r: 6 }, { az: -2, el: 1.2, r: 170 }, { az: 0, el: 0, r: 1.5 }]) { const now = seen(at(changeTo(shot, EYES, to, { fov })), EYES); assert.ok(Math.abs(now.az - to.az) < 1e-6 && Math.abs(now.el - to.el) < 1e-6 && Math.abs(now.r - to.r) < 1e-6); }
  });
}
test('issue 1155: down to the ground under the camera and no lower, on flat ground and on a slope; issue 1331: a shot\'s own under the ground is put on it', () => {
  const flat = roundEyes(STREET, EYES, { upDeg: -80 }); assert.ok(Math.abs(flat.pos[1] - FLOOR) < 1e-9, 'down to the floor');
  const slope = (x, z) => Math.max(0, -z * .3); // rises behind her (the street shot is behind, at −z)
  const up = roundEyes(STREET, EYES, { upDeg: -80 }, { ground: slope }); assert.ok(Math.abs(up.pos[1] - (slope(up.pos[0], up.pos[2]) + FLOOR)) < .02, 'over the slope, not in it');
  const low = { pos: [0, .5, 4], target: [0, 1, 0] }; for (const change of [{}, { turnDeg: 40 }]) assert.ok(roundEyes(low, EYES, change, { ground: () => 1 }).pos[1] >= 1 + FLOOR - 1e-6, 'on the ground, not in it');
});
// No second set of rules anywhere (「不該有例外」).
test('issue 1155: pinched all the way in at the lowest, the camera stays out of her (BODY from where she stands), the same everywhere', () => {
  const eyes = [0, 1.6, 0], shot = { pos: [0, 31, 4], target: [0, 1, 0] }, r = seen(shot, eyes).r;
  for (const zoom of [1.2 / r, .6 / r, .3 / r]) {
    const out = roundEyes(shot, eyes, { upDeg: -180, zoom }), side = Math.hypot(out.pos[0] - eyes[0], out.pos[2] - eyes[2]);
    assert.ok(side >= Math.min(BODY, out.r) - 1e-9, `zoom ${zoom.toFixed(3)}: ${side.toFixed(2)} m from her`);
    assert.ok(out.pos[1] >= FLOOR - 1e-9);
  }
});
test('only round-eyes.js lays the person over a shot, only camera-gestures.js turns fingers into it', () => {
  const root = new URL('../src/', import.meta.url), files = readdirSync(root, { recursive: true }).filter(f => f.endsWith('.js')), code = f => readFileSync(new URL(f, root), 'utf8');
  const having = re => files.filter(f => re.test(code(f))).sort();
  assert.deepEqual(having(/roundEyes\(/), ['devices/stage-camera/index.js', 'devices/stage-camera/round-eyes.js']);
  assert.deepEqual(having(/setupCameraGestures\(/), ['app.js', 'devices/touch/camera-gestures.js']);
  assert.deepEqual(having(/OrbitControls/), []);
  assert.deepEqual(having(/\.fromEyes\(/), ['coach/roam/kitten-look.js', 'coach/show/player.js'], 'from her own eyes: the stage camera lays the person on (issues 1226, 1298)');
  assert.deepEqual(having(/\.laid\(/), ['coach/roam/play-mode.js', 'coach/show/player.js', 'devices/stage-camera/framing.js', 'devices/stage-camera/practice-view.js']);
});

test('issue 1299 (「這個塔的目的就是要可以鳥看整個城市」): pulled out over what she overlooks, the camera rises to look down over her at it; as the shot near, and without anything under her nothing changes', () => {
  const shot = { pos: [0, 1.5, 11], target: [0, 1.5, 0] }, eyes = [0, 1.5, 0], over = [0, -37, -58];
  assert.deepEqual(roundEyes(shot, eyes, { zoom: 1 }, { over }).pos, shot.pos, 'as the lesson put it');
  const plain = roundEyes(shot, eyes, { zoom: 36 }), far = roundEyes(shot, eyes, { zoom: 36 }, { over });
  assert.ok(Math.abs(plain.pos[1] - 1.5) < 1e-6, 'nothing under her: straight back'); assert.ok(Number.isFinite(far.pos[1]));
  const up = Math.atan2(far.pos[1] - eyes[1], Math.hypot(far.pos[0], far.pos[2] - eyes[2])), want = Math.atan2(eyes[1] - over[1], 58);
  assert.ok(up > want * .9 && up <= want + 1e-6, `from far, along the line from the town up through her eyes: ${(up * 180 / Math.PI).toFixed(1)}° of ${(want * 180 / Math.PI).toFixed(1)}°`);
  const half = roundEyes(shot, eyes, { zoom: 2 }, { over }), mid = Math.atan2(half.pos[1] - eyes[1], Math.hypot(half.pos[0], half.pos[2]));
  assert.ok(mid > 0 && mid < up, 'it rises as it goes');
});
test('issue 2150: what the person took off a high shot shrinks with it as the camera comes near: it comes level with her, never under her; changeTo is still its other way round', () => {
  const high = { pos: [7, 28, 0], target: [0, 1.5, 0] }, own = seen(high, EYES); assert.ok(own.el > 1.3);
  const come = changeTo(high, EYES, { az: own.az, el: 25 * Math.PI / 180, r: 8 }, { fov: 35 }); let was = Infinity;
  for (const step of [1, .7, .49, .34, .24, .17]) { const up = seen(roundEyes(high, EYES, { ...come, zoom: come.zoom * step }, { fov: 35 }), EYES).el * 180 / Math.PI; assert.ok(up > -.01 && up <= was + 1e-9, `${step}: ${up.toFixed(1)}° above her eyes`); was = up; }
  for (const el of [-20, -3, 2, 12, 40, 80]) for (const r of [2, 5, 8, 20]) { if (Math.sin(el * Math.PI / 180) * r < -1.3) continue; /* the ground */ const to = { az: .7, el: el * Math.PI / 180, r }, at = seen(roundEyes(high, EYES, changeTo(high, EYES, to, { fov: 35 }), { fov: 35, ground: () => -100 }), EYES); assert.ok(Math.abs(at.el - to.el) < 1e-6 && Math.abs(at.r - r) < 1e-6, `${el}° at ${r} m: ${(at.el * 180 / Math.PI).toFixed(2)}`); }
});
