// The store checklist's P1 items (2026-12-21).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadLitert } from '../src/devices/ai/litert-web.js';

// #1579: an app runs only its own code; the web page may take the library from the CDN.
test('in an app the AI library never comes from the CDN', async () => {
  const entry = { file: 'x.litertlm', url: 'https://example.test/x', bytes: 1 };
  await assert.rejects(loadLitert(entry, { app: 'ios', base: 'http://127.0.0.1:1/missing/' }), (e) => e.code === 'SDK_NOT_IN_APP');
  const runner = readFileSync(new URL('../src/devices/ai/runner.js', import.meta.url), 'utf8'); assert.match(runner, /type:'load',\.\.\.\(globalThis\.window\?\.__yoga2App\?\{app:globalThis\.window\.__yoga2App\}:\{\}\)/);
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
