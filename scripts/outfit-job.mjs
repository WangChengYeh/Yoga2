// The host's work for one uploaded picture (report-server/outfits.py; src/outfits/README.md 「客製化」): a coach's own picture that an AI has dressed
// anew → the top and the trousers in it, as garments the app puts on.
//   node scripts/outfit-job.mjs <picture> <folder> <coach id> [--glb <out.glb>]      --glb: that coach's GLB with the clothes in it (scripts/coach/glb-wear.mjs); writes <folder>/result.json: { top?: { …lengths, picture: base64 webp }, bottom?: {…}, notes }
// Nothing in the repository is written, and nothing is sent anywhere; the caller deletes the folder.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findBlender } from './coach/tools.mjs';
import { withWear } from './coach/glb-wear.mjs';
import { bakeWear } from './coach/bake-wear.mjs';
import { narrowBakeArgs, narrowBakeResult } from './coach/narrow-bake.mjs';
import { COACHES } from '../src/coach/model/coaches.js';

const bake = process.argv.includes('--bake'); if (bake) process.argv.splice(process.argv.indexOf('--bake'), 1);
const root = fileURLToPath(new URL('../', import.meta.url)), at = process.argv.indexOf('--glb'), glb = at < 0 ? null : process.argv.splice(at, 2)[1], [photo, folder, coach] = process.argv.slice(2), stop = (code, text) => { console.log(`JOB_FAIL ${code} ${text}`); process.exit(1); };
if (!photo || !folder || !coach) stop('usage', 'node scripts/outfit-job.mjs <picture> <folder> <coach id>');
if (bake && (!glb || coach !== 'luna')) stop('usage', '--bake needs --glb and the Luna coach');
const reference = JSON.parse(await readFile(join(root, 'scripts/coach/reference.json'), 'utf8'))[coach]; if (!reference) stop('coach', `no such coach: ${coach}`);
const out = resolve(folder), blender = findBlender(); if (!blender) stop('host', 'Blender is not installed'); if (process.platform !== 'darwin') stop('host', 'needs a Mac'); await mkdir(out, { recursive: true });
const found = spawnSync('xcrun', ['swift', join(root, 'scripts/coach/find_clothes.swift'), resolve(photo), out], { encoding: 'utf8', timeout: 120000 }); let person = {};
try { const read = JSON.parse(found.stdout.trim().split('\n').at(-1)); if (read.error) stop('picture', 'that file is no picture'); person = read.person; } catch { stop('picture', 'the picture could not be read'); }
if (!existsSync(join(out, 'mask.png'))) stop('background', 'nobody stands out from the background');
await copyFile(join(root, 'public/coaches', `${coach}-ref.jpg`), join(out, 'ref.jpg')); await writeFile(join(out, 'person.json'), JSON.stringify(person)); await writeFile(join(out, 'reference.json'), JSON.stringify(reference));
// Default narrow two-piece route for Luna GLBs. A clear unsupported style uses the regular reader.
const narrowArgs = narrowBakeArgs({ coach, glb: glb && resolve(glb), force: bake, script: join(root, 'scripts/coach/bake_wear.py'), folder: out, base: join(root, 'public/models/luna-v2.glb') });
if (narrowArgs) {
  const made = spawnSync('python3', narrowArgs, { encoding: 'utf8', timeout: 240000 });
  const disposition = narrowBakeResult(made, bake, existsSync(resolve(glb)));
  if (disposition === 'unsupported') {
    console.log('  narrow bake not applicable; using regular clothing reader');
  } else {
    if (disposition === 'failed') stop('host', (made.stderr || made.stdout || 'bake failed').trim().split('\n').at(-1));
    await writeFile(join(out, 'result.json'), JSON.stringify({ baked: true, notes: ['back inferred from front; mesh unchanged'] }));
    console.log('JOB_OK baked top bottom'); process.exit(0);
  }
}
// performance.now() includes picture preparation and any narrow bake. Leave the host time
// to collect the failure before its 420 s limit. A spawnSync timeout of zero means no limit.
function timeLeft() {
  const ms = Math.floor(420_000 - performance.now() - 1_000);
  if (ms <= 0) stop('host', 'outfit job timed out');
  return ms;
}

async function readGarment(kind) {
  const data = join(out, `${kind}.json`), image = join(out, `${kind}.webp`);
  const args = ['-b', '--factory-startup', '--python-exit-code', '1', '--python', join(root, 'scripts/coach/read_clothes.py'), '--', out, kind, join(out, 'reference.json')];
  for (let attempt = 1; attempt <= 2; attempt++) {
    const began = performance.now();
    const log = state => console.log(`OUTFIT_READ ${kind} ${attempt} ${((performance.now() - began) / 1000).toFixed(2)}s ${state}`);
    try {
      // A killed Blender may have written just one of the two files.
      await rm(data, { force: true });
      await rm(image, { force: true });
      const r = spawnSync(blender, args, { encoding: 'utf8', timeout: Math.min(150_000, timeLeft()), killSignal: 'SIGKILL' });
      if (r.error) throw r.error;
      if (r.signal || r.status !== 0) throw new Error(r.signal || `Blender exited ${r.status}`);
      const absent = r.stdout.match(/^CLOTHES_ABSENT (top|bottom) (.+)$/m);
      if (absent?.[1] === kind) {
        log('absent');
        return { notes: [`${kind}: ${absent[2]}`] };
      }
      if (!/^CLOTHES_OK\b/m.test(r.stdout)) throw new Error('no reader result');
      const { lengths, notes } = JSON.parse(await readFile(data, 'utf8'));
      const picture = await readFile(image, 'base64');
      const size = kind === 'top' ? lengths?.hem : lengths?.length;
      if (typeof lengths !== 'object' || Array.isArray(lengths) || !Number.isFinite(size) || !Array.isArray(notes) || !picture) throw new Error('incomplete reader result');
      log('ok');
      return { garment: { kind, ...lengths, picture }, notes };
    } catch (error) {
      const reason = error.code === 'ETIMEDOUT' ? 'timeout' : 'error';
      log(reason);
      if (attempt === 2) stop('host', `${kind} reader ${reason} after two attempts`);
    }
  }
}

const result = { notes: [] };
for (const kind of ['top', 'bottom']) {
  const { garment, notes } = await readGarment(kind);
  if (garment) result[kind] = garment;
  result.notes.push(...notes);
}
timeLeft();
if (!result.top && !result.bottom) stop('clothes', result.notes.join('; ') || 'no clothes found');
if (glb) { const c = COACHES.find(x => x.id === coach), { notes, ...wear } = result; const own = await readFile(join(root, c.file ? `public/coaches/${c.file}` : 'public/models/luna-v2.glb'));
  // The clothes drawn into her own pictures, so the file shows them wherever it is opened; and written in its notes too, for the app to give them their volume.
  const signal = AbortSignal.timeout(timeLeft());
  let drawn = own;
  try { drawn = await bakeWear(own, wear, signal); } catch (error) {
    if (signal.aborted) stop('host', 'outfit job timed out');
    console.log(`  note the clothes were not drawn into the file: ${String(error.message).slice(0, 120)}`);
  }
  timeLeft();
  await writeFile(resolve(glb), withWear(drawn, { coach, ...wear }));
}
timeLeft();
await writeFile(join(out, 'result.json'), JSON.stringify(result));
console.log(`JOB_OK ${['top', 'bottom'].filter(k => result[k]).join(' ')}`);
