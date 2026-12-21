// The iPhone's --rounds run on 0.19.127 recorded new failures by name only ("webgl CONTEXT_LOST ready", "js JS_ERROR"):
// nothing to fix them from. Each is now kept whole: what, when, how often, the error's message and stack, its context.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('the iPhone stability rounds keep each new failure whole', () => {
  const s = readFileSync(new URL('../ios/Yoga2/SelfTest.swift', import.meta.url), 'utf8');
  const line = s.split('\n').find((l) => l.includes('"newFailures"'));
  for (const part of ['what:', 'repeats:', 'message: f.error.message', 'stack:', 'context: f.context']) assert.ok(line.includes(part), part);
});
