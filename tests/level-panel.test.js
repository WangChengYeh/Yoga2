// Issue 656: the top button (#play-mode) has one owner, the levels' panel: what it says and what its press does.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createLevelPanel } from '../src/flow/level-panel.js';

function fakeDocument() {
  const els = new Map();
  const make = id => ({ id, textContent: '', hidden: false, style: {}, dataset: {}, attrs: {}, listeners: {}, children: [],
    setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k] ?? null; },
    addEventListener(t, f) { this.listeners[t] = f; }, replaceChildren(...c) { this.children = c; }, append(...c) { this.children.push(...c); },
    getClientRects: () => [], getBoundingClientRect: () => ({ top: 0, bottom: 0 }) });
  return { els, getElementById: id => { if (!els.has(id)) els.set(id, make(id)); return els.get(id); }, querySelector: () => null, querySelectorAll: () => [], createElement: () => make('new') };
}

test('the top button says where its press goes and does it: 回地圖 in a level, into or out of the town outside', () => {
  const document = fakeDocument(); let at = { phase: 'map', inLevel: false, playMode: true }; const pressed = [];
  createLevelPanel({ document, look: () => at, act: { top: () => pressed.push(at.inLevel ? 'map' : 'mode') }, slots: { barTitle: { set() {} }, caption: { set() {}, hide() {} }, scores: { when() {}, refresh() {} } } });
  const top = document.getElementById('play-mode');
  top.listeners.click(); assert.equal(top.textContent, '進入瑜伽館'); assert.deepEqual(pressed, ['mode']);
  at = { phase: 'show', inLevel: true, playMode: true }; top.listeners.click();
  assert.equal(top.textContent, '回地圖'); assert.equal(top.getAttribute('aria-pressed'), 'true'); assert.deepEqual(pressed, ['mode', 'map']);
  at = { phase: 'map', inLevel: false, playMode: false }; top.listeners.click(); assert.equal(top.textContent, '離開瑜伽館');
});
