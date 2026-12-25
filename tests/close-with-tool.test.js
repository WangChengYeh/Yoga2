import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync, readdirSync } from 'node:fs';

const tool = (end) => `import { spawn } from 'node:child_process'; import { closeWithTool } from ${JSON.stringify(new URL('../scripts/close-with-tool.mjs', import.meta.url).href)};
  const child = closeWithTool(spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'])); console.log(child.pid); ${end}`;
// Ended, but not yet collected by the system (Z, in a container whose first process is slow at it), is ended.
const alive = (pid) => { try { process.kill(pid, 0); } catch { return false; } try { return !/\) Z /.test(readFileSync(`/proc/${pid}/stat`, 'utf8')); } catch { return true; } };
for (const [how, end, stop] of [['stopped', 'setInterval(() => {}, 1000);', (p) => p.kill('SIGTERM')], ['ended by process.exit', 'setTimeout(() => process.exit(0), 50);', () => {}]]) {
  test(`issue 2166: a test tool ${how} takes its browser with it`, async () => {
    const p = spawn(process.execPath, ['--input-type=module', '-e', tool(end)], { stdio: ['ignore', 'pipe', 'inherit'] });
    const pid = Number(String((await once(p.stdout, 'data'))[0])); const over = once(p, 'exit'); assert.ok(alive(pid)); stop(p); await over;
    for (let i = 0; i < 120 && alive(pid); i++) await new Promise((r) => setTimeout(r, 25));
    const left = alive(pid); if (left) try { process.kill(pid); } catch { /* it closed just now: late all the same */ } assert.equal(left, false);
  });
}
test('issue 2166: every test tool in scripts/ that starts a headless Chrome closes it with itself', () => {
  const dir = new URL('../scripts/', import.meta.url), bad = readdirSync(dir).filter((f) => f.endsWith('.mjs')).filter((f) => { const s = readFileSync(new URL(f, dir), 'utf8'); return /--headless=new/.test(s) && !/closeWithTool\(/.test(s); });
  assert.deepEqual(bad, []);
});
