import test from 'node:test';
import assert from 'node:assert/strict';
import { createPause } from '../src/flow/pause.js';

// Issue 578: 「暫停應該是一個模組，menu 開啟時就要通知暫停，所有的事情都可以暫停」.
const part = (log, name) => ({ pause: () => log.push(`pause ${name}`), resume: () => log.push(`resume ${name}`) });

test('pause: one hold pauses every part; letting go resumes them in the opposite order', () => {
  const log = [], changes = [], pause = createPause({ onChange: (p, r) => changes.push([p, r.join()]) });
  pause.register('lesson', part(log, 'lesson')); pause.register('show', part(log, 'show')); pause.register('voice', part(log, 'voice'));
  assert.equal(pause.paused, false);
  assert.equal(pause.hold('menu'), true); assert.equal(pause.paused, true);
  assert.deepEqual(log, ['pause lesson', 'pause show', 'pause voice']);
  assert.equal(pause.release('menu'), true); assert.equal(pause.paused, false);
  assert.deepEqual(log.slice(3), ['resume voice', 'resume show', 'resume lesson']);
  assert.deepEqual(changes, [[true, 'menu'], [false, '']]);
});

test('pause: it lasts until the last one lets go; the same reason twice counts once', () => {
  const log = [], pause = createPause(); pause.register('show', part(log, 'show'));
  pause.hold('menu'); pause.hold('menu'); pause.hold('report');
  assert.deepEqual(log, ['pause show']); assert.deepEqual(pause.reasons, ['menu', 'report']);
  pause.release('menu'); assert.equal(pause.paused, true); assert.deepEqual(log, ['pause show']);
  pause.release('report'); assert.equal(pause.paused, false); assert.deepEqual(log, ['pause show', 'resume show']);
  assert.equal(pause.release('report'), false, 'letting go again changes nothing');
});

test('pause: a part registered while paused is paused at once; a removed part is left alone', () => {
  const log = [], pause = createPause(); pause.hold('menu');
  const remove = pause.register('show', part(log, 'show')); assert.deepEqual(log, ['pause show']);
  remove(); pause.release('menu'); assert.deepEqual(log, ['pause show']); assert.deepEqual(pause.parts, []);
});

test('pause: a part that throws is reported and the others still pause and resume', () => {
  const log = [], errors = [], pause = createPause({ onError: (name, what, e) => errors.push(`${name} ${what} ${e.message}`) });
  pause.register('bad', { pause() { throw new Error('boom'); }, resume() { throw new Error('bang'); } }); pause.register('show', part(log, 'show'));
  pause.hold('menu'); pause.release('menu');
  assert.deepEqual(log, ['pause show', 'resume show']); assert.deepEqual(errors, ['bad pause boom', 'bad resume bang']);
});

test('pause: pausedMs adds up the time everything stood still', () => {
  let t = 1000; const pause = createPause({ now: () => t });
  pause.hold('menu'); t += 2500; assert.equal(pause.pausedMs, 2500);
  pause.release('menu'); t += 9000; assert.equal(pause.pausedMs, 2500);
  pause.hold('menu'); t += 500; pause.release('menu'); assert.equal(pause.pausedMs, 3000);
});

test('pause: a part left out of a reason keeps going under that reason and stops under any other', () => {
  const log = [], pause = createPause();
  pause.register('show', part(log, 'show')); pause.register('voice', part(log, 'voice'), { except: ['hearing'] });
  pause.hold('hearing');
  assert.deepEqual(log, ['pause show']); assert.equal(pause.paused, true); assert.equal(pause.isPaused('voice'), false); assert.equal(pause.isPaused('show'), true);
  pause.hold('menu'); assert.deepEqual(log.slice(1), ['pause voice'], 'the menu stops her voice too');
  pause.release('menu'); assert.deepEqual(log.slice(2), ['resume voice'], 'still hearing: only her voice comes back');
  pause.release('hearing'); assert.deepEqual(log.slice(3), ['resume show']); assert.equal(pause.paused, false);
});
