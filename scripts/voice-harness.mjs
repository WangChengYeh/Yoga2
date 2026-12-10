// Shared by the voice tests (run-voice-ai-qa.mjs, run-e2e-video.mjs): the Mac's own AI behind
// the apps' bridge, so headless Chrome runs the app with Apple Intelligence.
import { mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

// The system AI: a helper process that answers one JSON line at a time (scripts/system-llm-tool.swift).
export async function systemTool() {
  const exe = resolve('.cache/system-llm-tool');
  await mkdir('.cache', { recursive: true });
  await new Promise((done, fail) => spawn('swiftc', ['-parse-as-library', '-o', exe, 'mac/Yoga2/SystemLLM.swift', 'scripts/system-llm-tool.swift'], { stdio: 'inherit' })
    .on('exit', code => code ? fail(new Error(`swiftc exit ${code}`)) : done()));
  const child = spawn(exe, [], { stdio: ['pipe', 'pipe', 'inherit'] }), queue = [];
  let buffer = '';
  child.stdout.on('data', chunk => { buffer += chunk; let i; while ((i = buffer.indexOf('\n')) >= 0) { const line = buffer.slice(0, i); buffer = buffer.slice(i + 1); queue.shift()?.(JSON.parse(line)); } });
  const ask = request => new Promise(done => { queue.push(done); child.stdin.write(JSON.stringify(request) + '\n'); });
  return { ask, stop: () => child.kill() };
}
// The apps' bridge, with generate() going to the helper through a Chrome binding.
export const SYSTEM_BRIDGE = status => `(() => { const waiting = new Map(); let next = 0;
  window.__systemReply = (id, answer) => { const w = waiting.get(id); waiting.delete(id); if (!w) return; answer.error ? w.reject({ code: 'GENERATE_FAILED', message: answer.error }) : w.resolve({ text: answer.text }); };
  window.__yoga2NativeLLM = {
    probe: async () => ({ soc: '', ramMB: 16000, freeBytes: 0, present: [], failed: [], remembered: null, backends: [], system: ${JSON.stringify(status)} }),
    load: async ({ contextWindow, candidates }) => { const c = candidates.find(x => x.backend === 'system'); if (!c) throw { code: 'LOAD_FAILED', message: 'no system candidate' }; return { file: 'system', backend: 'system', contextWindow }; },
    generate: request => new Promise((resolve, reject) => { const id = ++next; waiting.set(id, { resolve, reject }); window.__systemAsk(JSON.stringify({ id, messages: request.messages, maxTokens: request.maxTokens, temperature: request.temperature })); }),
    cancel() {} }; })();`;

