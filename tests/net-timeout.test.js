// #1595 「部分網路請求沒有逾時」: a small file's try and the host's address file give up instead of waiting minutes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { waitLimit, SMALL_WAIT_MS, createNet } from '../src/devices/net/index.js';
import { HOST_READ_MS, createHost } from '../src/devices/net/host.js';

test('waitLimit ends after the time, and with the caller', async () => {
  const timed = waitLimit(null, 20); await new Promise(r => setTimeout(r, 60)); assert.equal(timed.aborted, true);
  const c = new AbortController(); const both = waitLimit(c.signal, 10000); c.abort(); assert.equal(both.aborted, true);
  assert.ok(SMALL_WAIT_MS <= 15000 && HOST_READ_MS <= 15000);
});

test('net.small sends a signal on every try', async () => {
  const seen = [];
  const net = createNet({ fetch: async (url, init) => { seen.push(init?.signal); return { ok: true, status: 200 }; } });
  await net.small('https://example.test/a.json', { fetch: async (url, init) => { seen.push(init?.signal); return { ok: true, status: 200 }; } });
  assert.ok(seen.length && seen.every(s => s && typeof s.aborted === 'boolean'));
});

test('the host address read sends a signal', async () => {
  let signal = null;
  const host = createHost({ file: 'https://example.test/report-url.json', backup: '', fetch: async (url, init) => { signal = init?.signal; return { ok: false, status: 404 }; } });
  await host.address(); assert.ok(signal && typeof signal.aborted === 'boolean');
});
