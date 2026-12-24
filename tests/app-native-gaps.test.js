// The second look at the apps' native code: what one app did and its neighbours did not. The Swift and C# cannot run here, so
// these read the text; what to try on the devices is in docs/BUILD-TEST.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { ANDROID_JAVA } from './helpers/java.js';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const code = f => read(f).split('\n').filter(l => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
const between = (s, a, b) => { const i = s.indexOf(a); assert.ok(i >= 0, a); const j = s.indexOf(b, i); assert.ok(j > i, b); return s.slice(i, j); };

test('issue 1887: the iPhone app may add a photo to the album (「儲存影像」 in the share sheet closed the app)', () => {
  const said = read('ios/Yoga2.xcodeproj/project.pbxproj').match(/INFOPLIST_KEY_NSPhotoLibraryAddUsageDescription = "([^"]+)";/g) || [];
  assert.equal(said.length, 2, 'Debug and Release'); assert.match(said[0], /相簿/); assert.equal(said[0], said[1]);
});

test('issue 1888: the Mac app saves the file a page link asks to download, instead of opening it over the app', () => {
  const policy = between(code('mac/Yoga2/main.swift'), 'decidePolicyFor action: WKNavigationAction', 'createWebViewWith');
  assert.match(policy, /AppGuard\.stays\(url, site: siteURL\) \{ return decisionHandler\(action\.shouldPerformDownload \? \.download : \.allow\) \}/);
});

test('issue 1888: the Mac ends a round with no words after 12 s and when the sound device changes, as the iPhone does', () => {
  for (const app of ['mac', 'ios']) {
    const swift = code(`${app}/Yoga2/SpeechBridge.swift`);
    assert.match(swift, /silence = Timer\.scheduledTimer\(withTimeInterval: 12, repeats: false\)[\s\S]{0,300}self\.finish\(final: false, error: "no-speech"\)/, app);
    const changed = swift.slice(swift.indexOf('.AVAudioEngineConfigurationChange'));
    assert.match(changed.slice(0, 600), /!self\.engine\.isRunning[\s\S]*self\.finish\(final: true\)/, app);
    assert.match(swift, new RegExp(`_ = ${app === 'mac' ? 'deviceObserver' : 'audioObservers'}`), `${app}: the notification is watched`);
  }
  assert.match(between(code('mac/Yoga2/SpeechBridge.swift'), 'private func begin(lang', 'let input = engine.inputNode'), /engine = AVAudioEngine\(\)/, 'each round reads the device there now');
});

test('issue 1504: the iPhone voice log counts, it does not quote', () => {
  const notes = code('ios/Yoga2/SpeechBridge.swift').match(/note\("(?:[^"\\]|\\.)*"\)/g);
  assert.ok(notes.length > 10);
  assert.deepEqual(notes.filter(n => /\\\((text|lastText|utterance\.speechString)\)/.test(n)), []);
});

test('issue 1890: the Windows app counts a model still coming down as here, as the other apps do', () => {
  const present = between(code('windows/Yoga2/NativeLLM.cs'), '["present"]', '["failed"]');
  assert.match(present, /EndsWith\("\.part"\) \? n\[\.\.\^5\]/); assert.match(present, /EndsWith\("\.litertlm"\)\)\.Distinct\(\)/);
});

test('issue 1889: nothing in the Android code needs Android 13 without asking for it (the app runs from Android 12)', () => {
  assert.match(read('android/app/build.gradle'), /minSdk 31\b/);
  const dir = new URL(`../${ANDROID_JAVA}`, import.meta.url);
  const tooNew = /\.(readAllBytes|readNBytes|transferTo|isBlank|strip|stripLeading|stripTrailing|lines|repeat|formatted|removeFirst|removeLast|getFirst|getLast)\(|\bFiles\.(readString|writeString)\(|\.toList\(\)|Math\.clamp\(/;
  for (const f of readdirSync(dir)) {
    const hits = code(ANDROID_JAVA + f).split('\n').filter(l => tooNew.test(l));
    assert.deepEqual(hits, [], f);
  }
});
