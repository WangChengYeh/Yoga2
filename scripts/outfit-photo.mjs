// npm run outfit-photo -- <photo> <id> <name> [--top | --bottom]      e.g.  npm run outfit-photo -- ~/Downloads/tee.jpg striped-tee 條紋上衣 --top
// From a photo of clothes to a garment every coach can put on (src/outfits/README.md): finds the clothes, lays the cloth out flat, measures sleeve, hem,
// neck and legs, writes public/outfits/<id>.webp and src/outfits/<id>.json, and has the three coaches try it on (test-results/outfits/<id>.jpg).
// The garment lying flat or hanging, or somebody wearing it from the front. All of it on this computer: the photo goes nowhere and is not kept.
//   neither --top nor --bottom: both are read from somebody wearing them, as <id>-top and <id>-bottom
//   --sleeve .5 --hem .1 --neck .05 --length .9 --waist .28 --loose .3      a length by hand, where the photo was read wrong
//   --mask <picture>   white where the clothes are: for a computer that is no Mac      --again   over a garment that is there
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findBlender } from './coach/tools.mjs';
import { tryOn } from './coach/try_on.mjs';

const root = fileURLToPath(new URL('../', import.meta.url)), args = process.argv.slice(2), stop = text => { console.error(text); process.exit(1); };
const flag = name => { const i = args.indexOf(name); if (i < 0) return false; args.splice(i, 1); return true; }, value = name => { const i = args.indexOf(name); return i < 0 ? null : args.splice(i, 2)[1]; };
const byHand = {}; for (const k of ['sleeve', 'hem', 'neck', 'wide', 'length', 'waist', 'loose']) { const v = value(`--${k}`); if (v === null) continue; if (!Number.isFinite(Number(v))) stop(`--${k}: a number`); byHand[k] = Number(v); }
const again = flag('--again'), top = flag('--top'), bottom = flag('--bottom'), mask = value('--mask'), [photo, id, ...words] = args, name = words.join(' ').trim(), both = top === bottom;
if (!photo || !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(id || '') || !name) stop('usage: npm run outfit-photo -- <photo> <id> <name> [--top | --bottom]\n  id: lower-case English (striped-tee); name: what people call it (條紋上衣)');
const here = p => resolve(process.env.INIT_CWD || '.', p), from = here(photo), out = join(root, 'test-results/outfits', id), kinds = both ? ['top', 'bottom'] : [top ? 'top' : 'bottom'], idOf = kind => (both ? `${id}-${kind}` : id), file = kind => join(root, 'src/outfits', `${idOf(kind)}.json`);
if (!existsSync(from)) stop(`No such photo: ${from}`); for (const kind of kinds) if (existsSync(file(kind)) && !again) stop(`src/outfits/${idOf(kind)}.json is there already: choose another id, or --again to read the photo over it`);
const blender = findBlender(); if (!blender) stop('Blender is not installed yet: sh scripts/ready.sh animal');
await rm(out, { recursive: true, force: true }); await mkdir(out, { recursive: true });

// What stands out from the background, and where somebody's joints are: macOS itself.
let person = {};
if (process.platform === 'darwin') {
  const r = spawnSync('xcrun', ['swift', join(root, 'scripts/coach/find_clothes.swift'), from, out], { encoding: 'utf8', timeout: 180000 });
  try { const found = JSON.parse(r.stdout.trim().split('\n').at(-1)); if (found.error) stop('That file is no picture.'); person = found.person; } catch { if (!mask) stop(`The Mac could not look at the photo: ${(r.stderr || '').trim().split('\n')[0].slice(0, 160)}`); }
}
if (!existsSync(join(out, 'photo.jpg'))) { if (!/\.(jpe?g|png)$/i.test(from)) stop('An upright JPEG or PNG, please.'); await copyFile(from, join(out, 'photo.jpg')); }
if (mask) await copyFile(here(mask), join(out, 'mask.png'));
if (!existsSync(join(out, 'mask.png'))) stop('The clothes do not stand out from what is behind them. A photo on a plain floor or wall of another colour is best; or --mask <picture>, white where the clothes are.');
if (both && !(person.neck_1_joint?.[2] > .3)) stop('Nobody is seen wearing it, so this is one garment: say --top or --bottom.');
await writeFile(join(out, 'person.json'), JSON.stringify(person));

const made = [];
for (const kind of kinds) {
  const r = spawnSync(blender, ['-b', '--factory-startup', '--python-exit-code', '1', '--python', join(root, 'scripts/coach/read_clothes.py'), '--', out, kind], { encoding: 'utf8' });
  if (!/CLOTHES_OK/.test(r.stdout || '')) stop(`  FAIL ${(`${r.stderr}${r.stdout}`.match(/COACH_FAIL .*$/m) || `${r.stderr}${r.stdout}`.match(/^\w*Error: .*$/m) || ['no answer'])[0]}`);
  const { lengths, worn, notes } = JSON.parse(await readFile(join(out, `${kind}.json`), 'utf8')), picture = await readFile(join(out, `${kind}.webp`)), own = Object.keys(lengths).concat('loose');
  const garment = { name: both ? `${name}${kind === 'top' ? '上衣' : '褲子'}` : name, kind, sha: createHash('sha256').update(picture).digest('hex').slice(0, 12), bytes: picture.length, ...lengths, ...Object.fromEntries(Object.entries(byHand).filter(([k]) => own.includes(k))) };
  await mkdir(join(root, 'public/outfits'), { recursive: true }); await writeFile(join(root, 'public/outfits', `${idOf(kind)}.webp`), picture); await writeFile(file(kind), JSON.stringify(garment, null, 2) + '\n'); made.push({ id: idOf(kind), ...garment });
  console.log(`  ok   ${idOf(kind)} (${worn ? 'worn by somebody' : 'lying flat'}, ${Math.round(picture.length / 1024)} KB): ${Object.entries(garment).filter(([, v]) => typeof v === 'number').filter(([k]) => k !== 'bytes').map(([k, v]) => `${k} ${v}`).join(', ')}`); for (const n of notes) console.log(`  note ${n}`);
}
const lists = spawnSync(process.execPath, [join(root, 'scripts/build-levels-index.mjs')], { stdio: 'inherit', cwd: root }); if (lists.status) process.exit(lists.status);
await tryOn(join(root, 'test-results/outfits', `${id}.jpg`), made, join(out, 'photo.jpg')); await rm(out, { recursive: true, force: true });
console.log(`\nTried on: test-results/outfits/${id}.jpg\nLook at it: a length that is wrong, say by hand (--sleeve, --hem, --neck, --length, --loose) with --again. Then npm run check.`); process.exit();
