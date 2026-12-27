// A phone, a computer or a browser that cannot hear the app's language (issue 2871): said on the screen, not taken for a missing permission.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { noLanguage, recognitionMessage } from '../src/devices/mic/listener.js';
import { deviceLook } from '../src/devices/platform/media-wish.js';
import { learn, tr } from '../src/devices/language/index.js';
import { books } from '../scripts/english-check.mjs';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
test('issue 2871: it says what cannot be heard, and what to do instead', async t => {
  assert.match(noLanguage({}), /這個瀏覽器聽不懂中文，請用按鈕或打字/); learn(Object.assign({}, ...await books())); t.after(() => learn(null));
  const phone = { __yoga2App: 'android' }; assert.match(noLanguage(phone), /這支手機聽不懂英文/); assert.equal(tr(noLanguage(phone)), 'This phone can’t understand English speech. Use the buttons or type. To speak, choose Chinese at the top of the ⋯ menu.'); assert.match(tr(noLanguage({ __yoga2App: 'mac' })), /^This computer/); assert.match(tr(recognitionMessage('language-not-supported')), /^This browser/);
});
test('issue 2871: no trip to the settings, not tried again and again: the button says it, and Android names the reason', () => {
  const panel = read('src/coach/talk/voice-panel.js'), media = read('src/flow/default-media.js'); assert.match(panel, /micDenied=true;else[^\n]*\n\s*if\(inputCode==='language-not-supported'&&!deafTo\)/); assert.doesNotMatch(panel.match(/if\(inputCode==='not-allowed'[^)]*\)/)[0], /language/);
  assert.match(panel, /phase:deafTo\?'unsupported':voicePhase,deafTo/); assert.match(media, /const deaf=voice\.mediaStatus\.deafTo;if\(deaf\)\{voice\.notice\?\.\(deaf\);return;\}/); assert.equal(deviceLook({ wish: true, unsupported: true }), 'blocked');
  assert.match(read('android/app/src/main/java/io/github/wangchengyeh/yoga2/SpeechBridge.java'), /fail\(lang\.startsWith\("zh"\) \? "service-not-allowed" : "language-not-supported"\)/);
});
