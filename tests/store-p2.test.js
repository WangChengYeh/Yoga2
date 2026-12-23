// Store review items, second batch: #1581 (Android asks for nothing at the start), #1575 (not medical advice on the screen).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('issue 1581 Android asks for the camera and microphone only when the page needs them, never at the start', () => {
  const java = readFileSync(new URL('../android/app/src/main/java/io/github/wangchengyeh/yoga2/MainActivity.java', import.meta.url), 'utf8');
  const onCreate = java.slice(java.indexOf('void onCreate'), java.indexOf('webView.loadUrl'));
  assert.doesNotMatch(onCreate.replace(/public void onPermissionRequest[\s\S]*?\n {12}\}/, ''), /requestPermissions\(/);
  assert.match(java, /onPermissionRequest/);   // what it asks for runs for real in tests/android-decisions.test.js (PagePermission, #1751)
});

test('issue 1575 the lesson panel says it is not medical advice before a lesson starts', async () => {
  const { SAFETY_LINE } = await import('../src/coach/lesson/panel.js');
  assert.match(SAFETY_LINE, /不是醫療建議/);
  assert.match(readFileSync(new URL('../src/coach/lesson/panel.js', import.meta.url), 'utf8'), /initial \? `[^`]*\$\{SAFETY_LINE\}`/);
});

test('issue 1575 the full screen (the app\'s only screen) shows the safety line on the bottom bar before a lesson starts', async () => {
  const { SAFETY_LINE } = await import('../src/devices/bars/hint.js');
  const hint = readFileSync(new URL('../src/devices/bars/hint.js', import.meta.url), 'utf8');
  assert.match(hint, /!playing\?\(frame\.index>0\|\|frame\.localTime>0\?'準備好時按繼續，跟著教練練習。':SAFETY_LINE\)/);
  assert.match(SAFETY_LINE, /不是醫療建議/);
});

test('issue 1886: the safety line says who should ask a doctor first, in the two lines a phone has for it', async () => {
  const { SAFETY_LINE } = await import('../src/devices/bars/hint.js');
  for (const who of ['孕期', '高血壓', '青光眼', '受傷', '手術']) assert.ok(SAFETY_LINE.includes(who), who);
  assert.match(SAFETY_LINE, /先問醫生/); assert.match(SAFETY_LINE, /不適就停/);
  // 13 px in a 360 px wide phone's bar: 23 characters a line; more was cut off, and the end is 「不是醫療建議」.
  assert.ok([...SAFETY_LINE].length <= 46, `${[...SAFETY_LINE].length} characters`);
});
