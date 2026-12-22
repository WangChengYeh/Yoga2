// Issue 1650: the store app asks Android only for what it uses. Libraries (LiteRT: Play asset delivery, WorkManager) bring a
// foreground service of type dataSync and starting at boot; the app uses neither, and a dataSync service makes Play ask for a
// declaration and a video. They are taken out of the merged manifest.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const manifest = readFileSync(new URL('../android/app/src/main/AndroidManifest.xml', import.meta.url), 'utf8');

test('issue 1650: no foreground service or start at boot from the libraries', () => {
  for (const p of ['FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_DATA_SYNC', 'RECEIVE_BOOT_COMPLETED'])
    assert.match(manifest, new RegExp(`<uses-permission android:name="android\\.permission\\.${p}" tools:node="remove" />`), p);
  for (const s of ['com.google.android.play.core.assetpacks.ExtractionForegroundService', 'androidx.work.impl.foreground.SystemForegroundService'])
    assert.match(manifest, new RegExp(`<service android:name="${s.replace(/\./g, '\\.')}" tools:node="remove" />`), s);
  assert.match(manifest, /xmlns:tools="http:\/\/schemas\.android\.com\/tools"/);
});

test('issue 1650: the app\'s own permissions are the four it uses', () => {
  const own = [...manifest.matchAll(/<uses-permission android:name="android\.permission\.(\w+)" \/>/g)].map((m) => m[1]);
  assert.deepEqual(own.sort(), ['CAMERA', 'INTERNET', 'MODIFY_AUDIO_SETTINGS', 'RECORD_AUDIO']);
});
