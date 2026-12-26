import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// One name everywhere: Yoga 3D City, in the stores and under the icon alike (the person, 2026-12-24: 「Yoga 3D city」; #1572).
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const SHOWN = ['README.md', 'docs/STORE_IOS.md', 'docs/STORE_ANDROID.md', 'privacy.html', 'support.html', 'index.html', 'src/index.html',
  'mac/Info.plist', 'mac/Yoga2/main.swift', 'windows/msix/AppxManifest.xml', 'windows/Yoga2/MainForm.cs', 'store/android/feature.svg', 'src/flow/photo.js', 'src/devices/platform/permission-help.js'];
test('issue 1572: the store name is Yoga 3D City in README, the store pages, the privacy and support pages and every app', () => {
  for (const f of ['README.md', 'docs/STORE_IOS.md', 'docs/STORE_ANDROID.md', 'privacy.html', 'support.html']) assert.match(read(f), /Yoga 3D City/, f);
  for (const f of SHOWN) assert.doesNotMatch(read(f), /Yoga Avatar 3D City/, `${f} still uses the old name`);
  assert.match(read('ios/Yoga2.xcodeproj/project.pbxproj'), /CFBundleDisplayName = "Yoga 3D City"/, 'the icon label');
});
