import test from 'node:test';
import assert from 'node:assert/strict';
import { showNeedsTap } from '../src/flow/play-levels.js';

// Issue 337 (the person: 「表演時點螢幕前沒有聲音」): no tap since the page loaded → the show waits at its
// start for 點一下開始表演, so its sound is not lost; otherwise it starts at once.
test('issue 337: a show with sound waits for the first tap only when there has been none', () => {
  assert.equal(showNeedsTap({ audio: true, tapped: false, context: 'none' }), true);
  assert.equal(showNeedsTap({ audio: true, tapped: true, context: 'none' }), false);
  assert.equal(showNeedsTap({ audio: true, tapped: false, context: 'running' }), false);
  assert.equal(showNeedsTap({ audio: false, tapped: false, context: 'none' }), false, 'a silent show never waits');
});
test('issue 337: once the sound ran this visit, a show never waits for a tap again', () => {
  assert.equal(showNeedsTap({ audio: true, tapped: false, context: 'interrupted', ran: true }), false);
});
