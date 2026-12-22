// Issue 677, second review: the Android local speech opens the microphone through MicGate (plain Java, run here).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { javaTest } from './helpers/java.js';

test('issue 677: one recorder at a time, also when the last round lets go long after the limit', t => {
  const said = javaTest(t, 'MicGate'); if (said == null) return; // tests/helpers/java.js (#1787)
  assert.equal(said, 'ok');
  const keeper = readFileSync('android/app/src/main/java/io/github/wangchengyeh/yoga2/MicKeeper.java', 'utf8');
  assert.match(keeper, /if \(!MIC\.hold\(waitMs\)\) throw/); assert.match(keeper, /record\.release\(\); record = null;[\s\S]*?MIC\.letGo\(\);/, 'let go only after the recorder is released');
});
