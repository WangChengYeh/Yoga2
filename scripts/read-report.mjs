#!/usr/bin/env node
// Reads a debug bundle (the ZIP from 「下載除錯包」, or its unpacked folder) and prints what a fix
// needs first: version, device, every recorded failure in full, then the AI / camera / voice state.
// Usage: node scripts/read-report.mjs <bundle.zip|folder> [--json]
import { readFileSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
const [path, flag] = process.argv.slice(2);
if (!path) { console.error('usage: node scripts/read-report.mjs <bundle.zip|folder> [--json]'); process.exit(2); }
const read = name => {
  try { return JSON.parse(statSync(path).isDirectory() ? readFileSync(join(path, name), 'utf8') : execFileSync('unzip', ['-p', path, name], { encoding: 'utf8', maxBuffer: 64e6 })); }
  catch { return null; }
};
const d = read('diagnostics.json'), m = read('memory-diagnostics.json');
if (!d) { console.error('no diagnostics.json in', path); process.exit(1); }
const failures = d.failures?.failures || [];
const ai = d.voice?.localAIDiagnostics || {};
const summary = {
  version: d.version, createdAt: d.createdAt, userAgent: d.userAgent,
  failuresKept: d.failures ? failures.length : 'none (bundle older than 0.16.13)',
  failures,
  inflight: d.failures?.inflight || {},
  ai: { phase: d.voice?.localAI, stage: ai.stage, failure: ai.failure || null, firstFailure: ai.firstFailure || null, model: ai.model || null, modelStore: ai.modelStore || null, lastProgress: ai.lastProgress || null },
  camera: { phase: d.camera?.phase, mediaError: d.camera?.media?.error ?? null },
  scene: d.sceneStartup,
  previousSession: { unclean: d.runtime?.previousSessionUnclean, lastEvents: d.runtime?.previous?.events?.slice(-8) || [] },
  memoryLastError: m?.lastError ? { at: m.lastError.at, module: m.lastError.module, code: m.lastError.code } : null,
  screenErrors: d.errors || [],
};
if (flag === '--json') { console.log(JSON.stringify(summary, null, 2)); process.exit(0); }
console.log(`Yoga2 ${summary.version}  ${summary.createdAt}\n${summary.userAgent}\n`);
console.log(`Failures kept: ${Array.isArray(failures) ? failures.length : summary.failuresKept}`);
for (const f of failures) {
  console.log(`\n- ${f.at}  v${f.version}  [${f.module}] ${f.code}  stage=${f.stage ?? '-'}`);
  if (f.error) console.log(`  ${f.error.name}: ${f.error.message}${f.error.location ? `\n  at ${f.error.location}` : ''}${f.error.stack ? `\n  ${String(f.error.stack).split('\n').slice(0, 6).join('\n  ')}` : ''}`);
  if (f.context && Object.keys(f.context).length) console.log(`  context: ${JSON.stringify(f.context).slice(0, 1500)}`);
}
if (Object.keys(summary.inflight).length) console.log(`\nIn flight now: ${JSON.stringify(summary.inflight)}`);
console.log(`\nAI: ${JSON.stringify(summary.ai)}`);
console.log(`Camera: ${JSON.stringify(summary.camera)}\nScene: ${JSON.stringify(summary.scene)}`);
console.log(`Previous session unclean: ${summary.previousSession.unclean}; last events: ${JSON.stringify(summary.previousSession.lastEvents)}`);
if (summary.screenErrors.length) console.log(`On screen: ${summary.screenErrors.join(' | ')}`);
