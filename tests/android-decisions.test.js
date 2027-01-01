// Issue 1751: Android decisions that were only read as text now run, as plain Java (like tests/call-mode.test.js):
// the page's camera and microphone (PagePermission, #1581), the own-microphone sums (MicSound, #1627 #1628) and the
// Chinese voice (VoicePick, #1631). The Android names and numbers they copy are checked against the SDK when one is installed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JAVA_HOME } from './helpers/java.js'; // one JDK path for every Java test (#1787)

const home = JAVA_HOME;
const dir = 'android/app/src/main/java/io/github/wangchengyeh/yoga2';
const java = name => readFileSync(join(dir, `${name}.java`), 'utf8');

const classes = [['PagePermission', '1581'], ['MicSound', '1627 #1628'], ['VoicePick', '1631']];
let built = null;   // one javac for all three (each start of the JDK costs about a second)
const build = () => built ??= (() => {
  const out = mkdtempSync(join(tmpdir(), 'android-decisions-'));
  execFileSync(join(home, 'bin/javac'), ['-d', out, ...classes.flatMap(([name]) => [join(dir, `${name}.java`), `tests/java/${name}Test.java`])]);
  return out;
})();

for (const [name, issues] of classes) {
  test(`issue 1751 #${issues}: ${name} runs for real`, t => {
    if (!existsSync(join(home, 'bin/javac'))) { t.skip('no JDK'); return; }
    assert.equal(execFileSync(join(home, 'bin/java'), ['-cp', build(), `io.github.wangchengyeh.yoga2.${name}Test`]).toString().trim(), 'ok');
  });
}

test('issue 1751: the Android names and numbers copied into them are the SDK\'s', t => {
  const sdk = process.env.ANDROID_HOME || join(process.env.HOME || '', 'Library/Android/sdk');
  const platforms = existsSync(join(sdk, 'platforms')) ? readdirSync(join(sdk, 'platforms')).sort() : [];
  if (!platforms.length || !existsSync(join(home, 'bin/javap'))) { t.skip('no Android SDK'); return; }
  const jar = join(sdk, 'platforms', platforms.at(-1), 'android.jar');
  const names = ['android.webkit.PermissionRequest', 'android.Manifest$permission', 'android.content.pm.PackageManager', 'android.speech.tts.TextToSpeech'];
  // One javap for all four classes, split by class.
  const all = execFileSync(join(home, 'bin/javap'), ['-cp', jar, '-constants', ...names]).toString().split(/^(?=Compiled from|public .*class )/m);
  const api = cls => all.find(part => part.includes(` ${cls} {`)) || '';
  const sdkValue = (cls, field) => api(cls).match(new RegExp(`\\b${field} = ([^;]+);`))?.[1];
  const ours = (name, field) => java(name).match(new RegExp(`\\b${field} = ([^,;]+)[,;]`))?.[1];
  for (const [mine, cls, theirs] of [
    [['PagePermission', 'VIDEO'], 'android.webkit.PermissionRequest', 'RESOURCE_VIDEO_CAPTURE'],
    [['PagePermission', 'AUDIO'], 'android.webkit.PermissionRequest', 'RESOURCE_AUDIO_CAPTURE'],
    [['PagePermission', 'CAMERA'], 'android.Manifest$permission', 'CAMERA'],
    [['PagePermission', 'RECORD_AUDIO'], 'android.Manifest$permission', 'RECORD_AUDIO'],
    [['PagePermission', 'GRANTED'], 'android.content.pm.PackageManager', 'PERMISSION_GRANTED'],
    [['VoicePick', 'LANG_AVAILABLE'], 'android.speech.tts.TextToSpeech', 'LANG_AVAILABLE'],
  ]) {
    const a = ours(...mine), b = sdkValue(cls, theirs);
    assert.ok(a && a === b, `${mine.join('.')} ${a} is ${cls}.${theirs} ${b}`);
  }
  // The test's own TextToSpeech answers too.
  const tts = api('android.speech.tts.TextToSpeech');
  for (const [n, v] of [['LANG_COUNTRY_VAR_AVAILABLE', '2'], ['LANG_COUNTRY_AVAILABLE', '1'], ['LANG_MISSING_DATA', '-1'], ['LANG_NOT_SUPPORTED', '-2']])
    assert.match(tts, new RegExp(`${n} = ${v};`));
});

test('issue 1751: MainActivity, SpeechBridge and TtsBridge ask them (the wiring; the Android calls run in the phone tests)', () => {
  const main = java('MainActivity');
  assert.match(main, /PagePermission\.fromApp\(ORIGIN,/); assert.match(main, /PagePermission\.need\(request\.getResources\(\), hasCamera\(\), hasMicrophone\(\), refused\(\)\)/);
  assert.match(main, /PagePermission\.grant\(request\.getResources\(\), hasCamera\(\), hasMicrophone\(\)\)/); assert.match(main, /PagePermission\.refusedIn\(asked, results, refused\)/);
  const sb = java('SpeechBridge');
  assert.match(sb, /peak = MicSound\.loudest\(buffer, n, peak\)/); assert.match(sb, /if \(MicSound\.readEnough\(taken\)\) \{[^}]*return; \}/);
  const tts = java('TtsBridge');
  assert.match(tts, /VoicePick\.chinese\(/); assert.match(tts, /VoicePick\.others\(all, tts\.getDefaultEngine\(\)\)/); assert.match(tts, /VoicePick\.speakError\(asked,/);
});
