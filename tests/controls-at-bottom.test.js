import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Issue 583 「控制應該都在下方，跳過應該跟暫停是都在下面」. Where the buttons really are is measured on a phone
// (scripts/release-test.mjs, issue 583); here the rule that puts them there.
const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');

test('issue 583: in a show and at the result the level\'s bar is at the bottom, its buttons at the right', () => {
  const bar = /\.level-panel:is\(\[data-phase="show"\],\[data-phase="result"\],\[data-phase="choose"\]\)\{([^}]*)\}/.exec(css)?.[1] || '';
  assert.match(bar, /top:auto/); assert.match(bar, /bottom:max\(16px,env\(safe-area-inset-bottom\)\)/); assert.match(bar, /justify-content:space-between/);
  const buttons = /\.level-panel:is\(\[data-phase="show"\],\[data-phase="result"\],\[data-phase="choose"\]\) \.level-buttons\{([^}]*)\}/.exec(css)?.[1] || '';
  assert.match(buttons, /margin-left:auto/);
  // The same place and size as the lesson's 暫停 (.stage-playback button).
  const pause = /\.stage-playback button\{([^}]*)\}/.exec(css)[1], skip = /\.level-panel:is\(\[data-phase="show"\],\[data-phase="result"\],\[data-phase="choose"\]\) \.level-buttons button\{([^}]*)\}/.exec(css)[1];
  for (const rule of ['padding:11px 15px', 'border-radius:10px', 'font-size:0.875rem']) { assert.ok(pause.includes(rule), `暫停 ${rule}`); assert.ok(skip.includes(rule), `跳過 ${rule}`); }
});

test('issue 583: the show\'s subtitles stay above the bar', () => {
  assert.match(/\.show-caption\{([^}]*)\}/.exec(css)[1], /bottom:150px/);
});

// The person, 2026-12-15: 「盡量用圖形表示、麥克風、聲音輸出、相機輸入」.
test('the top bar shows the microphone, the camera and the sound as pictures with three looks', () => {
  const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
  for (const id of ['mic-toggle', 'camera-toggle', 'sound-toggle']) {
    assert.match(html, new RegExp(`<button id="${id}"[^>]*title="[^"]+"`), `${id} is in the page, named for a reader`);
    assert.match(css, new RegExp(`#${id}\\{--icon:url\\(`), `${id} has its picture`);
  }
  assert.match(css, /\[data-look=off\]::after\{/); assert.match(css, /\[data-look=blocked\]::after\{content:"!"/);
  assert.match(css, /#mic-toggle,#camera-toggle,#sound-toggle\{[^}]*font-size:0/, 'the words are not drawn');
});

test('issue 1599: on a narrow phone the scores are smaller, so that the menu stays on the screen and the buttons stay 44 px', async () => {
  // Measured at 360 and 320 px (#1599): 12 px margin, the two scores 116 px at full size, 4 px, the five buttons 240 px.
  const { readFile } = await import('node:fs/promises'), css = await readFile(new URL('../src/style.css', import.meta.url), 'utf8');
  const rules = [...css.matchAll(/max-width:(\d+)px\)\{body\.practice-fullscreen \.studio-top \.pose-digits\{zoom:([.\d]+)\}\}/g)];
  assert.equal(rules.length, 2);
  for (const [, wide, zoom] of rules) assert.ok(12 + 116 * zoom + 4 + 240 <= (wide === '345' ? 320 : 346), `${wide}: ${zoom}`);
  assert.doesNotMatch(css, /\.studio-top\{zoom:/);
});
test('issue 2046: with the phone\'s larger text the scores take no more of the row than the screen has: ⋯ stays on it', () => {
  // What the row holds: five round buttons, the gaps and the edges (measured on the page: 390 wide, text 16), and two scores of two digits at most as wide as 1.15 of their size.
  const rule = css.match(/\.studio-top \.pose-digit span\{font-size:min\(([\d.]+)rem,([\d.]+)vw\)/), size = (width, root) => Math.min(rule[1] * root, rule[2] * width / 100);
  assert.equal(size(390, 16) > 63.9, true, 'as large as ever with ordinary text'); for (const width of [375, 390, 393, 402, 412, 428]) for (const root of [16, 20, 22, 26]) assert.ok(size(width, root) <= width * .165, `${width} ${root}`);
  assert.match(css, /\.studio-top \.pose-digit small\{font-size:min\(0\.75rem,/); assert.match(css, /\.practice-settings>summary\{[^}]*font-size:min\(1\.5625rem,30px\)/);
});
