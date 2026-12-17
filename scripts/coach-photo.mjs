// npm run coach-photo -- <photo> <id> <name>      e.g.  npm run coach-photo -- ~/Downloads/cat.jpg orange 阿橘
// From a pet's photo to a coach: finds its eyes, nose and ears, reads its colours and the shape of its face, writes coaches/<id>.json, makes the
// GLB (npm run coach) and puts the photo's face and the coach's side by side (compare.jpg). All of it on this computer: the photo goes nowhere.
//   --eyes x,y x,y --nose x,y   where they are, 0 to 1 from the top left: for a computer that is no Mac, or when it found them wrong (an upright JPEG or PNG then)
//   --again                     read the photo again over a recipe that is there          --read   only the recipe, no GLB
import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findBlender, PACK } from './coach/tools.mjs';
import { checkRecipe } from './coach/recipe.mjs';

const root = fileURLToPath(new URL('../', import.meta.url)), args = process.argv.slice(2), stop = text => { console.error(text); process.exit(1); };
const flag = name => { const i = args.indexOf(name); if (i < 0) return false; args.splice(i, 1); return true; };
const points = (name, n) => { const i = args.indexOf(name); if (i < 0) return null; const got = args.splice(i, n + 1).slice(1).map(p => p.split(',').map(Number)); if (got.length < n || got.flat().some(v => !(v >= 0 && v <= 1)) || got.some(p => p.length !== 2)) stop(`${name}: ${n} × x,y, each 0 to 1 from the top left`); return got; };
const again = flag('--again'), only = flag('--read'), eyes = points('--eyes', 2), nose = points('--nose', 1), [photo, id, ...words] = args, name = words.join(' ').trim();
if (!photo || !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(id || '') || !name) stop('usage: npm run coach-photo -- <photo> <id> <name>\n  id: lower-case English (orange); name: what people call the coach (阿橘)');
const from = resolve(process.env.INIT_CWD || '.', photo), file = join(root, 'coaches', `${id}.json`), out = join(root, 'test-results/coach', `${id}-photo`);
if (!existsSync(from)) stop(`No such photo: ${from}`); if (existsSync(file) && !again) stop(`coaches/${id}.json is there already: choose another id, or --again to read the photo over it`);
const blender = findBlender(); if (!blender) stop('Something is not installed yet: sh scripts/ready.sh animal');
await rm(out, { recursive: true, force: true }); await mkdir(out, { recursive: true });

// Where the eyes are: told, or found by the Mac.
let at = null;
if (process.platform === 'darwin') {
  const r = spawnSync('xcrun', ['swift', join(root, 'scripts/coach/find_pet.swift'), from, out], { encoding: 'utf8', timeout: 180000 });
  try { const found = JSON.parse(r.stdout.trim().split('\n').at(-1)); if (found.error) stop('That file is no picture.'); at = found.points; if (found.animal && found.animal !== 'cat') stop(`This looks like a ${found.animal}. Only a cat is made so far (coaches/README.md D).`); } catch { if (!eyes) console.log(`  note the Mac could not look for the eyes: ${(r.stderr || '').trim().split('\n')[0].slice(0, 140)}`); }
}
if (!existsSync(join(out, 'photo.jpg'))) { if (!/\.(jpe?g|png)$/i.test(from)) stop('An upright JPEG or PNG, please.'); await copyFile(from, join(out, 'photo.jpg')); }
if (eyes) at = { ...at, left_eye: [...eyes[0], 1], right_eye: [...eyes[1], 1] }; if (nose) at = { ...at, nose: [...nose[0], 1] };
const missing = ['left_eye', 'right_eye', 'nose'].filter(k => !(at?.[k]?.[2] > .3));
if (missing.length) stop(`Not found in the photo: ${missing.join(', ')}. Look at ${join(out, 'photo.jpg')} and say where they are:\n  npm run coach-photo -- ${photo} ${id} ${name} --eyes x,y x,y --nose x,y      (0 to 1 from the top left)\nBest is a photo from the front, the whole face in it, by day.`);
await writeFile(join(out, 'points.json'), JSON.stringify(at));

const run = script => { const r = spawnSync(blender, ['-b', '--factory-startup', '--python-exit-code', '1', '--python', join(root, 'scripts/coach', script), '--', ...(script === 'read_photo.py' ? [out] : [out, join(root, 'test-results/coach', id, 'confirm.jpg')])], { encoding: 'utf8' }); if (!/_OK/.test(r.stdout || '')) stop(`  FAIL ${script}: ${(`${r.stderr}${r.stdout}`.match(/^\w*Error: .*$/m) || ['no answer'])[0]}`); };
run('read_photo.py');
const read = JSON.parse(await readFile(join(out, 'read.json'), 'utf8')), recipe = { name, animal: 'cat', pattern: read.pattern, colors: read.colors, shape: read.shape }, wrong = checkRecipe(recipe, PACK); if (wrong.length) stop(wrong.join('\n'));
await writeFile(file, JSON.stringify(recipe, null, 2) + '\n');
console.log(`  ok   read from the photo: ${read.pattern}, ${Object.entries(read.colors).map(([k, v]) => `${k} ${v}`).join(', ')}`); console.log(`       ${Object.entries(read.shape).map(([k, v]) => `${k} ${v}`).join(', ')}`); for (const n of read.notes) console.log(`  note ${n}`);
console.log(`  ok   coaches/${id}.json is written`); if (only) process.exit(0);
const made = spawnSync(process.execPath, [join(root, 'scripts/coach.mjs'), id], { stdio: 'inherit' }); if (made.status) process.exit(made.status);
run('compare_photo.py'); console.log(`\nThe photo and the coach side by side: test-results/coach/${id}/compare.jpg\nLook at it: what is least alike, change in coaches/${id}.json (coaches/README.md D), then npm run coach -- ${id}`);
