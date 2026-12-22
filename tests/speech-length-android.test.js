// #1633: how long a sentence takes, measured on Android (OnePlus, TextToSpeech zh, rate 0.95, 2026-12-22): the app's estimate
// (speechMs, each step's wait and the next line's start) is within 15% for 2 characters and up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { speechMs } from '../src/devices/sound-out/speaker.js';

const MEASURED = [[2, 735], [4, 1123], [6, 1638], [9, 2520], [17, 4496], [41, 10503]];
test('issue 1633 the estimate of a sentence\'s length matches Android\'s voice', () => {
  for (const [chars, ms] of MEASURED) {
    const est = speechMs('字'.repeat(chars));
    assert.ok(Math.abs(est - ms) / ms < .15, `${chars} characters: estimated ${est} ms, measured ${ms} ms`);
  }
});

test('issue 1636 the sound check can keep listening on, as people use the app', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../scripts/sound-check.mjs', import.meta.url), 'utf8');
  assert.match(src, /const listening = arg\('listening', 'off'\)/); assert.match(src, /==='on'\)\{if\(t\?\.getAttribute\('aria-pressed'\)!=='true'\)t\?\.click\(\)/);
});
