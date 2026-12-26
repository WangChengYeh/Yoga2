// 「改用顯示卡」 (the person, 2026-12-25): on a Mac the picture tools draw with its graphics card, by one rule in scripts/chrome.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { drawWith } from '../scripts/chrome.mjs';

test('issue 1494: a Mac draws the pose pictures with its graphics card; GitHub, and YOGA2_SOFTWARE=1, with the processor', () => {
  assert.ok(drawWith({}, 'darwin').includes('--use-angle=metal'));
  for (const flags of [drawWith({}, 'linux'), drawWith({ YOGA2_SOFTWARE: '1' }, 'darwin')]) assert.ok(flags.includes('--use-angle=swiftshader'));
});

test('issue 1494: the picture tools take that rule, none has its own', () => {
  for (const name of ['pose-review', 'pose-sheet', 'screen-pictures']) {
    const text = readFileSync(new URL(`../scripts/${name}.mjs`, import.meta.url), 'utf8');
    assert.match(text, /\.\.\.drawWith\(\)/, name); assert.doesNotMatch(text, /--use-angle=/, name);
  }
});
