// Issue 1751: Android's call mode and headphone decisions (CallMode.java, plain Java) run here, not only read as text. The device
// types it names are checked against the Android SDK when one is installed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JAVA_HOME } from './helpers/java.js'; // one JDK path for every Java test (#1787)

const home = JAVA_HOME;
const source = 'android/app/src/main/java/io/github/wangchengyeh/yoga2/CallMode.java';

test('issue 1751: call mode and headphones decided in plain Java, run for real', t => {
  if (!existsSync(join(home, 'bin/javac'))) { t.skip('no JDK'); return; }
  const out = mkdtempSync(join(tmpdir(), 'call-mode-'));
  execFileSync(join(home, 'bin/javac'), ['-d', out, source, 'tests/java/CallModeTest.java']);
  assert.equal(execFileSync(join(home, 'bin/java'), ['-cp', out, 'io.github.wangchengyeh.yoga2.CallModeTest']).toString().trim(), 'ok');
});

test('issue 1751: CallMode device types are AudioDeviceInfo\'s', t => {
  const sdk = process.env.ANDROID_HOME || join(process.env.HOME || '', 'Library/Android/sdk');
  const platforms = existsSync(join(sdk, 'platforms')) ? readdirSync(join(sdk, 'platforms')).sort() : [];
  if (!platforms.length || !existsSync(join(home, 'bin/javap'))) { t.skip('no Android SDK'); return; }
  const jar = join(sdk, 'platforms', platforms.at(-1), 'android.jar');
  const api = execFileSync(join(home, 'bin/javap'), ['-cp', jar, '-constants', 'android.media.AudioDeviceInfo']).toString();
  const names = { EARPIECE: 'BUILTIN_EARPIECE', SPEAKER: 'BUILTIN_SPEAKER', WIRED_HEADSET: 'WIRED_HEADSET', WIRED_HEADPHONES: 'WIRED_HEADPHONES',
    BLUETOOTH_SCO: 'BLUETOOTH_SCO', BLUETOOTH_A2DP: 'BLUETOOTH_A2DP', USB_HEADSET: 'USB_HEADSET', HEARING_AID: 'HEARING_AID', BLE_HEADSET: 'BLE_HEADSET', BLE_SPEAKER: 'BLE_SPEAKER' };
  const ours = readFileSync(source, 'utf8');
  for (const [mine, theirs] of Object.entries(names)) {
    const a = ours.match(new RegExp(`\\b${mine} = (\\d+)`))?.[1], b = api.match(new RegExp(`TYPE_${theirs} = (\\d+);`))?.[1];
    assert.ok(a && a === b, `${mine} ${a} is AudioDeviceInfo.TYPE_${theirs} ${b}`);
  }
});
