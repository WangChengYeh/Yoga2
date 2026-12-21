// Full test of 0.19.125 (iPhone simulator): os_proc_available_memory() is 0 where no limit applies; the app read it as no room
// and refused the 2.6 GB model (「2588 MB does not fit in 0 MB left」). 0 is unknown now.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
test('0 from os_proc_available_memory is unknown, not nothing left', () => {
  const s = readFileSync(new URL('../mac/Yoga2/NativeLLM.swift', import.meta.url), 'utf8');
  assert.match(s, /let left = Int\(os_proc_available_memory\(\)\)\s*\n\s*return left > 0 \? left : nil/);
});
