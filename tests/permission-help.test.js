// #1588 「權限被拒後沒有回頭的路」: where each kind of app turns a permission back on, and the way there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { whereToAllow, openSettings, canOpenSettings } from '../src/devices/platform/permission-help.js';

test('each kind of app says its own way back, never 「在瀏覽器」 in an app', () => {
  for (const app of ['ios', 'android', 'mac', 'windows']) { const t = whereToAllow('相機', { __yoga2App: app }); assert.doesNotMatch(t, /瀏覽器/, app); assert.match(t, /設定/, app); }
  assert.match(whereToAllow('相機', { __yoga2App: 'ios' }), /設定 > Yoga 3D City/);
  assert.match(whereToAllow('麥克風', {}), /瀏覽器/);
});

test('the iPhone and Android apps open their settings page; elsewhere nothing opens', () => {
  const sent = [], ios = { __yoga2App: 'ios', webkit: { messageHandlers: { yoga2OpenSettings: { postMessage: (v) => sent.push(v) } } } };
  assert.equal(canOpenSettings(ios), true); assert.equal(openSettings(ios), true); assert.deepEqual(sent, [1]);
  const opened = [], android = { __yoga2App: 'android', Yoga2SettingsNative: { open: () => { opened.push(1); return true; } } };
  assert.equal(canOpenSettings(android), true); assert.equal(openSettings(android), true); assert.equal(opened.length, 1);
  for (const w of [{}, { __yoga2App: 'mac' }, { __yoga2App: 'ios' }]) { assert.equal(canOpenSettings(w), false); assert.equal(openSettings(w), false); }
});

test('a refused button is not pressed and says so; tapped in an app it opens the settings', () => {
  const media = readFileSync(new URL('../src/flow/default-media.js', import.meta.url), 'utf8');
  assert.match(media, /aria-pressed',String\(look==='on'\)/); assert.match(media, /（未取得權限）/); assert.match(media, /refusedTap\('camera-toggle'\)/);
  const swift = readFileSync(new URL('../ios/Yoga2/PracticeView.swift', import.meta.url), 'utf8'); assert.match(swift, /openSettingsURLString/); assert.match(swift, /static let handlerName = "yoga2OpenSettings"/);
  const java = readFileSync(new URL('../android/app/src/main/java/io/github/wangchengyeh/yoga2/MainActivity.java', import.meta.url), 'utf8'); assert.match(java, /new SettingsBridge\(this\), "Yoga2SettingsNative"/);
});
