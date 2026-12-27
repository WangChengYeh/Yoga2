// English in the phone and computer apps, outside the page: what the system asks with, the menu bar, the apps' own questions, the voice (docs/MODULES.md 「語言」).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SHELLS, shellTexts } from '../scripts/english-check.mjs';
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), HAN = /[\u3400-\u9fff]/;
const strings = f => Object.fromEntries([...read(f).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/^"(\w+)" = "([^"]*)";$/gm)].map(m => [m[1], m[2]]));

test('issue 2835: everything iOS and macOS ask with has its English, and an app that promises less in English than in Chinese does not ship', () => {
  const project = read('ios/Yoga2.xcodeproj/project.pbxproj'), asked = { ios: Object.fromEntries([...project.matchAll(/INFOPLIST_KEY_(NS\w+UsageDescription) = "([^"]+)";/g)].map(m => [m[1], m[2]])), mac: Object.fromEntries([...read('mac/Info.plist').matchAll(/<key>(NS\w+UsageDescription)<\/key><string>([^<]+)</g)].map(m => [m[1], m[2]])) };
  for (const [app, folder] of [['ios', 'ios/Yoga2'], ['mac', 'mac']]) {
    const en = strings(`${folder}/en.lproj/InfoPlist.strings`); assert.ok(Object.keys(asked[app]).length >= 4, app); assert.deepEqual(Object.keys(en).sort(), Object.keys(asked[app]).sort(), app);
    for (const [key, zh] of Object.entries(asked[app])) { assert.ok(!HAN.test(en[key]), en[key]); if (/同意後/.test(zh)) assert.match(en[key], /only after you turn on “Let an AI operate the app” yourself and agree/, `${app} ${key}`); if (/手機上處理|Mac 上處理/.test(zh)) assert.match(en[key], /processed on (?:your phone|this Mac)/); }
    for (const zh of ['zh-Hant', 'zh-Hans']) assert.deepEqual(Object.keys(strings(`${folder}/${zh}.lproj/InfoPlist.strings`)), ['CFBundleDisplayName'], 'the Chinese is the one in Info.plist, written once');
  }
  assert.match(project, /developmentRegion = en;/); for (const l of ['en', '"zh-Hant"', '"zh-Hans"']) assert.match(project, new RegExp(`knownRegions = \\([^)]*\\n\\s*${l},`)); assert.equal(project.match(/InfoPlist\.strings in Resources \*\//g).length, 2);
  assert.match(read('mac/Info.plist'), /CFBundleDevelopmentRegion<\/key><string>en</); assert.match(read('mac/build.sh'), /cp -R en\.lproj zh-Hant\.lproj zh-Hans\.lproj/);
});

test('issue 2835: in the apps\' own windows every Chinese word has its English beside it', () => {
  for (const f of ['ios/Yoga2/PracticeView.swift', 'mac/Yoga2/main.swift', 'windows/Yoga2/MainForm.cs']) {
    const bare = read(f).split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n').replace(/(?:inEnglish|Say)\("(?:[^"\\]|\\.)*", "(?:[^"\\]|\\.)*"\)/g, m => { assert.ok(!HAN.test(m.split('", "')[0]), m); return ''; });
    assert.deepEqual(shellTexts(bare).map(t => t.text), [], f);
  }
  assert.match(read('windows/Yoga2/MainForm.cs'), /ExecuteScriptAsync\("document\.documentElement\.lang"\)/); assert.ok(SHELLS.some(f => /NativeLLM\.kt/.test(f)) && SHELLS.some(f => /RemoteBridge\.cs/.test(f)), 'the rest goes to the page: tests/english.test.js');
});

test('issue 2835: the apps speak and listen in the page\'s language: no Chinese voice or model for English', () => {
  const tts = read('android/app/src/main/java/io/github/wangchengyeh/yoga2/TtsBridge.java'), speech = read('android/app/src/main/java/io/github/wangchengyeh/yoga2/SpeechBridge.java');
  assert.match(tts, /setLanguage\(new Locale\(said\.getLanguage\(\)\)\)/); assert.match(speech, /lang\.startsWith\("zh"\) && LocalSpeech\.available/); assert.match(speech, /!lang\.equals\(this\.lang\)\) onDeviceUnsupported = false/);
  assert.match(read('android/app/src/main/assets/llm-shim.js'), /lang === 'en' \? \{ english: true \}/); assert.match(read('mac/Yoga2/SystemLLM.swift'), /english \? "en_US" : "zh_TW"/); assert.match(read('mac/Yoga2/NativeLLM.swift'), /SystemLLM\.english = msg\["english"\] as\? Bool == true/);
});

test('issue 2846: 「讓 AI 操作」 has one English name, on the screen, in what the phone asks and in the privacy policy (RULES 23)', () => {
  const said = ['src/devices/language/en/page.js', 'src/devices/language/en/devices.js', 'src/devices/language/en/remote.js', 'ios/Yoga2/en.lproj/InfoPlist.strings', 'mac/en.lproj/InfoPlist.strings', 'windows/Yoga2/MainForm.cs', 'privacy.html', 'support.html', 'docs/STORE_IOS.md', 'docs/STORE_ANDROID.md'];
  for (const f of said) { const text = read(f); assert.match(text, /Let an AI operate the app/, f); assert.doesNotMatch(text, /AI (?:in the cloud |in this browser )?controls? (?:the|this) (?:app|page)|can control the (?:app|page)/, f); }
});

test('issue 2856: every app tells the page its device\'s languages before the page\'s first script; on iPhone and Mac the one its permission questions are in', () => {
  assert.match(read('mac/Yoga2/AppGuard.swift'), /var languagesScript: String \{ "window\.__yoga2Languages=\['\\\(inEnglish\("en", "zh"\)\)'\];" \}/);
  for (const f of ['ios/Yoga2/PracticeView.swift', 'mac/Yoga2/main.swift']) { assert.match(read(f), /let flags = .*languagesScript/, f); assert.match(read(f), /WKUserScript\(source: flags [^)]*\)?.*injectionTime: \.atDocumentStart/, f); }
  assert.match(read('windows/Yoga2/MainForm.cs'), /window\.__yoga2Languages=\{JsonSerializer\.Serialize\(global::Windows\.System\.UserProfile\.GlobalizationPreferences\.Languages\)\}/);
  assert.match(read('android/app/src/main/java/io/github/wangchengyeh/yoga2/MainActivity.java'), /flags \+= "window\.__yoga2Languages='" \+ android\.content\.res\.Resources\.getSystem\(\)\.getConfiguration\(\)\.getLocales\(\)\.toLanguageTags\(\) \+ "'\.split\(','\);";/);
  assert.match(read('src/index.html'), /window\.__yoga2Languages\|\|navigator\.languages/);
});
