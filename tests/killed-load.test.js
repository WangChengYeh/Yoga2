import test from 'node:test';
import assert from 'node:assert/strict';
import { rememberKilledLoad, webFailures, firstWebFailure, clearWebFailures } from '../src/local-ai.js';

const store = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const log = kill => ({ last: (module, code) => module === 'ai' && code === 'INTERRUPTED' ? kill : null });
const kill = { at: '2026-12-12T23:43:04.678Z', version: '0.16.22', module: 'ai', code: 'INTERRUPTED', stage: 'model', context: { model: 'gemma-4-e2b-web', version: '0.16.19', step: 'engine-create', modelStore: { cache: 'hit', bytes: 2008432640, parts: 60 } } };

test('issue 251: a page killed while loading the model is not loaded again by itself', () => {
  const s = store();
  assert.equal(rememberKilledLoad(log(kill), s), true);
  assert.deepEqual(webFailures(s), ['gemma-4-e2b-web']);
  const first = firstWebFailure(s); assert.equal(first.error.name, 'Interrupted'); assert.equal(first.step, 'engine-create'); assert.equal(first.modelStore.cache, 'hit');
  // 「重試 AI 教練」 clears it, and the same kill does not count again.
  clearWebFailures(s); assert.equal(rememberKilledLoad(log(kill), s), false); assert.deepEqual(webFailures(s), []);
  // A new kill counts again.
  assert.equal(rememberKilledLoad(log({ ...kill, at: '2026-12-13T01:00:00.000Z' }), s), true); assert.deepEqual(webFailures(s), ['gemma-4-e2b-web']);
});

test('a kill during download or another stage does not turn the model off', () => {
  const s = store();
  assert.equal(rememberKilledLoad(log({ ...kill, stage: 'sdk' }), s), false);
  assert.equal(rememberKilledLoad(log(null), s), false);
  assert.equal(rememberKilledLoad(log({ ...kill, context: { ...kill.context, step: 'model-read', modelStore: { cache: 'downloading', received: 1990e6 } } }), s), false, 'killed mid-download: resumes next time');
  assert.equal(rememberKilledLoad(log({ ...kill, at: 'x', context: { ...kill.context, step: undefined, modelStore: { cache: 'resuming' } } }), s), false);
  assert.equal(rememberKilledLoad(log({ ...kill, context: { ...kill.context, model: null } }), s), false);
  assert.deepEqual(webFailures(s), []);
});

test('issue 313: a kill during engine-create says how much of the model the engine had copied', () => {
  const s = store(), read = { read: 1300e6, total: 2008432640, ms: 8000 };
  assert.equal(rememberKilledLoad(log({ ...kill, at: '2026-12-13T01:22:22.095Z', context: { ...kill.context, engineRead: read } }), s), true);
  const first = firstWebFailure(s); assert.deepEqual(first.engineRead, read); assert.match(first.error.message, /1300 of 2008 MB copied in 8 s/);
});
