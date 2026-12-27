// issue 2808: 「掃 QR code」 on Android (QrScanner.java, QrText.java, CloudLink.java; MCPTunnelKit docs/PROTOCOL.md 5). The camera itself is looked at on a phone or an emulator.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { ANDROID_JAVA, cloudJavaTest, javaTest, noAndroidJson } from './helpers/java.js';

const read = f => readFileSync(f, 'utf8'), folder = join(homedir(), '.gradle/caches/modules-2/files-2.1/com.google.zxing/core/3.5.3');
const zxing = existsSync(folder) ? readdirSync(folder).map(d => join(folder, d, 'core-3.5.3.jar')).find(f => existsSync(f)) : null; // there once the Android app was built here
test('issue 2808: Android reads a QR code out of a camera picture, held any way; not half a code, not more than 300 letters', { skip: zxing ? false : 'no ZXing: the Android app was not built here' }, t => {
  const said = javaTest(t, 'QrText', { jars: [zxing] }); if (said !== null) assert.equal(said, 'ok');
});
test('issue 2808: Android: scanned is pasted: the same checks, paired at once; offered only with a camera, on, for one\'s own relay, not yet paired', { skip: noAndroidJson }, t => {
  const said = cloudJavaTest(t, 'Scan', 'CloudLink', 'HostLine'); if (said !== null) assert.equal(said, 'ok');
});
test('issue 2808: the scanner keeps and sends nothing, is off with the screen, and its library is the one that was checked', () => {
  const scanner = read(`${ANDROID_JAVA}QrScanner.java`), words = read(`${ANDROID_JAVA}QrText.java`), main = read(`${ANDROID_JAVA}MainActivity.java`), gradle = read('android/app/build.gradle'), manifest = read('android/app/src/main/AndroidManifest.xml');
  for (const text of [scanner, words]) assert.doesNotMatch(text, /\bLog\.|System\.(out|err)|printStackTrace|java\.net|java\.io|MediaStore|getIntent/);
  assert.match(main, /onStop\(\) \{[^\n]* started = false; if \(scanner != null\) scanner\.cancel\(\); \}/); assert.match(scanner, /setOnCancelListener\(back -> finish\(null, null\)\)/);
  assert.match(gradle, /com\.google\.zxing:core:3\.5\.3@jar/); assert.match(gradle, /!= '8d8064c1636fdaef7189dd9055c7d59950a8940a12f2293956446ec3c109fd82'\) throw new GradleException/); assert.match(gradle, /implementation files\(zxing\)/); assert.match(read('THIRD_PARTY_ASSETS.md'), /ZXing core 3\.5\.3 \(Apache-2\.0/);
  assert.doesNotMatch(manifest, /<data |BROWSABLE/, 'no link from outside opens the app'); const iphone = read('ios/Yoga2/CloudLink.swift');
  for (const said of ['Point at the QR code on your computer', '對準電腦上的 QR code']) for (const app of [scanner, iphone]) assert.ok(app.includes(said), said); assert.ok(iphone.includes(main.match(/"(相機沒有允許[^"]+)"/)[1]));
});
