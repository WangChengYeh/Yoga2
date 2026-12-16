// npm run building -- <id> [--no-pictures] [3,12.5,21]
// Everything one building needs after a change: the index, its sound and file list, the checks that concern it (in plain
// words), and pictures of it as the app draws it, in test-results/building/<id>/ (look at them: sheet.jpg first). Seconds after the id: pictures of the show at those seconds only.
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { levelIndex, buildingIndex } from './build-levels-index.mjs';

const args = process.argv.slice(2), id = args.find(a => !a.startsWith('--') && !/^[\d.,]+$/.test(a)), root = new URL('../', import.meta.url);
const say = (ok, text) => console.log(`${ok ? '  ok   ' : '  FAIL '}${text}`); let bad = 0; const fail = text => { bad++; say(false, text); };
if (!id || !existsSync(new URL(`src/shows/${id}.js`, root))) { console.error(id ? `No src/shows/${id}.js: npm run new-building -- ${id} <name> makes one.` : 'usage: npm run building -- <id>'); process.exit(1); }
await writeFile(new URL('src/levels/index.js', root), await levelIndex()); await writeFile(new URL('src/buildings/index.js', root), await buildingIndex());

// The show, checked without drawing it: what a phone would show is worked out from her bones.
const { checkStory } = await import('../tests/helpers/story-check.js'), { SHOWS } = await import('../src/levels/index.js');
let show; try { show = (await SHOWS[id]()).default; } catch (error) { fail(`src/shows/${id}.js does not load: ${error.message}`); process.exit(1); }
if (!show.story) console.log(`  ${id} is not written with show-kit/story.js: only the app's own tests check it`);
else { const found = await checkStory(show); for (const p of found) fail(p); if (!found.length) say(true, 'the show: poses, times, steps, jumps, captions, and she is in the picture'); }

// The sound, made again only when the music changed.
if (show.music) {
  const key = createHash('sha256').update(JSON.stringify(show.music)).update(await readFile(new URL('scripts/building-sound.mjs', root))).digest('hex').slice(0, 16), mp3 = new URL(`public/shows/${id}/audio.mp3`, root), manifest = new URL(`public/shows/${id}/manifest.json`, root);
  const now = existsSync(manifest) ? JSON.parse(await readFile(manifest, 'utf8')) : null;
  if (!existsSync(mp3) || now?.files?.[0]?.music !== key) {
    if (spawnSync('ffmpeg', ['-version']).error) { fail('ffmpeg is not installed, so the music cannot be made. Mac: brew install ffmpeg; Windows: winget install ffmpeg; Linux: sudo apt install ffmpeg'); }
    else try {
      const { buildingSound } = await import('./building-sound.mjs'), m = await buildingSound(id, show.music), bytes = await readFile(mp3);
      const files = [{ file: `${id}/audio.mp3`, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), source: 'scripts/building-sound.mjs, synthesized from the show\'s music; no recording', music: key }];
      await writeFile(manifest, JSON.stringify({ id, kind: 'show', bundled: true, bytes: bytes.length, files, smallBytes: bytes.length }, null, 2) + '\n');
      const { packBundles } = await import('./pack-bundles.mjs'); await packBundles(); say(true, `the music: made, ${m.phone} LUFS on a phone`);
    } catch (error) { fail(`the music: ${error.message}`); }
  } else say(true, 'the music: not changed');
}
// The building and the place, and the app's own rules for every level.
const t = spawnSync(process.execPath, ['--test', '--test-reporter=tap', 'tests/levels.test.js', 'tests/level-gates.test.js', 'tests/level-prefetch.test.js', 'tests/shows.test.js', 'tests/buildings.test.js', 'tests/layers.test.js', 'tests/versioned-imports.test.js'].filter(f => !f.startsWith('tests/') || existsSync(new URL(f, root))), { cwd: root, encoding: 'utf8' });
const wrong = [...t.stdout.matchAll(/^not ok \d+ - (.*)\n[\s\S]*?error: (?:\|-\n)?([\s\S]*?)\n\s+(?:code|name|stack):/gm)]; for (const [, name, why] of wrong) fail(`${name}: ${why.trim().split('\n').slice(0, 3).join(' ').slice(0, 260)}`);
if (!wrong.length) (t.status ? fail : s => say(true, s))(t.status ? `the app's tests: ${t.stdout.slice(-400)}` : 'the app\'s rules for levels, buildings, shows and their files');
if (!args.includes('--no-pictures')) {
  const when = args.find(a => /^[\d.,]+$/.test(a)), p = spawnSync(process.execPath, ['scripts/building-pictures.mjs', id, ...(when ? [when] : [])], { cwd: root, stdio: 'inherit' }); if (p.status) bad++;
  // A copy that goes with the pull request.
  else if (!bad && !when) { await mkdir(new URL('docs/buildings/', root), { recursive: true }); await copyFile(new URL(`test-results/building/${id}/sheet.jpg`, root), new URL(`docs/buildings/${id}.jpg`, root)); }
}
console.log(bad ? `\n${bad} to fix.` : '\nAll good. Look at the pictures before saying it is done.'); process.exit(bad ? 1 : 0);
