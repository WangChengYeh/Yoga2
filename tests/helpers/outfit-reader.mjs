// Preloaded only in the job's test process. Run the real CLI without Swift or Blender.
import childProcess from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { join } from 'node:path';

const steps = JSON.parse(process.env.OUTFIT_TEST), spawn = childProcess.spawnSync;
Object.defineProperty(process, 'platform', { value: 'darwin' });
process.env.COACH_BLENDER = 'test-blender';
if (steps.elapsed != null) Object.defineProperty(performance, 'now', { value: () => steps.elapsed });
if (steps.glb) {
  process.env.CHROMIUM_BIN = 'test-chrome';
  childProcess.spawn = () => ({ kill: () => console.error('closed test-chrome') });
}
childProcess.spawnSync = (bin, args, options) => {
  if (bin === 'xcrun') {
    writeFileSync(join(args.at(-1), 'mask.png'), 'mask');
    return { status: 0, stdout: '{"person":{}}' };
  }
  if (bin === 'python3' && steps.glb) return { status: 3 }; // unsupported by narrow bake
  if (bin !== 'test-blender') throw new Error('unexpected program');
  const [out, kind] = args.slice(-3), step = steps[kind]?.shift() || 'ok';
  console.error(`read ${kind} ${options.timeout}`);
  if (step === 'timeout') {
    if (steps.elapsed != null) steps.elapsed += options.timeout;
    return spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { ...options, timeout: 25 });
  }
  if (step === 'absent') return { status: 0, stdout: `CLOTHES_ABSENT ${kind} no garment\n` };
  if (step === 'crash') return { status: 1, stderr: 'COACH_FAIL no cloth found in the photo', stdout: '' };
  if (step === 'signal') return { status: null, signal: 'SIGTERM', stdout: `CLOTHES_ABSENT ${kind} no garment\n` };
  const lengths = step === 'invalid' ? {} : kind === 'top' ? { hem: .4 } : { length: .34 };
  writeFileSync(join(out, `${kind}.json`), JSON.stringify({ lengths, notes: [] }));
  if (step !== 'missing') writeFileSync(join(out, `${kind}.webp`), 'image');
  return { status: step === 'badExit' ? 1 : 0, stdout: 'CLOTHES_OK {} []\n' };
};
syncBuiltinESMExports();
