import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../src/' + p, import.meta.url), 'utf8'), css = read('style.css');
test('issue 2661: Escape puts the focus back on the button of the course list; the town\'s buildings are a list a key gets to, seen then', () => {
  assert.match(read('coach/lesson/panel.js'), /showStageCourse\(false\); \$\('stage-course'\)\.focus/); assert.match(read('flow/level-panel.js'), /phase === 'map' && !at\.playMode/);
  assert.match(css, /html\[data-level-phase="map"\] \.level-panel\[data-phase="map"\]:not\(:focus-within\)\{clip-path/);
});
test('issue 2661: the small words are dark enough on white (4.5:1): the version, 「你說」, 「準備就緒」, the times', () => {
  const lum = hex => { const v = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(x => (x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4)); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
  for (const hex of ['#5a6b5c', '#52695f', '#4f6250']) { assert.ok(css.includes(hex)); assert.ok((lum('#f4f7f1') + .05) / (lum(hex) + .05) >= 4.5, hex); } assert.doesNotMatch(css, /#71836f|#6c8172|#728074/);
});
test('issue 2661: a computer with no camera: the first cue stands, a word on the second line, and nobody is asked to open one', () => {
  const pose = read('coach/watch/pose-panel.js'), hint = read('devices/bars/hint.js'); assert.match(pose, /這台沒有相機，跟著教練做就好。/); assert.match(pose, /failed\.words&&noCamera\(\)\)return h/); assert.match(hint, /!isCameraActive\(\)&&!noCamera\(\)/);
});
