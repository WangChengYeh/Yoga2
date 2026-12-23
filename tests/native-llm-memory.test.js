// Issue 1604: Android's NativeLLM.kt had no test. What it remembers about its models (ModelMemory, plain Java) runs here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { javaTest } from './helpers/java.js';

test('issue 1604: Android model memory — failures forgotten on update, the choice kept per version, models coming down count, safe names', t => {
  const kt = readFileSync('android/app/src/main/java/io/github/wangchengyeh/yoga2/NativeLLM.kt', 'utf8');
  for (const use of ['ModelMemory.present(', 'ModelMemory.remembered(', 'ModelMemory.failedFor(', 'ModelMemory.failedKey(', 'ModelMemory.safeName(']) assert.ok(kt.includes(use), use);
  const said = javaTest(t, 'ModelMemory'); if (said == null) return; // tests/helpers/java.js (#1787)
  assert.equal(said, 'ok');
});

test('issue 1986: a load cut short by a force stop is not counted against the model; the app asks Android how it ended', () => {
  const kt = readFileSync('android/app/src/main/java/io/github/wangchengyeh/yoga2/NativeLLM.kt', 'utf8');
  const start = kt.slice(kt.indexOf('  init {'), kt.indexOf('  @Synchronized private fun nanoModel()'));
  assert.match(start, /ModelMemory\.countsAgainstModel\(reason\)/); assert.match(start, /if \(counts\) markFailed\(it\)/);
  assert.match(start, /getHistoricalProcessExitReasons/); assert.equal(start.match(/markFailed\(/g).length, 1, 'no other way to mark it at the start');
  assert.match(kt, /putString\("trying", key\)\.putLong\("tryingAt"/); // an older end of the app is not taken for this one
});
