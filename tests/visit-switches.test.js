// Another course is another page: what the person switched in this visit goes along (issue 2150).
import test from 'node:test';
import assert from 'node:assert/strict';
import { keepSwitches, VISIT_KEY } from '../src/flow/visit-switches.js';

const store = (m = new Map()) => ({ getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), m });
function page(storage, now) {
  const on = {}, boxes = {}, told = [], box = (id, checked) => { boxes[id] = { id, checked, disabled: false, dispatchEvent(e) { told.push(`${id} ${e.type}`); } }; };
  for (const [id, checked] of [['guidance-toggle', true], ['voice-output', true], ['auto-frame', true], ['coach-skeleton-toggle', false]]) box(id, checked);
  const state = { powerSaving: false, speed: 1 }; boxes.quality = { click() { state.powerSaving = !state.powerSaving; } };
  const document = { hidden: false, getElementById: id => boxes[id] || null, addEventListener: () => {}, removeEventListener: () => {} }, window = { Event: class { constructor(type) { this.type = type; } }, sessionStorage: storage, addEventListener: (type, fn) => { on[type] = fn; }, removeEventListener: () => {} };
  keepSwitches({ document, window, state, dispatch: a => { if (a.type === 'speed') state.speed = a.speed; }, now });
  return { state, boxes, told, leave: () => on.pagehide({}) };
}
test('issue 2150: 帶練語音 off, half speed and 省電模式 on go along to the next course; a new visit starts as always', () => {
  const s = store(), first = page(s); assert.deepEqual(first.told, [], 'a first page changes nothing');
  first.boxes['guidance-toggle'].checked = false; first.state.speed = .5; first.boxes.quality.click(); first.leave();
  const next = page(s); assert.equal(next.boxes['guidance-toggle'].checked, false); assert.deepEqual(next.told, ['guidance-toggle change'], 'told as a person\'s own switch, and only that one'); assert.equal(next.state.speed, .5); assert.equal(next.state.powerSaving, true);
  const visit = page(store()); assert.equal(visit.boxes['guidance-toggle'].checked, true); assert.equal(visit.state.speed, 1);
});
test('issue 2150: a store that is blocked, full or holds something else stops nothing', () => {
  const full = { getItem: () => null, setItem() { throw new Error('full'); } }; page(full).leave(); assert.equal(page(store(new Map([[VISIT_KEY, 'not ours']]))).state.speed, 1);
});
test('issue 2150: a tab opened again the next day, or one the phone dropped, is a new visit', () => {
  let t = 1e12; const now = () => t, s = store(), slow = page(s, now); slow.state.speed = .25; slow.boxes['guidance-toggle'].checked = false; slow.leave();
  t += 2000; const next = page(s, now); assert.equal(next.state.speed, .25); assert.equal(s.m.size, 0, 'read once: a dropped tab says nothing when it goes');
  assert.equal(page(s, now).state.speed, 1); next.leave(); t += 86400000; const tomorrow = page(s, now); assert.equal(tomorrow.state.speed, 1); assert.equal(tomorrow.boxes['guidance-toggle'].checked, true);
});
