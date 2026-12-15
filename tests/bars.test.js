import test from 'node:test';
import assert from 'node:assert/strict';
import { createBars } from '../src/devices/bars/index.js';

// The person, 2026-12-15: 「GUI，就是上下兩列也是 device」「數字只有 yoga 才需要，表演的時候不用，可以拿來放別的」.
const page = () => {
  const nodes = {}; const node = id => (nodes[id] ||= { id, hidden: id === 'pose-digits' || id === 'show-caption', textContent: '', dataset: {} });
  return { nodes, getElementById: node };
};

test('bars: the scores show only while their owner says so (the yoga lesson); elsewhere the place is empty', () => {
  const doc = page(), bars = createBars(doc); let lesson = true; bars.scores.when(() => lesson);
  bars.scores.set({ inFrame: 8, match: 3 });
  assert.equal(doc.nodes['pose-digits'].hidden, false); assert.equal(doc.nodes['pose-digit-frame'].textContent, '8');
  assert.equal(doc.nodes['pose-digit-frame'].dataset.level, 'good'); assert.equal(doc.nodes['pose-digit-match'].dataset.level, 'low');
  lesson = false; bars.scores.refresh();
  assert.equal(doc.nodes['pose-digits'].hidden, true, 'a show still had the scores'); assert.equal(bars.scores.shown, false);
  bars.scores.set({ inFrame: 9, match: null }); assert.equal(doc.nodes['pose-digits'].hidden, true);
  lesson = true; bars.scores.refresh();
  assert.equal(doc.nodes['pose-digit-frame'].textContent, '9'); assert.equal(doc.nodes['pose-digit-match'].textContent, '–');
  bars.scores.set(null); assert.equal(doc.nodes['pose-digits'].hidden, true);
});

test('bars: one object per page, so every layer writes to the same places', () => {
  const doc = page(); assert.equal(createBars(doc), createBars(doc)); assert.notEqual(createBars(doc), createBars(page()));
});

test('bars: the bottom bar\'s message line and title', () => {
  const doc = page(), bars = createBars(doc);
  bars.caption.set('第一句'); assert.equal(doc.nodes['show-caption'].hidden, false); assert.equal(doc.nodes['show-caption'].textContent, '第一句');
  bars.caption.set(''); assert.equal(doc.nodes['show-caption'].hidden, true);
  bars.barTitle.set('第 3 關'); assert.equal(bars.barTitle.value, '第 3 關'); bars.barTitle.set(''); assert.equal(bars.barTitle.value, '課程');
});
