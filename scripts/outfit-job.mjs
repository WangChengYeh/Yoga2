// The host's work for one uploaded picture (report-server/outfits.py; src/outfits/README.md 「客製化」): a coach's own picture that an AI has dressed
// anew → the top and the trousers in it, as garments the app puts on.
//   node scripts/outfit-job.mjs <picture> <folder> <coach id> [--glb <out.glb>]      --glb: that coach's GLB with the clothes in it (scripts/coach/glb-wear.mjs); writes <folder>/result.json: { top?: { …lengths, picture: base64 webp }, bottom?: {…}, notes }
// Nothing in the repository is written, and nothing is sent anywhere; the caller deletes the folder.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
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
const result = { notes: [] };
for (const kind of ['top', 'bottom']) {
  const r = spawnSync(blender, ['-b', '--factory-startup', '--python-exit-code', '1', '--python', join(root, 'scripts/coach/read_clothes.py'), '--', out, kind, join(out, 'reference.json')], { encoding: 'utf8', timeout: 150000 });
  if (!/CLOTHES_OK/.test(r.stdout || '')) { result.notes.push(`${kind}: ${(`${r.stderr}${r.stdout}`.match(/COACH_FAIL (.*)$/m) || [0, 'not read'])[1]}`); continue; }
  const { lengths, notes } = JSON.parse(await readFile(join(out, `${kind}.json`), 'utf8')); result[kind] = { kind, ...lengths, picture: (await readFile(join(out, `${kind}.webp`))).toString('base64') }; result.notes.push(...notes);
}
if (!result.top && !result.bottom) stop('clothes', result.notes.join('; ') || 'no clothes found');
await writeFile(join(out, 'result.json'), JSON.stringify(result));
if (glb) { const c = COACHES.find(x => x.id === coach), { notes, ...wear } = result; const own = await readFile(join(root, c.file ? `public/coaches/${c.file}` : 'public/models/luna-v2.glb'));
  // The clothes drawn into her own pictures, so the file shows them wherever it is opened; and written in its notes too, for the app to give them their volume.
  let drawn = own; try { drawn = await bakeWear(own, wear); } catch (error) { console.log(`  note the clothes were not drawn into the file: ${String(error.message).slice(0, 120)}`); }
  await writeFile(resolve(glb), withWear(drawn, { coach, ...wear })); } console.log(`JOB_OK ${['top', 'bottom'].filter(k => result[k]).join(' ')}`);
