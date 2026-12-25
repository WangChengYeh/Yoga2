// Issue 2262: the Android app tells the page how hot the phone is ('app-heat'): the levels as plain Java, the numbers against the SDK,
// and the page's side (heat-shim.js) in a small page. The phone's own service runs in the phone tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JAVA_HOME } from './helpers/java.js';

const dir = 'android/app/src/main/java/io/github/wangchengyeh/yoga2';
const shim = readFileSync('android/app/src/main/assets/heat-shim.js', 'utf8');

test('issue 2262: Android\'s heat in four levels, told only when it changes (HeatLevel runs for real)', t => {
  if (!existsSync(join(JAVA_HOME, 'bin/javac'))) { t.skip('no JDK'); return; }
  const out = mkdtempSync(join(tmpdir(), 'android-heat-'));
  execFileSync(join(JAVA_HOME, 'bin/javac'), ['-d', out, join(dir, 'HeatLevel.java'), 'tests/java/HeatLevelTest.java']);
  const said = execFileSync(join(JAVA_HOME, 'bin/java'), ['-cp', out, 'io.github.wangchengyeh.yoga2.HeatLevelTest']).toString().trim();
  const { win, heard } = page({ level: () => 'fair' }); new Function('window', 'CustomEvent', said)(win, CustomEvent);   // what a change runs in the page
  assert.deepEqual(heard, [['serious', 'serious']]);
});

test('issue 2262: the heat numbers are the SDK\'s', t => {
  const sdk = process.env.ANDROID_HOME || join(process.env.HOME || '', 'Library/Android/sdk');
  const platforms = existsSync(join(sdk, 'platforms')) ? readdirSync(join(sdk, 'platforms')).sort() : [];
  if (!platforms.length || !existsSync(join(JAVA_HOME, 'bin/javap'))) { t.skip('no Android SDK'); return; }
  const api = execFileSync(join(JAVA_HOME, 'bin/javap'), ['-cp', join(sdk, 'platforms', platforms.at(-1), 'android.jar'), '-constants', 'android.os.PowerManager']).toString();
  const ours = readFileSync(join(dir, 'HeatLevel.java'), 'utf8');
  for (const name of ['NONE', 'LIGHT', 'MODERATE', 'SEVERE', 'CRITICAL'])
    assert.equal(ours.match(new RegExp(`\\b${name} = (\\d+)`))?.[1], api.match(new RegExp(`THERMAL_STATUS_${name} = (\\d+);`))?.[1], name);
});

function page(native) {
  const heard = [], win = new EventTarget();
  if (native) win.Yoga2HeatNative = native;
  new Function('window', 'CustomEvent', shim)(win, CustomEvent);
  win.addEventListener('app-heat', e => heard.push([e.detail.level, win.__yoga2Heat]));   // the level is set before the event
  return { win, heard, load: () => win.dispatchEvent(new Event('load')) };
}

test('issue 2262: a new page has the level at once, and hears it when it has loaded', () => {
  let now = 'fair'; const { win, heard, load } = page({ level: () => now });
  assert.equal(win.__yoga2Heat, 'fair', 'before any of the page\'s code'); assert.deepEqual(heard, []);
  now = 'serious'; load(); assert.deepEqual(heard, [['serious', 'serious']]);
});

test('issue 2262: no app, or a phone that does not say: no level and no event', () => {
  for (const native of [null, { level: () => null }, { level: () => { throw new Error('closing'); } }]) {
    const p = page(native); p.load(); assert.deepEqual(p.heard, []); assert.equal(p.win.__yoga2Heat, undefined);
  }
});

test('issue 2262: the app\'s first script carries heat-shim.js, and the listener ends with the screen (the wiring)', () => {
  const main = readFileSync(join(dir, 'MainActivity.java'), 'utf8');
  assert.match(main, /addJavascriptInterface\(heat, "Yoga2HeatNative"\)/);
  assert.match(main, /asset\("heat-shim\.js"\)/);
  assert.match(main, /heat\.release\(\); webView\.destroy\(\)/);
});
