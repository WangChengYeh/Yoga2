import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Issue 1572: one store name everywhere (Yoga Avatar 3D City); only the label under the icon is short (Yoga 3D City).
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
test('issue 1572: the store name is Yoga Avatar 3D City in README, the store pages and the privacy policy', () => {
  for (const f of ['README.md', 'docs/STORE_IOS.md', 'privacy.html']) assert.match(read(f), /Yoga Avatar 3D City/, f);
  assert.doesNotMatch(read('README.md'), /App Store[^\n]{0,20}「?\*{0,2}Yoga 3D City/, 'README calls the App Store app by the icon label');
  assert.match(read('ios/Yoga2.xcodeproj/project.pbxproj'), /CFBundleDisplayName = "Yoga 3D City"/, 'the icon label stays short');
});
