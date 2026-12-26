import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync, readdirSync } from 'node:fs';

const tool = (end) => `import { spawn } from 'node:child_process'; import { closeWithTool } from ${JSON.stringify(new URL('../scripts/close-with-tool.mjs', import.meta.url).href)};
  const child = closeWithTool(spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'])); console.log(child.pid); ${end}`;
// Ended, but not yet collected by the system (Z, in a container whose first process is slow at it), is ended.
// No record to read: a Mac, which has none, or it was collected between the two questions; so it is asked for once more.
const there = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const alive = (pid, stat = () => readFileSync(`/proc/${pid}/stat`, 'utf8')) => { if (!there(pid)) return false; try { return !/\) Z /.test(stat()); } catch { return there(pid); } };
for (const [how, end, stop] of [['stopped', 'setInterval(() => {}, 1000);', (p) => p.kill('SIGTERM')], ['ended by process.exit', 'setTimeout(() => process.exit(0), 50);', () => {}]]) {
  test(`issue 2166: a test tool ${how} takes its browser with it`, async () => {
    const p = spawn(process.execPath, ['--input-type=module', '-e', tool(end)], { stdio: ['ignore', 'pipe', 'inherit'] });
    const pid = Number(String((await once(p.stdout, 'data'))[0])); const over = once(p, 'exit'); assert.ok(alive(pid)); stop(p); await over;
    let left = true; for (let i = 0; i < 120 && (left = alive(pid)); i++) await new Promise((r) => setTimeout(r, 25));
    if (left) try { process.kill(pid); } catch { /* it closed just now: late all the same */ } assert.equal(left, false);
  });
}
test('issue 2166: a browser collected while its record is read is closed, not alive', async () => {
  const p = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' }), none = () => { throw new Error('ENOENT'); };
  assert.equal(alive(p.pid, none), true); // a Mac: no record, and it runs
  const over = once(p, 'exit'); p.kill('SIGKILL'); await over; assert.equal(alive(p.pid, none), false);
  let asked = 0; const kill = process.kill; process.kill = () => { if (asked++) throw new Error('ESRCH'); }; // there at the first question, gone at the second
  try { assert.equal(alive(1, none), false); } finally { process.kill = kill; }
});
test('issues 2166, 2429: every tool in scripts/ and tools/ that starts a headless Chrome closes it with itself', () => {
  const seen = [], bad = []; for (const folder of ['../scripts/', '../tools/']) { const dir = new URL(folder, import.meta.url); for (const f of readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.mjs'))) { const s = readFileSync(new URL(f.replaceAll('\\', '/'), dir), 'utf8'); if (/--headless=new/.test(s)) { seen.push(f); if (!/closeWithTool\(/.test(s)) bad.push(folder + f); } } }
  assert.ok(seen.length > 25); assert.deepEqual(bad, []);
});
