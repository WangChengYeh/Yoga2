// issue 1577: the App Store build took test arguments, and the app said browser words (「重新整理頁面」, 「換新版瀏覽器」, 「Safari 或 Chrome」).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cameraMessage } from '../src/devices/body-camera/session.js';
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('issue 1577: in an app the camera messages are the app\'s words; on the web the browser\'s', () => {
  const was = globalThis.window;
  try {
    globalThis.window = { __yoga2App: 'ios' };
    for (const name of ['OverconstrainedError', 'SecurityError', 'UnsupportedError']) assert.doesNotMatch(cameraMessage({ name }), /瀏覽器|Safari|Chrome|HTTPS|網站/, name);
    globalThis.window = { location: { origin: 'https://wangchengyeh.github.io' } };
    assert.match(cameraMessage({ name: 'UnsupportedError' }), /Safari 或 Chrome/);
  } finally { globalThis.window = was; }
});

test('issue 1577: the App Store install takes no test arguments; a TestFlight install still does (device-test.sh --installed)', () => {
  const view = read('ios/Yoga2/PracticeView.swift');
  assert.match(view, /#if STORE\n    return Bundle\.main\.appStoreReceiptURL\?\.lastPathComponent == "sandboxReceipt"\n    #else\n    return true/);
  assert.match(view, /let selfTestName: String\? = !takesTestArguments \? nil : CommandLine/);
  assert.match(read('ios/Yoga2/SelfTest.swift'), /static let sendTo: URL\? = !takesTestArguments \? nil : CommandLine/);
  assert.match(read('src/coach/talk/voice-intents.js'), /inApp\(\) \? '關掉 App 再重新打開' : '重新整理頁面'/);
});
