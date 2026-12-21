// issue 1663: a page reloaded (or its web process killed) mid-lesson left the iPhone's 「keep awake」 on for good; the Mac had
// no native handling. One rule on every app: the page says false when it starts; the iPhone resets on reload and crash; the
// Mac holds a display-sleep activity like the iPhone's idle timer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAwake } from '../src/devices/display/awake.js';
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('issue 1663: a new page tells the app 「off」 first, then on and off as it plays', () => {
  const said = [];
  const win = { webkit: { messageHandlers: { yoga2Awake: { postMessage: v => said.push(v) } } } };
  const awake = createAwake({ window: win, document: null });
  assert.deepEqual(said, [false], 'off at the start');
  awake.set(true); awake.set(false);
  assert.deepEqual(said, [false, true, false]);
});

test('issue 1663: the iPhone resets on reload and crash; the Mac has the same bridge', () => {
  const ios = read('ios/Yoga2/PracticeView.swift');
  assert.match(ios, /WebContentProcessDidTerminate\(_ webView: WKWebView\) \{ UIApplication\.shared\.isIdleTimerDisabled = false; webView\.reload\(\) \}/);
  assert.match(ios, /didStartProvisionalNavigation navigation: WKNavigation!\) \{ UIApplication\.shared\.isIdleTimerDisabled = false \}/);
  const mac = read('mac/Yoga2/main.swift');
  assert.match(mac, /content\.add\(awake, name: AwakeBridge\.handlerName\)/);
  assert.match(mac, /beginActivity\(options: \[\.idleDisplaySleepDisabled/); assert.match(mac, /endActivity\(held\)/);
});
