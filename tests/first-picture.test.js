// issue 2353: seen in the pictures of 0.20.66's full test on the iPhone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(p, 'utf8');
test('issue 2353: till everything has its place, only 正在準備小鎮 is seen, never the page before it is laid out', () => {
  assert.match(read('src/index.html'), /<body class="starting">/); const css = read('src/style.css'), app = read('src/app.js');
  assert.match(css, /body\.starting \*,[^{]*\{visibility:hidden\}/); assert.match(css, /\.starting #loading,[^{]*\{visibility:visible;position:fixed;inset:0/); assert.match(css, /\.starting #loading \*,[^{]*\{visibility:visible\}/);
  const off = app.indexOf("document.body.classList.remove('starting')"); assert.ok(off > app.indexOf('const fullscreen=setupFullscreen(') && off > app.indexOf('const menu = setupMenu('), 'after the full screen and the menu');
});
test('issue 2353: the iPhone app goes down to the screen\'s end; the page alone keeps clear of the home bar', () => {
  assert.match(read('ios/Yoga2/PracticeView.swift'), /contentInsetAdjustmentBehavior = \.never/); assert.match(read('ios/Yoga2/Yoga2App.swift'), /ignoresSafeArea\(\.container, edges: \.bottom\)/); assert.match(read('src/style.css'), /safe-area-inset-bottom/);
});
