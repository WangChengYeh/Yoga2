// 2026-12-22 full test of 0.19.124: the release test assumed the camera opens by itself (before 0.19.113) and read Date.now in
// report-panel (before #1606). It now turns the camera on as a person does, reads either clock, and the 聲音 check reads the wish.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../scripts/release-test.mjs', import.meta.url), 'utf8');
test('the release test turns the camera on before the lesson checks, as a person does', () => {
  assert.ok(src.indexOf("the person turns the camera on") < src.indexOf("issue 1427: in a lesson"));
});
test('the 1322 check reads the panel\'s own clock too, and it is in the panel', () => {
  assert.match(src, /retryAt=\(\?:Date\\\\\.now\|now\)/);
  assert.match(readFileSync(new URL('../src/flow/report-panel.js', import.meta.url), 'utf8'), /retryAt=now\(\)\+Math\.max\(1,Number\(result\.wait\)/);
});
test('the 聲音 check reads the wish (text, kept), not the 「not unlocked yet」 mark', () => {
  assert.match(src, /i219b\.before\.text === '聲音：開' && i219b\.off\.text === '聲音：關'/);
});
