// The unit tests (npm test). A file that takes over 5 s fails, so they stay fast (docs/TESTING.md). GitHub's shared
// machine is at times more than five times slower than a Mac, so there the same limit only catches what hangs.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const limit = process.env.GITHUB_ACTIONS ? 20000 : 5000, files = ['tests', 'tests/buildings'].filter(dir => existsSync(dir)).flatMap(dir => readdirSync(dir).filter(f => f.endsWith('.test.js')).sort().map(f => `${dir}/${f}`)) /* tests/buildings/<id>.test.js: a building's own */;
const tap = join(mkdtempSync(join(tmpdir(), 'yoga2-units-')), 'tap.txt');
const run = (these, ...more) => spawnSync(process.execPath, ['--test', `--test-timeout=${limit}`, ...more, ...process.argv.slice(2), ...these], { stdio: 'inherit' }).status ?? 1;
let status = run(files, '--test-reporter=tap', '--test-reporter-destination=stdout', '--test-reporter=tap', `--test-reporter-destination=${tap}`);
// On a busy computer a file can take over its time without being slow itself: those, if nothing else failed, once more, one by one.
const said = readFileSync(tap, 'utf8'); rmSync(dirname(tap), { recursive: true, force: true });
const failed = [...said.matchAll(/^not ok \d+ - (.*)\n[\s\S]*?failureType: '(\w+)'/gm)], late = failed.filter(([, name, why]) => why === 'testTimeoutFailure' && files.includes(name)).map(([, name]) => name);
if (status && late.length && late.length === failed.length) { console.log(`# over ${limit / 1000} s, once more alone: ${late.join(' ')}`); status = late.every(f => run([f], '--test-concurrency=1') === 0) ? 0 : 1; console.log(status ? '# still too slow, or failed' : '# all right alone'); }
process.exit(status);
