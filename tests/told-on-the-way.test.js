// On foot to a place in the town, and told something else: as in the taxi, what she is told now is instead of it (issue 2057).
import test from 'node:test';
import assert from 'node:assert/strict';
import { town, tool, walk } from './helpers/play-town.js';

const there = { x: 6, z: 14 }, off = (t) => Math.hypot(t.play.state.x - there.x, t.play.state.z - there.z);

test('issue 2057: 「跳舞」 on her way to a level: she stops and dances there, and does not walk on to the door', () => {
  const t = town(); assert.ok(t.play.goTo(there) !== false); t.run(40); assert.equal(t.play.state.going, true); const left = off(t); assert.ok(left > 3, `${left} m still to go`);
  assert.match(t.play.run([tool('dance', { style: 'happy', seconds: 10 })], { afterSpeech: true }), /好，跳 10 秒/); assert.equal(t.play.state.going, false);
  t.run(60); assert.equal(t.play.state.doing, 'dance'); t.run(220); assert.equal(t.play.state.doing, null); assert.ok(off(t) > left - .6, `she stands where she danced, ${off(t).toFixed(1)} m from the door`);
});
test('issue 2057: 「向前走」 or 「跳」 on the way too; two orders with no place to go to are still done one after the other; a new place is walked to', () => {
  const t = town(); t.play.goTo(there); t.run(40); t.play.run([tool('jump', { times: 2 })]); t.run(2); assert.equal(t.play.state.doing, 'jump');
  const u = town(); u.play.run([walk('forward', 200)]); u.run(4); u.play.run([tool('jump', { times: 1 })]); u.run(2); assert.equal(u.play.state.doing, 'walk', 'the walk she was told first is done first');
  const v = town(); v.play.goTo(there); v.run(20); v.play.goTo({ x: -6, z: 14 }); v.run(1); assert.equal(v.play.state.going, true); v.run(1200); assert.equal(v.play.state.going, false); assert.ok(Math.hypot(v.play.state.x + 6, v.play.state.z - 14) < 2.5, `${v.play.state.x}, ${v.play.state.z}`);
});
