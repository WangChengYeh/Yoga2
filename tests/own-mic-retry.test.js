// #1670 (4), #1627: the Android fallback to the recognizer's own microphone is tried again (OwnMicRetry, plain Java, run here).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { javaTest } from './helpers/java.js';

test('issue 1670 (4): one refusal of the app sound lasts a few rounds, then the app tries again', t => {
  const sb = readFileSync('android/app/src/main/java/io/github/wangchengyeh/yoga2/SpeechBridge.java', 'utf8');
  assert.doesNotMatch(sb, /ownMicRefused/);
  assert.equal(sb.match(/ownMicRetry\.refused\(\)/g)?.length, 2, 'both refusals (4 s guard, error before ready) count');
  assert.match(sb, /SDK_INT >= 33 && ownMicRetry\.tryOwn\(\) && openMicrophone\(\)/);
  assert.match(sb, /void pause\(\) \{[^}]*ownMicRetry\.reset\(\)/);
  assert.match(sb, /if \(ownMic && !lastText\.isEmpty\(\)\) ownMicRetry\.worked\(\)/);
  assert.match(sb, /ERROR_SERVER_DISCONNECTED \|\| error == SpeechRecognizer\.ERROR_RECOGNIZER_BUSY\) && ownMicRetry\.onceMore\(\)\) \{\s+teardown\(\); main\.postDelayed[^\n]*start\(id, lang\)[^\n]*return;[\s\S]*would not read the app's sound: once/, 'issue 2893: a service that is gone or busy refused nothing'); assert.match(sb, /ownMicRetry\.ready\(\); begun/);
  const said = javaTest(t, 'OwnMicRetry'); if (said == null) return; // tests/helpers/java.js (#1787)
  assert.equal(said, 'ok');
});
