// #2860: a spoken command is done on phones with Google's recognizer: the app says when the sentence is over (SentenceEnd, plain Java, run here).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { javaTest } from './helpers/java.js';

test('issue 2860: a sentence the recognizer does not end is ended by the app, and its words are not lost', t => {
  const sb = readFileSync('android/app/src/main/java/io/github/wangchengyeh/yoga2/SpeechBridge.java', 'utf8');
  assert.match(sb, /onPartialResults[^\n]*if \(ownMic\) \{ sentence\.words\(/, 'new words are written down with their time');
  assert.match(sb, /case TELL:[^\n]*pumping = false;/, 'the end of its sound'); assert.match(sb, /case TAKE:[^\n]*finish\(true, null\)/);
  assert.match(sb, /\(silent \|\| sentence\.told\(\)\) && !lastText\.isEmpty\(\)\) finish\(true, null\)/, 'an error after that does not lose the words');
  assert.match(sb, /private void teardown\(\) \{\n\s*main\.removeCallbacks\(sentenceLook\); sentence\.reset\(\);/, 'a round that is over leaves no clock running');
  const said = javaTest(t, 'SentenceEnd'); if (said == null) return; // tests/helpers/java.js (#1787)
  assert.equal(said, 'ok');
});
