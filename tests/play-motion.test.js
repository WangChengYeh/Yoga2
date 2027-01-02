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

test('issue 227: a dance is one pose after another from the choreography, and she ends where and as she began', () => {
  const coach = createPlayCoach(); coach.run([checkTool('turn', { direction: 'left', degrees: 90 }), checkTool('dance', { style: 'homerun', seconds: 10 })]);
  run(coach, 1); assert.equal(coach.state.doing, 'dance'); close(coach.state.front, Math.PI / 2);
  let turned = 0, high = 0; for (let t = 0; t < 9.6; t += 1 / 30) { const m = coach.update(1 / 30); if (coach.state.doing === 'dance') assert.ok(m.dance.arms.left.length && m.dance.feet.left); high = Math.max(high, coach.state.y); if (Math.abs(Math.cos(coach.state.heading - Math.PI / 2) + 1) < .2) turned++; }
  assert.ok(high > .1 && turned > 0, 'hops, and turns all the way round'); close(coach.state.heading, Math.PI / 2); close(coach.state.x, 0); assert.equal(coach.state.y, 0); assert.equal(coach.state.busy, false);
});
test('issue 227: the dances by the words they always had', () => {
  for (const [words, style] of [['跳舞', 'happy'], ['揮手的舞', 'arms'], ['轉圈的舞', 'spin'], ['三振', 'strikeout'], ['安打舞', 'hit'], ['全壘打了', 'homerun'], ['天后勁舞', 'diva'], ['甜心舞', 'sweet'], ['韓系花漾舞', 'kpop'], ['酷帥街舞', 'hiphop'], ['復古放克舞', 'waack'], ['拉丁天后舞', 'latin'], ['冷酷 DJ 卡點舞', 'club'], ['敦煌飛天舞', 'dunhuang'], ['艦長女團舞', 'captain'], ['深情抒情舞', 'lyrical']]) assert.deepEqual(parseMovement(words).map(s => s.arguments.style), [style], words);
  assert.equal(parseMovement('不要三振'), null);
  assert.equal(parseMovement('不要甜心舞'), null);
  assert.equal(parseMovement('不要拉丁舞'), null);
});
test('issue 227: small talk with a word from a dance\'s name in it is not an order to dance: it goes to the AI', () => {
  for (const said of ['花開花了', '花开花了', '我喜歡天后', '這間店很復古', '我想學拉丁文', 'I study Latin', '他好酷帥', '我愛吃甜心餅乾', '這首是 K-pop']) assert.equal(parseMovement(said), null, said);
  for (const [said, style] of [['跳天后', 'diva'], ['跳個拉丁', 'latin'], ['來跳復古放克', 'waack'], ['跳 K-pop', 'kpop'], ['我想看街舞', 'hiphop'], ['韓舞', 'kpop'], ['disco dance', 'waack'], ['可愛舞', 'sweet'], ['跳卡點舞', 'club'], ['跳敦煌舞', 'dunhuang'], ['跳艦長舞', 'captain'], ['跳抒情舞', 'lyrical']]) assert.deepEqual(parseMovement(said)?.map(s => s.arguments.style), [style], said);
});
test('issue 227: told to stop in the middle of a dance: out of it in a third of a second, not in one frame; the feet come down with it', () => {
  const coach = createPlayCoach(); coach.run([checkTool('dance', { style: 'arms', seconds: 10 })]); run(coach, 3); coach.run([checkTool('stop', {})]);
  const on = Array.from({ length: 14 }, () => coach.update(1 / 30).dance?.on ?? 0); assert.ok(on[0] > .8 && on[5] > 0 && on[5] < .7 && on[13] === 0, on.map(v => v.toFixed(2)).join()); assert.equal(coach.state.y, 0); assert.equal(coach.state.dance, null);
});
test('issue 227: each coach dances in their own way: who() is asked as they dance', () => {
  const at = who => { const coach = createPlayCoach({ who: () => who }); coach.run([checkTool('dance', { style: 'happy', seconds: 10 })]); return run(coach, 7).dance; };
  assert.notDeepEqual(at('luna'), at('orange')); assert.notDeepEqual(at('luna'), at('man'));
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
