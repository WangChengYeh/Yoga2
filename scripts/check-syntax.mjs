// Reads every module of the app and the scripts without running it. In one process: starting Node once per file took 7 s.
import { readdirSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

if (!vm.SourceTextModule) process.exit(spawnSync(process.execPath, ['--experimental-vm-modules', '--no-warnings', fileURLToPath(import.meta.url)], { stdio: 'inherit' }).status ?? 1);
let wrong = 0;
for (const directory of ['src', 'scripts']) for (const name of readdirSync(directory, { recursive: true }).filter(file => /\.m?js$/.test(file))) {
  const file = `${directory}/${name}`;
  try { new vm.SourceTextModule(readFileSync(file, 'utf8'), { identifier: file }); } catch (error) { wrong++; console.error(`${file}: ${error.stack.split('\n    at ')[0]}\n`); }
}
if (wrong) process.exit(1);
console.log('All application and build scripts passed syntax checks.');
