// The iPhone and Android packages copy the web files with links resolved (2026-12-13: the v0.17.1
// iPhone install failed, "Invalid symlink: …/web/models/pose_landmarker_lite.task", a model kept
// in a cache and linked into public/models).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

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

test('the app full test plays every sound quietly, none muted (some shows had no sound)', () => {
  const s = readFileSync(new URL('../scripts/release-test.mjs', import.meta.url), 'utf8');
  assert.match(s, /const TEST_VOLUME = 0\.15;/);
  assert.match(s, /this\.muted=false;this\.volume=V;/);
  assert.match(s, /AudioDestinationNode/);
  assert.match(s, /u\.volume=V;/);
  assert.doesNotMatch(s, /this\.muted=true/);
});

test('issue 842: a later Android version has a larger version code', async () => {
  const { readFileSync } = await import('node:fs'), formula = readFileSync('android/app/build.gradle', 'utf8').match(/versionCode (parts\[0\].*)/)[1];
  const code = v => new Function('parts', `return ${formula}`)(v.split('.').map(Number)), order = ['0.17.89', '0.17.116', '0.17.117', '0.18.0', '0.18.7', '0.18.999', '0.19.0', '1.0.0', '1.0.1'].map(code);
  assert.deepEqual(order, [...order].sort((a, b) => a - b)); assert.equal(new Set(order).size, order.length);
  assert.ok(code('0.18.7') > 1817, 'larger than any sent out with the old count'); assert.ok(code('2099.0.0') <= 2100000000, 'Google Play\'s limit');
});
