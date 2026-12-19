import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlayCoach, WALK_ARM } from '../src/coach/roam/play-motion.js';
import { parseMovement, checkTool } from '../src/coach/talk/coach-tools.js';

const run = (coach, seconds) => { let m; for (let t = 0; t < seconds; t += 1 / 30) m = coach.update(1 / 30); return m; };
const close = (a, b, eps = .02) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

test('walk forward from the mat: towards the camera (south, +z), legs swing while walking', () => {
  const coach = createPlayCoach(); coach.run(parseMovement('向前走兩公尺'));
  const mid = run(coach, 1); assert.ok(mid.legSwing); assert.ok(coach.state.busy);
  run(coach, 3); close(coach.state.x, 0); close(coach.state.z, 2); assert.equal(coach.state.busy, false);
});

test("turn left 90: the coach's left is the east (+x); then forward goes east", () => {
  const coach = createPlayCoach(); coach.run(parseMovement('向左轉九十度然後向前走一公尺'));
  run(coach, 3); close(coach.state.heading, Math.PI / 2); close(coach.state.x, 1); close(coach.state.z, 0);
});

test('map directions, and back to the mat facing the camera', () => {
  // The map's directions are turned (issue 1285, 「把東西南北也對調」): the sea (−z) is the east, the block beyond the town (−x) the north.
  const coach = createPlayCoach(); coach.run(parseMovement('向北走三公尺'));
  run(coach, 6); close(coach.state.x, -3); close(coach.state.heading, -Math.PI / 2);
  coach.run([checkTool('walk', { direction: 'east', distance_cm: 200 })]); run(coach, 5); close(coach.state.z, -2);
  coach.run(parseMovement('回到瑜伽墊')); run(coach, 8); close(coach.state.x, 0); close(coach.state.z, 0); close(coach.state.heading, 0);
});

test('the coach stays on the map; stop clears the queue; jump goes up and lands', () => {
  const coach = createPlayCoach(); coach.run([checkTool('walk', { direction: 'south', distance_cm: 2000 }), checkTool('walk', { direction: 'south', distance_cm: 2000 })]);
  run(coach, 60); assert.ok(coach.state.z <= 24.001);
  coach.run([checkTool('dance', { style: 'spin', seconds: 30 })]); run(coach, 1); coach.run([checkTool('stop', {})]); assert.equal(coach.state.busy, false);
  coach.run(parseMovement('跳一下')); let top = 0; for (let i = 0; i < 30; i++) { coach.update(1 / 30); top = Math.max(top, coach.state.y); }
  assert.ok(top > .2); run(coach, 1); assert.equal(coach.state.y, 0);
});

test('dance moves the arms over time', () => {
  const coach = createPlayCoach(); coach.run([checkTool('dance', { style: 'happy', seconds: 5 })]);
  const a = run(coach, .3), b = run(coach, .3);
  assert.notEqual(a.left.arm, b.left.arm);
});
test('baseball cheer dances: 三振 pumps one hand at a time, 安打 claps then hands up, 全壘打 hops and turns once', () => {
  assert.deepEqual(parseMovement('三振').map(s => s.arguments.style), ['strikeout']);
  assert.deepEqual(parseMovement('安打舞').map(s => s.arguments.style), ['hit']);
  assert.deepEqual(parseMovement('全壘打了').map(s => s.arguments.style), ['homerun']);
  assert.equal(parseMovement('不要三振'), null);
  let coach = createPlayCoach(); coach.run(parseMovement('三振'));
  const a = run(coach, .125), b = run(coach, .25);
  assert.ok(a.left.arm > a.right.arm && b.right.arm > b.left.arm, 'hands take turns');
  coach = createPlayCoach(); coach.run(parseMovement('安打'));
  const clap = run(coach, .2), up = run(coach, .45);
  assert.ok(clap.left.depth > 1 && up.left.arm > 2, 'clap in front, then hands up');
  coach = createPlayCoach(); coach.run(parseMovement('全壘打'));
  let turned = 0, high = 0;
  for (let t = 0; t < 10; t += 1 / 30) { const m = coach.update(1 / 30); high = Math.max(high, coach.state.y); if (Math.abs(coach.state.heading) > 1) turned++; assert.ok(m); }
  assert.ok(high > .1 && turned > 0, 'hops and turns'); close(coach.state.heading, 0); assert.equal(coach.state.busy, false);
});

test('walking arms swing forward and back; the forearm never turns out to the side (issues 1256, 1257)', () => {
  for (const words of ['向前走兩公尺']) {
    const coach = createPlayCoach(); coach.run(parseMovement(words));
    let forward = 0, back = 0;
    for (let i = 0; i < 40; i++) {
      const m = run(coach, .05); if (!m.left) continue; // turning on the spot first
      for (const side of [m.left, m.right]) {
        assert.equal(side.forearm, side.arm, 'forearm in the upper arm\'s line from the front');
        assert.ok(side.arm <= WALK_ARM + 1e-9, 'arm close to the body');
        assert.ok(side.forearmDepth > side.depth, 'the elbow bends forward, never back');
        if (side.depth > .2) forward++; if (side.depth < -.2) back++;
      }
    }
    assert.ok(forward > 0 && back > 0, 'the arms swing both ways');
  }
  const brisk = createPlayCoach(); brisk.run([checkTool('walk', { direction: 'south', distance_cm: 2000 })]);
  const m = run(brisk, 2); assert.ok(m.left, 'walking'); assert.equal(m.left.forearm, m.left.arm);
});
