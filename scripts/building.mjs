// npm run building -- <id> [--no-pictures] [--app] [3,12.5,21]
// Everything one building needs after a change: the index, its sound and file list, the checks that concern it (in plain
// words), and pictures of it as the app draws it, in test-results/building/<id>/ (look at them: sheet.jpg first). Seconds after the id: pictures of the show at those seconds only.
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { writeLists } from './build-levels-index.mjs';
import { judge, changedHere } from './building-scope.mjs';
import { buildingSound, musicOf } from './building-sound.mjs';

const args = process.argv.slice(2), id = args.find(a => !a.startsWith('--') && !/^[\d.,]+$/.test(a)), root = new URL('../', import.meta.url);
const say = (ok, text) => console.log(`${ok ? '  ok   ' : '  FAIL '}${text}`); let bad = 0; const fail = text => { bad++; say(false, text); };
const isShow = id && existsSync(new URL(`src/shows/${id}.js`, root)); // a building may have no show: straight to the lesson (its level says show: null, issue 2438)
if (!isShow && !(id && existsSync(new URL(`src/levels/${id}.js`, root)))) { console.error(id ? `No src/levels/${id}.js: npm run new-building -- ${id} <name> makes one.` : 'usage: npm run building -- <id>'); process.exit(1); }
// Made on an older version of the app (a fork, a clone of last month): its files ask for the kit by that version. Now by this one's.
const { version } = JSON.parse(await readFile(new URL('package.json', root), 'utf8'));
for (const dir of ['buildings', 'venues', 'shows']) { const f = new URL(`src/${dir}/${id}.js`, root); if (!existsSync(f)) continue; const was = await readFile(f, 'utf8'), is = was.replace(/(\.js\?v=)[\w.-]+/g, `$1${version}`); if (is !== was) await writeFile(f, is); }
// The interface it is written to (templates/building/api.json): the app keeps every version whose first number is its own.
const { now } = JSON.parse(await readFile(new URL('templates/building/api.json', root), 'utf8')), file = new URL(`src/levels/${id}.js`, root);
const api = existsSync(file) ? Number((await readFile(file, 'utf8')).match(/\bapi:\s*(\d+)/)?.[1] || 1) : 1;
if (api > Number(now.split('.')[0])) fail(`this building is written to interface ${api}, this app has ${now}: get the newest app (git pull)`); else say(true, `interface ${api} (this app: ${now})`);
// Only its own files are changed. --app: for the app's author, who changes both at once.
if (!args.includes('--app')) { const files = changedHere(root), found = files && judge(files); if (!files) console.log('  note which files are changed could not be looked at (no link to the app\'s main here); the pull request looks again'); if (found?.ids.includes(id)) { for (const [path, why] of found.outside) fail(`${path}: ${why}`); if (!found.outside.length) say(true, 'only its own files are changed'); } }
const isNew = () => { const files = changedHere(root); return !files || judge(files).ids.includes(id); };
await writeLists();

// The show, checked without drawing it: what a phone would show is worked out from her bones.
const { checkStory } = await import('../tests/helpers/story-check.js'), { SHOWS } = await import('../src/levels/index.js');
let show = {}; if (isShow) try { show = (await SHOWS[id]()).default; } catch (error) { fail(`src/shows/${id}.js does not load: ${error.message}`); process.exit(1); }
if (!isShow) {
  const { show: wants } = (await import(file)).default;
  if (wants) fail(`src/levels/${id}.js asks for the show 「${wants}」 and there is no src/shows/${wants}.js: write it, or show: null`); else console.log('  note no show (show: null): through the door she begins the lesson');
} else if (show.play) {
  // Every way through it, and every act.
  const { checkPlay } = await import('../tests/helpers/play-check.js'), { wrong, ways } = await checkPlay(show); for (const p of wrong) fail(p);
  if (!wrong.length) { say(true, 'the play: every way through it, its words, its acts, and she is in the picture'); console.log(`  note played 4,000 times by chance, it ends: ${Object.entries(ways).map(([t, n]) => `${t} ${(n * 100).toFixed(0)} %`).join(', ')}`); }
} else if (!show.story) console.log(`  ${id} is ${show.live ? 'a live game (src/flow/live-game.js)' : 'not written with show-kit/story.js'}: only the app's own tests check it`);
else { const found = await checkStory(show); for (const p of found) fail(p); if (!found.length) say(true, 'the show: poses, times, steps, jumps, captions, and she is in the picture'); }

// The sound, made again only when the music changed.
if (show.music) {
  const key = createHash('sha256').update(JSON.stringify(musicOf(show))).update(await readFile(new URL('scripts/building-sound.mjs', root))).digest('hex').slice(0, 16), mp3 = new URL(`public/shows/${id}/audio.mp3`, root), manifest = new URL(`public/shows/${id}/manifest.json`, root);
  const now = existsSync(manifest) ? JSON.parse(await readFile(manifest, 'utf8')) : null;
  if (!existsSync(mp3) || now?.files?.[0]?.music !== key) {
    if (spawnSync('ffmpeg', ['-version']).error) { fail('ffmpeg is not installed, so the music cannot be made. Mac: brew install ffmpeg; Windows: winget install ffmpeg; Linux: sudo apt install ffmpeg'); }
    else try {
      const m = await buildingSound(id, musicOf(show)), bytes = await readFile(mp3);
      const files = [{ file: `${id}/audio.mp3`, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), source: 'scripts/building-sound.mjs, synthesized from the show\'s music; no recording', music: key }];
      await writeFile(manifest, JSON.stringify({ id, kind: 'show', bundled: true, bytes: bytes.length, files, smallBytes: bytes.length }, null, 2) + '\n');
      const { packBundles } = await import('./pack-bundles.mjs'); await packBundles('public/shows', 'packs', [id]); say(true, `the music: made, ${m.phone} LUFS on a phone`);
    } catch (error) { fail(`the music: ${error.message}`); }
  } else say(true, 'the music: not changed');
}
await writeLists(); // again: the first sound has just made its list of files
// The building and the place, and the app's own rules for every level.
const t = spawnSync(process.execPath, ['--test', '--test-reporter=tap', 'tests/levels.test.js', 'tests/level-gates.test.js', 'tests/level-prefetch.test.js', 'tests/shows.test.js', 'tests/buildings.test.js', 'tests/layers.test.js', 'tests/versioned-imports.test.js', `tests/buildings/${id}.test.js`].filter(f => !f.startsWith('tests/') || existsSync(new URL(f, root))), { cwd: root, encoding: 'utf8' });
const wrong = [...t.stdout.matchAll(/^not ok \d+ - (.*)\n[\s\S]*?error: (?:\|-\n)?([\s\S]*?)\n\s+(?:code|name|stack):/gm)]; for (const [, name, why] of wrong) fail(`${name}: ${why.trim().split('\n').slice(0, 3).join(' ').slice(0, 260)}`);
const ran = Number(t.stdout.match(/^# pass (\d+)/m)?.[1] || 0);
if (!wrong.length) (t.status || !ran ? fail : s => say(true, s))(t.status || !ran ? `the app's tests did not run to the end: ${(t.stdout + t.stderr).slice(-400)}` : 'the app\'s rules for levels, buildings, shows and their files');
if (!args.includes('--no-pictures')) {
  const when = args.find(a => /^[\d.,]+$/.test(a)), p = spawnSync(process.execPath, ['scripts/building-pictures.mjs', id, ...(when ? [when] : [])], { cwd: root, stdio: 'inherit' }); if (p.status) bad++;
  // A copy that goes with the pull request: of a new building only. The guide has beach drawn to compare with, and its copy left here failed the check of one's own (issue 2438).
  else if (!bad && !when && isNew()) { await mkdir(new URL('docs/buildings/', root), { recursive: true }); await copyFile(new URL(`test-results/building/${id}/sheet.jpg`, root), new URL(`docs/buildings/${id}.jpg`, root)); }
}
console.log(bad ? `\n${bad} to fix.` : `\nAll good. Look at the pictures before saying it is done. Then: npm run building-commit -- ${id}`); process.exit(bad ? 1 : 0);
