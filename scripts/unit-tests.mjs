// The unit tests (npm test). A file that takes over 5 s fails, so they stay fast (docs/TESTING.md). GitHub's shared
// machine is slower than a Mac: there the limit is 8 s (issue 1752: at 20 s a file could grow to near 20 s and still pass).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { cpus, loadavg, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

// UNITS_PART=1/6: every sixth file, for one of GitHub's six machines (.github/workflows/pages.yml); without it, all of them.
function inPart(part) { const [one, of] = (part || '1/1').split('/').map(Number); if (!(one >= 1 && one <= of)) throw new Error(`UNITS_PART=${part}`); return (_, i) => i % of === one - 1; }
const limit = process.env.GITHUB_ACTIONS ? 8000 : 5000, files = ['tests', 'tests/buildings'].filter(dir => existsSync(dir)).flatMap(dir => readdirSync(dir).filter(f => f.endsWith('.test.js')).sort().map(f => `${dir}/${f}`)).filter(inPart(process.env.UNITS_PART)) /* tests/buildings/<id>.test.js: a building's own */;
const tap = join(mkdtempSync(join(tmpdir(), 'yoga2-units-')), 'tap.txt');
const run = (these, ...more) => runIn(limit, these, ...more), runIn = (ms, these, ...more) => spawnSync(process.execPath, ['--test', `--test-timeout=${ms}`, ...more, ...process.argv.slice(2), ...these], { stdio: 'inherit' }).status ?? 1;
let status = run(files, ...(process.env.GITHUB_ACTIONS && process.env.UNITS_PART ? ['--test-concurrency=1'] : []), '--test-reporter=tap', '--test-reporter-destination=stdout', '--test-reporter=tap', `--test-reporter-destination=${tap}`);
// On a busy computer a file can take over its time without being slow itself: those once more, one by one. Only when
// nothing else failed can that make the run pass; with another failure the retry still says whether the time was the load.
const said = readFileSync(tap, 'utf8'); rmSync(dirname(tap), { recursive: true, force: true });
const failed = [...said.matchAll(/^not ok \d+ - (.*)\n[\s\S]*?failureType: '(\w+)'/gm)], late = failed.filter(([, name, why]) => why === 'testTimeoutFailure' && files.includes(name)).map(([, name]) => name);
// The person, 2026-12-20 「make test flow stable!!」: alone is not alone while the phones' and browsers' tests run on the same Mac
// (a release failed on it, the file itself as fast as ever). Once more alone, its time grows with how busy the Mac is (the
// minute's load per core, at most four times, as on GitHub); an idle Mac keeps the 5 s.
// On GitHub the machine runs nothing else, so alone there keeps the 8 s (issue 1752).
const busy = process.env.GITHUB_ACTIONS ? 1 : Math.min(4, Math.max(1, 2 * loadavg()[0] / Math.max(1, cpus().length))), alone = Math.round(limit * busy);
// A file-level timeout is not in TAP's '# fail' count (node 22), so '# fail 0' means only timeouts failed. At most three
// files are retried, each once (3 × 8 s), to stay inside the job's 4 minutes (.github/workflows/pages.yml).
if (status && late.length) {
  const onlyTimeouts = late.length === failed.length && !/^# fail [1-9]/m.test(said), retry = late.slice(0, 3);
  console.log(`# over ${limit / 1000} s, once more alone (${(alone / 1000).toFixed(1)} s, the Mac ${busy.toFixed(1)}× busy): ${retry.join(' ')}${late.length > retry.length ? ` (not retried: ${late.slice(3).join(' ')})` : ''}`);
  let passed = late.length === retry.length;
  for (const f of retry) if (runIn(alone, [f], '--test-concurrency=1') !== 0) passed = false;
  if (passed && onlyTimeouts) status = 0;
  console.log(passed ? (onlyTimeouts ? '# all right alone' : '# the late files are all right alone; other failures remain') : '# still too slow, or failed');
}
process.exit(status);
