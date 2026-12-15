import test from 'node:test';
import assert from 'node:assert/strict';
import { slimDiagnostics, slimMemory, REPORT_KEEP } from '../src/flow/report-core.js';

// Issue 574: an 11 MB report from a session of four hours was refused three times by the report server.
const windows = { w: 'x'.repeat(15000) }, scheduler = { s: 'y'.repeat(10000) };
const snapshot = i => ({ at: i, jsHeap: { usedBytes: i }, webgl: { textures: 3 }, taskPerformance: { windows }, scheduler });

test('issue 574: half an hour of task buckets is cut to the newest ten minutes, and says how many were left out', () => {
  const d = { version: 'x', taskPerformance: { schema: 2, buckets: Array.from({ length: 1602 }, (_, i) => ({ atMs: i * 1000, tasks: {} })) } };
  const out = slimDiagnostics(d);
  assert.equal(out.taskPerformance.buckets.length, REPORT_KEEP.buckets);
  assert.equal(out.taskPerformance.buckets.at(-1).atMs, 1601000);
  assert.equal(out.taskPerformance.bucketsLeftOut, 1602 - REPORT_KEEP.buckets);
  assert.equal(d.taskPerformance.buckets.length, 1602, 'the log itself is not changed');
  assert.equal(slimDiagnostics({ taskPerformance: { buckets: [1, 2] } }).taskPerformance.bucketsLeftOut, undefined);
});

test('issue 574: older memory snapshots keep their memory numbers only; the newest stay whole', () => {
  const memory = { schema: 1, events: Array.from({ length: 89 }, (_, i) => ({ type: 'boundary', snapshot: snapshot(i) })), samples: Array.from({ length: 37 }, (_, i) => snapshot(i)) };
  const before = JSON.stringify(memory).length, out = slimMemory(memory), after = JSON.stringify(out).length;
  assert.ok(before > 3e6 && after < 6e5, `${before} → ${after} bytes`);
  assert.equal(out.events[0].snapshot.taskPerformance, undefined); assert.equal(out.events[0].snapshot.jsHeap.usedBytes, 0); assert.equal(out.events[0].snapshot.slimmed, true);
  assert.ok(out.events.at(-1).snapshot.taskPerformance && out.events.at(-1).snapshot.scheduler);
  assert.ok(out.samples.at(-1).taskPerformance && !out.samples[0].taskPerformance && out.samples[0].webgl.textures === 3);
  assert.equal(out.slimmed.keptWhole, REPORT_KEEP.snapshots);
  assert.equal(slimMemory(null), null);
});
