// The iPhone and Android packages copy the web files with links resolved (2026-12-13: the v0.17.1
// iPhone install failed, "Invalid symlink: …/web/models/pose_landmarker_lite.task", a model kept
// in a cache and linked into public/models).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, chmodSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

for (const file of ['ios/package.sh', 'android/package.sh']) {
  test(`${file} copies the web files with links resolved`, () => {
    const s = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    assert.match(s, /cp -RL dist\/\. "\$WEB\/"/);
    assert.doesNotMatch(s, /cp -R dist\/\. "\$WEB\/"/);
  });
}

test('the iPhone app carries the App Store privacy manifest and the encryption answer', () => {
  const project = readFileSync(new URL('../ios/Yoga2.xcodeproj/project.pbxproj', import.meta.url), 'utf8');
  assert.equal(project.match(/PrivacyInfo\.xcprivacy in Resources/g)?.length, 2);
  assert.equal(project.match(/INFOPLIST_KEY_ITSAppUsesNonExemptEncryption = NO;/g)?.length, 2);
  const manifest = readFileSync(new URL('../ios/Yoga2/PrivacyInfo.xcprivacy', import.meta.url), 'utf8');
  assert.match(manifest, /<key>NSPrivacyTracking<\/key>\s*<false\/>/);
  // A system call that needs a reason and has none: App Store Connect refuses the file.
  for (const [api, reason] of [['UserDefaults', 'CA92.1'], ['DiskSpace', 'E174.1'], ['FileTimestamp', 'C617.1'], ['SystemBootTime', '35F9.1']]) assert.match(manifest, new RegExp(`NSPrivacyAccessedAPICategory${api}</string>[^]*?${reason}`));
  assert.match(readFileSync(new URL('../ios/ExportOptions.plist', import.meta.url), 'utf8'), /app-store-connect/);
});

test('the store privacy policy page says what leaves the phone and how to reach us', () => {
  const page = readFileSync(new URL('../privacy.html', import.meta.url), 'utf8');
  for (const words of ['相機畫面', '回報問題', '公開', 'mailto:', 'Privacy Policy']) assert.ok(page.includes(words), words);
});

test('issue 415: a failed pointer capture (Safari NotFoundError) does not throw out of pointerdown', async () => {
  const { guardPointerCapture } = await import('../src/devices/display/scene.js');
  const el = { setPointerCapture() { const e = new Error('The object can not be found here.'); e.name = 'NotFoundError'; throw e; } };
  guardPointerCapture(el); assert.doesNotThrow(() => el.setPointerCapture(7));
});

test('issue 429: the show-drag self-test waits up to a second for the camera, not three frames', () => {
  const s = readFileSync(new URL('../src/flow/play-levels.js', import.meta.url), 'utf8');
  assert.match(s, /for \(let n = 0; n < 60 && camera\.position\.distanceTo\(before\) <= \.2; n\+\+\) await frames\(1\);/);
});

test('issue 842: a later Android version has a larger version code', async () => {
  const { readFileSync } = await import('node:fs'), formula = readFileSync('android/app/build.gradle', 'utf8').match(/versionCode (parts\[0\].*)/)[1];
  const code = v => new Function('parts', `return ${formula}`)(v.split('.').map(Number)), order = ['0.17.89', '0.17.116', '0.17.117', '0.18.0', '0.18.7', '0.18.999', '0.19.0', '1.0.0', '1.0.1'].map(code);
  assert.deepEqual(order, [...order].sort((a, b) => a - b)); assert.equal(new Set(order).size, order.length);
  assert.ok(code('0.18.7') > 1817, 'larger than any sent out with the old count'); assert.ok(code('2099.0.0') <= 2100000000, 'Google Play\'s limit');
});

const text = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
test('issue 2399: every app is packed without the web page\'s AI, which none of them loads', () => {
  for (const file of ['ios/package.sh', 'android/package.sh', 'mac/package.sh', 'windows/package.sh', 'windows/package.ps1']) assert.match(text(file), /(?:rm -rf|Remove-Item)[^\n]*web(?:\/|")?[^\n]*vendor\/litert-lm\/wasm|rm -rf "\$WEB\/vendor\/litert-lm\/wasm"/i, file);
});
test('issue 2399: mac/sign.sh signs a packed app, its library first and by the same identity; one not packed stops it', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mac-sign-')), at = (...p) => join(dir, ...p), app = at('mac/build/Yoga2.app/Contents');
  mkdirSync(at('bin')); mkdirSync(join(app, 'Frameworks'), { recursive: true }); writeFileSync(join(app, 'Frameworks/libA.dylib'), ''); writeFileSync(at('package.json'), '{ "version": "1.2.3" }'); writeFileSync(at('mac/sign.sh'), text('mac/sign.sh'));
  for (const tool of ['codesign', 'xcrun', 'ditto', 'spctl']) { writeFileSync(at('bin', tool), `#!/bin/sh\necho ${tool} "$@" >> "${at('log')}"\n`); chmodSync(at('bin', tool), 0o755); }
  const run = () => spawnSync('sh', [at('mac/sign.sh'), 'developer-id'], { env: { PATH: `${at('bin')}:/usr/bin:/bin`, MAC_SIGN_ID: 'Me', MAC_NOTARY_PROFILE: 'p' }, encoding: 'utf8' });
  assert.notEqual(run().status, 0, 'not packed');
  mkdirSync(join(app, 'Resources/web'), { recursive: true }); writeFileSync(join(app, 'Resources/web/index.html'), ''); const done = run(); assert.equal(done.status, 0, done.stderr);
  const signed = readFileSync(at('log'), 'utf8').split('\n').filter(l => /^codesign .*--sign Me/.test(l)); assert.equal(signed.length, 2); assert.match(signed[0], /libA\.dylib$/); assert.match(signed[1], /entitlements.*Yoga2\.app$/);
  assert.match(text('mac/Info.plist'), /<key>CFBundleVersion<\/key><string>VERSION<\/string>/); rmSync(dir, { recursive: true });
});
test('issue 2411: Windows downloads only what the app\'s own list has; the iPhone\'s switch off ends the answer under way', () => {
  const win = text('windows/Yoga2/NativeLLM.cs').split('Task<(string, string)> Download(')[1].split('static long Size')[0]; assert.match(win, /Packed\.Value\.TryGetValue/); assert.doesNotMatch(win, /c\["(?:url|bytes|sha256)"\]/);
  assert.match(text('windows/Yoga2/Yoga2.csproj'), /llm-models\.json" LogicalName="llm-models\.json"/);
  const stop = /private func stop\(\) \{[\s\S]*?\n    \}/.exec(text('ios/Yoga2/RemoteServer.swift'))[0]; assert.match(stop, /live\.values\.forEach \{ \$0\.cancel\(\) \}/);
});
