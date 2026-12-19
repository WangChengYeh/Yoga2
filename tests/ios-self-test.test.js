// The iPhone app's self-test (ios/Yoga2/SelfTest.swift), run on the person's phone by ios/device-test.sh: it must never wait for ever.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('2026-12-20 (the person\'s phone went dark, the run stood still at a snapshot for 10 minutes): the screen stays on, every step has a time', async () => {
  const swift = await readFile('ios/Yoga2/SelfTest.swift', 'utf8');
  assert.match(swift, /UIApplication\.shared\.isIdleTimerDisabled = true/, 'the screen stays on while it runs');
  assert.match(swift, /defer \{ UIApplication\.shared\.isIdleTimerDisabled = idle \}/, 'and as it was after');
  assert.match(swift, /within\(15, \{ try\? await self\.webView\.takeSnapshot/, 'a snapshot: 15 s at most');
  assert.match(swift, /func js\(_ code: String, seconds: Double = \d+\) async -> Any\? \{\s*await within\(seconds/, 'a call into the page: limited too');
  assert.equal((swift.match(/webView\.(takeSnapshot|callAsyncJavaScript)\(/g) || []).length, 2, 'no other way into the page');
});
