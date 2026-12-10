import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlayCoach } from '../src/play-motion.js';
import { parseMovement, checkTool } from '../src/coach-tools.js';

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
  const coach = createPlayCoach(); coach.run(parseMovement('向北走三公尺'));
  run(coach, 6); close(coach.state.z, -3); close(Math.abs(coach.state.heading), Math.PI);
  coach.run([checkTool('walk', { direction: 'west', distance_cm: 200 })]); run(coach, 5); close(coach.state.x, -2);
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
