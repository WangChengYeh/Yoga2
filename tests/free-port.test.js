// 2026-12-23: a pose review picked the debugging port of a web full test and drove its Chrome in the test's last minute (issue 2019's evening).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { readFileSync, readdirSync } from 'node:fs';
import { freePort } from '../scripts/chrome.mjs';

test('issue 2019: a script gets a port nobody uses, and none guesses one in a range of its own', async () => {
  const port = await freePort(), s = createServer(); await new Promise((ok, no) => { s.once('error', no); s.listen(port, '127.0.0.1', ok); });
  try { assert.notEqual(await freePort(), port); } finally { s.close(); }
  for (const f of readdirSync('scripts', { recursive: true }).filter((n) => n.endsWith('.mjs'))) assert.doesNotMatch(readFileSync(`scripts/${f}`, 'utf8'), /\b(?:debug(?:Port)?|port) = \d{4,5} \+ Math\.floor\(Math\.random/, f);
});
