// The store checklist's P1 items (2026-12-21).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadLitert } from '../src/devices/ai/litert-web.js';

// #1579: an app runs only its own code; the web page may take the library from the CDN.
test('in an app the AI library never comes from the CDN', async () => {
  const entry = { file: 'x.litertlm', url: 'https://example.test/x', bytes: 1 };
  await assert.rejects(loadLitert(entry, { app: 'ios', base: 'http://127.0.0.1:1/missing/' }), (e) => e.code === 'SDK_NOT_IN_APP');
  const runner = readFileSync(new URL('../src/devices/ai/runner.js', import.meta.url), 'utf8'); assert.match(runner, /type:'load',\.\.\.\(appOf\(\)\?\{app:appOf\(\)\}:\{\}\)/);
  assert.match(readFileSync(new URL('../src/devices/ai/worker.js', import.meta.url), 'utf8'), /app:data\.app/);
});

// #1580: no AAB signed with the debug key is kept; a keystore that did not sign is an error.
test('Android: without the upload key no AAB is kept; with one asked for and not used the build fails', () => {
  const sh = readFileSync(new URL('../android/package.sh', import.meta.url), 'utf8');
  assert.match(sh, /\*"Android Debug"\*\|""\)\n\s*if \[ -n "\$YOGA2_KEYSTORE" \]; then echo "FAIL[^\n]*exit 1; fi\n\s*rm -f "\$AAB"/);
});

// #1574: a support page with an address and answers, no GitHub account needed; the store points to it.
test('the support page is there and the App Store support address is it', () => {
  const page = readFileSync(new URL('../support.html', import.meta.url), 'utf8');
  assert.match(page, /mailto:/); assert.match(page, /privacy\.html/); assert.match(page, /允許下載 AI 模型/);
  assert.match(readFileSync(new URL('../docs/STORE_IOS.md', import.meta.url), 'utf8'), /支援網址\*\*：<https:\/\/wangchengyeh\.github\.io\/Yoga2\/support\.html>/);
});

test('issue 1886: the privacy policy and the support page are in the app: the ⋯ menu\'s 關於與授權, opened as the other outside links are', () => {
  const page = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8'), at = page.indexOf('id="credits"'), about = page.slice(at, page.indexOf('</details>', at));
  for (const [file, doc] of [['privacy.html', 'STORE_IOS.md'], ['support.html', 'STORE_IOS.md'], ['privacy.html', 'STORE_ANDROID.md']]) {
    const url = `https://wangchengyeh.github.io/Yoga2/${file}`; // the public address: in an app the page itself comes from inside the app
    assert.ok(about.includes(`<a href="${url}" target="_blank" rel="noopener">`), file);
    assert.ok(readFileSync(new URL(`../docs/${doc}`, import.meta.url), 'utf8').includes(url), `${doc}: the store is given the same address`);
    readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
  }
});

test('issue 1659 the page says what 「回報問題」 sends, and when the camera and microphone are asked for, as they are', () => {
  const page = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
  const camera = /<p class="camera-privacy">([^<]+)</.exec(page)[1], voice = /<p class="voice-privacy">([^<]+)</.exec(page)[1];
  assert.match(camera, /「回報問題」會公開上傳日誌和按下那一刻的螢幕照，不含相機畫面/);
  assert.match(voice, /^第一次打開時會請你允許相機與麥克風；不允許的會關著，按那個按鈕才再問/);
  assert.doesNotMatch(page, /不含任何照片或截圖|進入頁面會嘗試啟用|預設嘗試啟用/);
});
