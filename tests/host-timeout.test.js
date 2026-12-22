// issue 1665: requests to the host (live, send, ask, take) and the report's POST waited for ever when the host or its tunnel hung.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { untilAnswer, NO_ANSWER } from '../src/devices/net/host.js';

const hangs = (url, { signal } = {}) => new Promise((_, fail) => signal?.addEventListener('abort', () => fail(new DOMException('aborted', 'AbortError'))));

// The waits run on a fake clock (issue 1753): no test waits real time.
test('issue 1665: a host that never answers gives 「主機沒有回應」 after the wait', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const asked = untilAnswer(hangs, 'https://h.example/api/status', {}, 30000);
  t.mock.timers.tick(29999); let settled = false; asked.catch(() => {}).finally(() => { settled = true; }); await Promise.resolve(); assert.equal(settled, false, 'not before the wait');
  t.mock.timers.tick(1);
  await assert.rejects(asked, { message: NO_ANSWER });
});

test('issue 1665: once the answer begins, the clock stops: a slow body is not cut off', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let signal;
  const slow = async (url, o) => { signal = o.signal; return { ok: true, status: 200, json: async () => { await new Promise(r => setTimeout(r, 60000)); return { ok: 1 }; } }; };
  const r = await untilAnswer(slow, 'https://h.example/x', {}, 20000);
  const body = r.json(); t.mock.timers.tick(60000);
  assert.deepEqual(await body, { ok: 1 }); assert.equal(signal.aborted, false);
});

test('issue 1665: other failures pass through unchanged; reach() and both report POSTs wait through untilAnswer', async () => {
  await assert.rejects(untilAnswer(async () => { throw new TypeError('offline'); }, 'https://h.example', {}, 1000), { message: 'offline' });
  const host = readFileSync(new URL('../src/devices/net/host.js', import.meta.url), 'utf8');
  assert.match(host, /const r = await untilAnswer\(fetch, base \+ path/);
  const panel = readFileSync(new URL('../src/flow/report-panel.js', import.meta.url), 'utf8');
  assert.equal((panel.match(/untilAnswer\(\(\.\.\.a\)=>win\.fetch\(\.\.\.a\),`\$\{target/g) || []).length, 2);
  assert.doesNotMatch(panel, /await win\.fetch\(`\$\{target/);
});
