// #1588 「權限被拒後沒有回頭的路」: where each kind of app turns a permission back on, and the way there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { whereToAllow, whereToAllowSpeech, openSettings, canOpenSettings } from '../src/devices/platform/permission-help.js';
import { setupDefaultMedia } from '../src/flow/default-media.js';
import { recognitionMessage } from '../src/devices/mic/listener.js';
import { mediaWishStore } from '../src/devices/platform/media-wish.js';

test('each kind of app says its own way back, never 「在瀏覽器」 in an app', () => {
  for (const app of ['ios', 'android', 'mac', 'windows']) { const t = whereToAllow('相機', { __yoga2App: app }); assert.doesNotMatch(t, /瀏覽器/, app); assert.match(t, /設定/, app); }
  assert.match(whereToAllow('相機', { __yoga2App: 'ios' }), /設定 > Yoga 3D City/);
  assert.match(whereToAllow('麥克風', {}), /瀏覽器/);
});

test('issue 2150: speech recognition turned off names its own switch, not the microphone\'s', () => {
  const words = app => { const before = globalThis.window; globalThis.window = { __yoga2App: app }; try { return recognitionMessage('service-not-allowed'); } finally { globalThis.window = before; } };
  for (const [app, name] of [['ios', /「語音辨識」.*「啟用聽寫」/], ['mac', /語音辨識.*「聽寫」/], ['windows', /「線上語音辨識」/]]) { assert.match(words(app), name); assert.doesNotMatch(words(app), /麥克風/); }
  assert.equal(whereToAllowSpeech({}), ''); assert.match(words(''), /語音服務沒有被允許/);
  for (const f of ['ios', 'mac']) assert.match(readFileSync(new URL(`../${f}/Yoga2/SpeechBridge.swift`, import.meta.url), 'utf8'), /guard status == \.authorized else \{ return DispatchQueue\.main\.async \{ done\("service-not-allowed"\) \} \}/);
});

test('the iPhone and Android apps open their settings page; elsewhere nothing opens', () => {
  const sent = [], ios = { __yoga2App: 'ios', webkit: { messageHandlers: { yoga2OpenSettings: { postMessage: (v) => sent.push(v) } } } };
  assert.equal(canOpenSettings(ios), true); assert.equal(openSettings(ios), true); assert.deepEqual(sent, [1]);
  const opened = [], android = { __yoga2App: 'android', Yoga2SettingsNative: { open: () => { opened.push(1); return true; } } };
  assert.equal(canOpenSettings(android), true); assert.equal(openSettings(android), true); assert.equal(opened.length, 1);
  for (const w of [{}, { __yoga2App: 'mac' }, { __yoga2App: 'ios' }]) { assert.equal(canOpenSettings(w), false); assert.equal(openSettings(w), false); }
});

// Issue 1603: this was a search of default-media.js's text; now the buttons run, with a refused camera.
function buttons({ app, settings }) {
  const nodes = new Map(), node = (id) => { if (!nodes.has(id)) nodes.set(id, { id, hidden: false, attrs: {}, listeners: {}, setAttribute(k, v) { this.attrs[k] = String(v); }, addEventListener(type, fn) { this.listeners[type] = fn; } }); return nodes.get(id); };
  const document = { hidden: false, getElementById: node, addEventListener() {} };
  const camera = { mediaStatus: { phase: 'error', open: false, error: 'NotAllowedError' }, start: () => Promise.reject(Object.assign(new Error('refused'), { name: 'NotAllowedError' })), stop() {} };
  const voice = { mediaStatus: { phase: 'listening', active: true }, enableListening() {}, disableListening() {} };
  const before = globalThis.window, opened = [], saved = [];
  globalThis.window = { __yoga2App: app, ...(settings ? { Yoga2SettingsNative: { open: () => { opened.push('settings'); return true; } } } : {}) };
  const wishStore = mediaWishStore(() => ({ getItem: () => 'on', setItem: (k, v) => saved.push(v) }));
  const controller = setupDefaultMedia({ document, camera, voice, wishStore });
  controller.refresh();
  return { node, opened, saved, wishStore, done: () => { controller.dispose(); globalThis.window = before; } };
}

test('issue 1603: a refused camera button is not pressed and says so; in the Android app a tap opens its settings', () => {
  const h = buttons({ app: 'android', settings: true });
  try {
    const b = h.node('camera-toggle');
    assert.equal(b.dataset.look, 'blocked'); assert.equal(b.attrs['aria-pressed'], 'false'); assert.equal(b.attrs['aria-label'], '相機（未取得權限）');
    b.listeners.click({ type: 'click' });
    assert.deepEqual(h.opened, ['settings'], 'the tap went to the settings'); assert.equal(h.wishStore.value, true, 'the wish is not turned off by it');
  } finally { h.done(); }
});

test('issue 1603: on the web page (no settings to open) a tap on the refused button turns the wish as always', () => {
  const h = buttons({ app: '', settings: false });
  try {
    const b = h.node('camera-toggle');
    assert.equal(b.dataset.look, 'blocked');
    b.listeners.click({ type: 'click' });
    assert.deepEqual(h.opened, []); assert.equal(h.wishStore.value, false, 'turned off');
  } finally { h.done(); }
});

test('issue 1603: the apps\' settings bridges exist where the page asks for them', () => {
  const swift = readFileSync(new URL('../ios/Yoga2/PracticeView.swift', import.meta.url), 'utf8'); assert.match(swift, /openSettingsURLString/); assert.match(swift, /static let handlerName = "yoga2OpenSettings"/);
  const java = readFileSync(new URL('../android/app/src/main/java/io/github/wangchengyeh/yoga2/MainActivity.java', import.meta.url), 'utf8'); assert.match(java, /new SettingsBridge\(this\), "Yoga2SettingsNative"/);
});
