// issue 1777: the page said the camera's image is never shown, while debug-view.js opens the camera and skeleton by itself
// in a lesson (issues 1415, 1421). The person chose 「改文字」: the words say what the view does, and this keeps them together.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createDebugView } from '../src/coach/watch/debug-view.js';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('issue 1777: in a lesson with the camera on, the camera and skeleton are shown, and the page and README say so', () => {
  const box = Object.assign(new EventTarget(), { checked: false }), shown = new Set(); const ticks = [];
  const view = createDebugView({ document: { getElementById: id => (id === 'camera-debug' ? box : null), querySelector: () => null },
    preview: { classList: { toggle: (c, on) => (on ? shown.add(c) : shown.delete(c)) }, setAttribute() {} },
    practicing: () => true, cameraOn: () => true, setInterval: f => { ticks.push(f); return null; } });
  ticks[0]?.(); assert.equal(view.shown, true, 'the behaviour the words must match');
  const note = /<p class="human-note">([^<]+)<\/p>/.exec(read('src/index.html'))[1];
  assert.match(note, /上課時[^。]*顯示你的相機畫面和骨架/); assert.match(note, /不上傳、不保存/);
  assert.match(read('README.md'), /上課時畫面上會顯示你的相機畫面和骨架（手機直拿在教練下面/);
  for (const f of ['src/index.html', 'README.md', 'privacy.html', 'docs/STORE_ANDROID.md', 'docs/STORE_IOS.md'])
    assert.doesNotMatch(read(f), /不會顯示你的影像|也不會顯示在畫面上|camera image is never shown|never shows your camera/, `${f} says it is never shown`);
});
