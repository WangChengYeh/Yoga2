// The unit tests (npm test). A file that takes over 5 s fails, so they stay fast (docs/TESTING.md). GitHub's shared
// machine is at times more than five times slower than a Mac, so there the same limit only catches what hangs.
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';

const limit = process.env.GITHUB_ACTIONS ? 20000 : 5000, files = ['tests', 'tests/buildings'].flatMap(dir => readdirSync(dir).filter(f => f.endsWith('.test.js')).sort().map(f => `${dir}/${f}`)) /* tests/buildings/<id>.test.js: a building's own */;
process.exit(spawnSync(process.execPath, ['--test', `--test-timeout=${limit}`, ...process.argv.slice(2), ...files], { stdio: 'inherit' }).status ?? 1);
