// Issue 1667: one reading of "is it an iPhone or iPad" (devices/platform); save-file's copy missed the iPad passing as a Mac.
import test from 'node:test';
import assert from 'node:assert/strict';
import { isIOS, isPhone } from '../src/devices/platform/index.js';
import { iosWeb } from '../src/devices/ai/context-settings.js';

const win = (userAgent, maxTouchPoints = 0, app) => ({ navigator: { userAgent, maxTouchPoints }, __yoga2App: app, location: { origin: 'https://example.org' } });
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15', IPAD_AS_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; PJZ110) AppleWebKit/537.36 Chrome/159.0 Mobile Safari/537.36';

test('issue 1667: an iPhone, and an iPad passing as a Mac, are iOS; a Mac, Android and Windows are not', () => {
  assert.equal(isIOS(win(IPHONE)), true);
  assert.equal(isIOS(win(IPAD_AS_MAC, 5)), true, 'iPadOS desktop Safari: Macintosh with a touch screen');
  assert.equal(isIOS(win(IPAD_AS_MAC, 0)), false, 'a Mac');
  assert.equal(isIOS(win(ANDROID, 5)), false);
  assert.equal(isIOS(undefined), false);
});

test('issue 1667: a phone or tablet is iOS or Android — the iPad passing as a Mac too (save-file shares the photo there)', () => {
  assert.equal(isPhone(win(ANDROID, 5)), true);
  assert.equal(isPhone(win(IPAD_AS_MAC, 5)), true);
  assert.equal(isPhone(win('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')), false);
});

test('issue 1667: the AI\'s iPhone-web-page size reads the same check, and not inside the iPhone app', () => {
  assert.equal(iosWeb(win(IPAD_AS_MAC, 5)), true);
  assert.equal(iosWeb(win(IPHONE, 5, 'ios')), false);
  assert.equal(iosWeb(win(ANDROID, 5)), false);
});
