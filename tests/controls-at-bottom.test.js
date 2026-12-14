import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Issue 583 「控制應該都在下方，跳過應該跟暫停是都在下面」. Where the buttons really are is measured on a phone
// (scripts/release-test.mjs, issue 583); here the rule that puts them there.
const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');

test('issue 583: in a show and at the result the level\'s bar is at the bottom, its buttons at the right', () => {
  const bar = /\.level-panel:is\(\[data-phase="show"\],\[data-phase="result"\]\)\{([^}]*)\}/.exec(css)?.[1] || '';
  assert.match(bar, /top:auto/); assert.match(bar, /bottom:max\(16px,env\(safe-area-inset-bottom\)\)/); assert.match(bar, /justify-content:space-between/);
  const buttons = /\.level-panel:is\(\[data-phase="show"\],\[data-phase="result"\]\) \.level-buttons\{([^}]*)\}/.exec(css)?.[1] || '';
  assert.match(buttons, /margin-left:auto/);
  // The same place and size as the lesson's 暫停 (.stage-playback button).
  const pause = /\.stage-playback button\{([^}]*)\}/.exec(css)[1], skip = /\.level-panel:is\(\[data-phase="show"\],\[data-phase="result"\]\) \.level-buttons button\{([^}]*)\}/.exec(css)[1];
  for (const rule of ['padding:11px 15px', 'border-radius:10px', 'font-size:14px']) { assert.ok(pause.includes(rule), `暫停 ${rule}`); assert.ok(skip.includes(rule), `跳過 ${rule}`); }
});

test('issue 583: the show\'s subtitles stay above the bar', () => {
  assert.match(/\.show-caption\{([^}]*)\}/.exec(css)[1], /bottom:150px/);
});
