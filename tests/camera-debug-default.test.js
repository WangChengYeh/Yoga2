// Issue 1415 (the person: 「相機打開的時候如果做瑜伽的話預設就把攝影的出錯畫面加骨架圖…預設把它打開」): the camera and its
// skeleton beside her are on unless the person turns them off, and pose-panel.js shows them from the start, not only on a change.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('issue 1415: the camera/skeleton view is on by default and shown from the start', () => {
  assert.match(readFileSync('src/index.html', 'utf8'), /<input id="camera-debug" type="checkbox" checked>/);
  const panel = readFileSync('src/coach/watch/pose-panel.js', 'utf8');
  assert.match(panel, /addEventListener\('change',event=>showDebug\(event\.target\.checked\)\)/, 'the switch still turns it off and on');
  assert.match(panel, /if\(el\(document, 'camera-debug'\)\?\.checked\)showDebug\(true\);/, 'on at the start, as the box is');
});
