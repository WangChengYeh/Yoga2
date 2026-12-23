// The person sends her somewhere: the Tour is over, and the way out of a level is one (tests/helpers/level-flow.js; issues 1850, 1876).
import test from 'node:test';
import assert from 'node:assert/strict';
import { levelFlow, settle } from './helpers/level-flow.js';

// A page with only the button at the top.
const page = () => {
  const button = { textContent: '', attrs: {}, getAttribute(k) { return this.attrs[k]; }, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(type, f) { this[type] = f; } };
  const document = { getElementById: id => (id === 'play-mode' ? button : null), querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {}, documentElement: { dataset: {} }, defaultView: { innerWidth: 390, innerHeight: 844, navigator: {} } };
  return { button, document };
};
const intoLesson = async t => {
  t.play.setMode(true); t.flow.dispatch({ type: 'go', id: 'robots' }); assert.ok(await t.until(() => t.flow.state.phase === 'show'));
  t.flow.dispatch({ type: 'skip' }); assert.ok(await t.until(() => t.flow.state.phase === 'lesson'));
};

// Found by a tracer: the Tour stayed on for up to two minutes after the person had sent her elsewhere, and the level they chose played itself and was not counted.
test('issue 1850: whatever sends her elsewhere stops the Tour at once; what is done within a level does not', async () => {
  const { button, document } = page();
  const walking = async t => { t.play.setMode(true); void t.flow.tour(); assert.ok(await t.until(() => t.play.state.doing === 'walk')); assert.equal(t.flow.tourRunning, true); };
  const says = (name, args = {}) => t => t.flow.command({ name, arguments: args });
  const t = levelFlow({ document }); try {
    for (const [how, does, goes] of [['去第 14 關', says('go_level', { number: 14 }), true], ['下一關', says('next_level'), true], ['回地圖', says('back_to_map'), false], ['往前走', t => t.play.run([{ name: 'walk', arguments: { direction: 'forward', distance_cm: 200 } }]), true],
      ['the button at the top', () => button.click(), true], ['坐計程車', t => t.play.run([{ name: 'take_taxi', arguments: {} }]), true]]) {
      await walking(t); does(t); assert.equal(t.flow.tourRunning, false, how); assert.equal(Boolean(t.play.state.busy), goes, how); t.play.place(0, 9);
    }
    await walking(t); assert.equal(says('go_level', { number: 99 })(t), '沒有第 99 關，現在有 14 關。'.replace('14', t.flow.state.levels.length)); t.play.run([{ name: 'camera', arguments: { action: 'closer' } }]); assert.equal(t.flow.tourRunning, true, 'she was sent nowhere');
    // In a show of the Tour's: 跳過 is part of the walk; 去第 3 關 is not, and her way there is the person's.
    t.flow.stopTour(); t.flow.dispatch({ type: 'go', id: 'robots' }); assert.ok(await t.until(() => t.flow.state.phase === 'show')); void t.flow.tour(); says('show_skip')(t); assert.equal(t.flow.tourRunning, true);
    says('go_level', { number: 3 })(t); assert.equal(t.flow.tourRunning, false); assert.ok(await t.until(() => t.play.active() && t.play.state.doing === 'walk')); assert.equal(t.flow.tourRunning, false);
  } finally { t.flow.stopTour(); t.end(); }
});

test('issue 1876: on her way out of a level to the next one, 回地圖 pressed is 回地圖 said: she stays on the map; pressed twice, no more than that', async () => {
  const { button, document } = page();
  for (const off of [() => button.click(), () => { button.click(); button.click(); }, t => t.flow.command({ name: 'back_to_map', arguments: {} }), t => t.play.setMode(true)]) {
    const t = levelFlow({ document }); try {
      await intoLesson(t); t.flow.command({ name: 'go_level', arguments: { number: 3 } }); await settle(120); t.step(.05); assert.equal(button.textContent, '回地圖'); off(t);
      assert.ok(await t.until(() => t.play.active() && button.textContent === '進入瑜伽館')); await t.until(() => false, 900);
      const at = t.play.state; assert.deepEqual([at.x, at.z, at.busy], [24.6, -6.2, false], `she stands before the door she came out of (${off})`);
    } finally { t.end(); }
  }
});

// Found by a tracer: 停止 Tour (Yoga the same) in the ⋯ menu while she walks to a door: she walked on, and went in.
test('issue 1850: 停止 Tour or Yoga while she walks to a door for it: she stops there; on her way out of a level, she stays before its door', async () => {
  const t = levelFlow(); try {
    t.play.setMode(true); void t.flow.tour(); assert.ok(await t.until(() => t.play.state.doing === 'walk')); assert.equal(t.flow.stopTour(), true); assert.equal(t.flow.tourRunning, false); assert.equal(t.play.state.busy, false); assert.equal(t.flow.stopTour(), false);
    const at = [t.play.state.x, t.play.state.z]; await t.until(() => false, 900); assert.deepEqual([t.play.state.x, t.play.state.z], at, 'she stands where she was'); assert.equal(t.play.active(), true);
    // Yoga pressed in a level: out by its door and to the hall; stopped while the screen is dark.
    await intoLesson(t); void t.flow.yoga(); await settle(120); assert.equal(t.flow.state.phase, 'map'); t.flow.command({ name: 'go_level', arguments: { number: 1 } }, 'tour'); assert.equal(t.flow.stopTour(), true);
    assert.ok(await t.until(() => t.play.active())); await t.until(() => false, 900); assert.deepEqual([t.play.state.x, t.play.state.z, t.play.state.busy], [24.6, -6.2, false]);
  } finally { t.flow.stopTour(); t.end(); }
});
