import test from 'node:test';
import assert from 'node:assert/strict';
import { saveFile, savedMessage, nativeSaver, blobBase64 } from '../src/flow/save-file.js';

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
