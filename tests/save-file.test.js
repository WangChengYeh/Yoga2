import test from 'node:test';
import assert from 'node:assert/strict';
import { saveFile, savedMessage, nativeSaver, blobBase64 } from '../src/devices/platform/save-file.js';

const blob = new Blob([new Uint8Array([80, 75, 3, 4, 0, 255])], { type: 'application/zip' });

test('iPhone app: the file goes to the app (share sheet), base64 intact', async () => {
  const got = [];
  const win = { webkit: { messageHandlers: { yoga2SaveFile: { postMessage: (m) => got.push(m) } } } };
  assert.equal(await saveFile(blob, 'a.zip', { win }), 'share');
  assert.deepEqual(got.map((m) => [m.name, m.mime]), [['a.zip', 'application/zip']]);
  assert.deepEqual([...Buffer.from(got[0].data, 'base64')], [80, 75, 3, 4, 0, 255]);
  assert.match(savedMessage('share', 'a.zip'), /儲存到檔案/);
});

test('Android app: saved to 下載; a failed save says so', async () => {
  let win = { Yoga2FileNative: { save: () => '下載' } };
  assert.equal(await saveFile(blob, 'a.zip', { win }), '下載');
  assert.match(savedMessage('下載', 'a.zip'), /下載/);
  win = { Yoga2FileNative: { save: () => '' } };
  assert.equal(await saveFile(blob, 'a.zip', { win }), '');
  assert.match(savedMessage('', 'a.zip'), /無法儲存/);
});

test('a browser downloads from a link', async () => {
  const clicked = [];
  const doc = { body: { append() {} }, createElement: () => ({ click() { clicked.push(this.download); }, remove() {} }) };
  const win = { URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} }, setTimeout() {} };
  assert.equal(nativeSaver(win), null);
  assert.equal(await saveFile(blob, 'a.zip', { win, doc }), 'download');
  assert.deepEqual(clicked, ['a.zip']);
});

test('large files encode in pieces', async () => {
  const big = new Blob([new Uint8Array(200000).fill(65)]);
  assert.equal(Buffer.from(await blobBase64(big), 'base64').length, 200000);
});

// Issue 666: the iPhone app answers when its share sheet closes; the page never says saved before it is.
test('issue 666: iPhone share sheet: saved, cancelled and failed are told apart; an older app stays "opened"', async () => {
  const blob = new Blob(['x'], { type: 'application/zip' });
  const app = answer => ({ webkit: { messageHandlers: { yoga2SaveFile: { postMessage: async () => answer } } } });
  assert.equal(await saveFile(blob, 'a.zip', { win: app('saved') }), 'shared'); assert.match(savedMessage('shared', 'a.zip'), /已存好/);
  assert.equal(await saveFile(blob, 'a.zip', { win: app('cancelled') }), 'cancelled'); assert.match(savedMessage('cancelled', 'a.zip'), /沒有存/);
  assert.equal(await saveFile(blob, 'a.zip', { win: app('failed') }), ''); assert.match(savedMessage('', 'a.zip'), /無法儲存/);
  assert.equal(await saveFile(blob, 'a.zip', { win: app(undefined) }), 'share', 'an app without the answer: only that the sheet opened');
  const failing = { webkit: { messageHandlers: { yoga2SaveFile: { postMessage: async () => { throw new Error('no reply handler'); } } } } };
  await assert.rejects(saveFile(blob, 'a.zip', { win: failing }), 'a broken bridge is an error for the caller, not a success');
});
test('issue 666: the native sides keep the contract (answer on close; Android removes a half-written file)', async () => {
  const { readFileSync } = await import('node:fs');
  const ios = readFileSync(new URL('../ios/Yoga2/PracticeView.swift', import.meta.url), 'utf8');
  assert.match(ios, /WKScriptMessageHandlerWithReply/); assert.match(ios, /completionWithItemsHandler/); assert.match(ios, /"saved" : "cancelled"/);
  assert.match(ios, /addScriptMessageHandler\(context\.coordinator\.files, contentWorld: \.page/);
  const android = readFileSync(new URL('../android/app/src/main/java/io/github/wangchengyeh/yoga2/FileBridge.java', import.meta.url), 'utf8');
  assert.match(android, /resolver\.delete\(file/);
});

// Issue 666, second review: Android saves to Downloads only when made, written, closed and published (one row);
// every other end takes the file out again and logs the step. The steps are plain Java (SaveSteps.java), run here.
test('issue 666: Android save steps: only a full save and publish is a success', async t => {
  const { execFileSync } = await import('node:child_process'); const { mkdtempSync, existsSync, readFileSync } = await import('node:fs'); const { tmpdir } = await import('node:os'); const { join } = await import('node:path');
  const home = process.env.JAVA_HOME || '/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home', javac = join(home, 'bin/javac'), java = join(home, 'bin/java');
  // Starting javac takes seconds on GitHub's shared machine, over the 5 s a file may take: every release runs it on the Mac.
  if (!existsSync(javac) || process.env.GITHUB_ACTIONS) { t.skip('no JDK, or on GitHub'); return; }
  const out = mkdtempSync(join(tmpdir(), 'save-steps-'));
  execFileSync(javac, ['-d', out, 'android/app/src/main/java/io/github/wangchengyeh/yoga2/SaveSteps.java', 'tests/java/SaveStepsTest.java']);
  assert.equal(execFileSync(java, ['-cp', out, 'io.github.wangchengyeh.yoga2.SaveStepsTest']).toString().trim(), 'ok');
  const bridge = readFileSync(new URL('../android/app/src/main/java/io/github/wangchengyeh/yoga2/FileBridge.java', import.meta.url), 'utf8');
  assert.match(bridge, /SaveSteps\.save\(/); assert.doesNotMatch(bridge, /resolver\.update\([^)]*\);\s*return "下載"/);
});

test('issue 1667: one reading of iOS, an iPad that says it is a Mac included', async () => {
  const { isIOS, isPhone } = await import('../src/devices/platform/index.js');
  const nav = (userAgent, maxTouchPoints = 0) => ({ navigator: { userAgent, maxTouchPoints } });
  assert.equal(isIOS(nav('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)')), true);
  assert.equal(isIOS(nav('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)), true, 'iPadOS as a Mac');
  assert.equal(isIOS(nav('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')), false, 'a Mac');
  assert.equal(isPhone(nav('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)), true, 'save-file shares to the photos on it too');
  assert.equal(isPhone(nav('Mozilla/5.0 (Linux; Android 15)')), true);
});
