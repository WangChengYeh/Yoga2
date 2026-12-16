// Every show's checklist (issue 218, the person: 「摔角場地異常安靜…所有的表演都要check list」).
// For each show with a soundtrack (public/shows/<id>/audio.mp3):
//   - the file is there and lasts as long as the show (30 s, ±0.5 s);
//   - it is as loud as the others on a phone speaker: loudness measured above 300 Hz (a phone's
//     speaker plays almost nothing below it), TARGET ±TOLERANCE LUFS. The wrestling ring was 8.6 dB
//     under the yoga show this way: most of its sound was the bass drum and bass line;
//   - no clipping: the loudest sample at most PEAK dBFS.
// node scripts/check-shows.mjs          prints the table, exit 1 if a show fails
// node scripts/check-shows.mjs --fix    brings each soundtrack to TARGET (gain, then a limiter),
//                                       rewrites its manifest entry, then repacks (pack-bundles.mjs)
import { execFileSync, spawnSync } from 'node:child_process';
import { readdir, readFile, writeFile, rename, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';

export const TARGET = -17, TOLERANCE = 1.5, PEAK = -1, SECONDS = 30;
const ROOT = 'public/shows';
// ffmpeg prints its measurements on stderr.
const ff = args => spawnSync('ffmpeg', ['-hide_banner', '-nostats', ...args, '-f', 'null', '-']).stderr.toString();
const probe = file => ff(['-i', file, '-af', 'volumedetect']);
export function measure(file) {
  const lufs = s => Number((s.match(/^\s+I:\s+(-?[\d.]+) LUFS/m) || [])[1]);
  const full = lufs(ff(['-i', file, '-af', 'ebur128=framelog=quiet']));
  const phone = lufs(ff(['-i', file, '-af', 'highpass=f=300:poles=2,highpass=f=300:poles=2,ebur128=framelog=quiet']));
  const v = probe(file), peak = Number((v.match(/max_volume: (-?[\d.]+) dB/) || [])[1]);
  const seconds = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString());
  return { full, phone, peak, seconds };
}
export const verdict = m => [
  ...(Math.abs(m.seconds - SECONDS) > .5 ? [`長度 ${m.seconds.toFixed(1)} 秒，不是 ${SECONDS} 秒`] : []),
  ...(!(Math.abs(m.phone - TARGET) <= TOLERANCE) ? [`手機喇叭聽到的音量 ${m.phone} LUFS，要 ${TARGET}±${TOLERANCE}`] : []),
  ...(!(m.peak <= PEAK + .05) ? [`最大音量 ${m.peak} dB，超過 ${PEAK} dB 會破音`] : []),
];

async function level(file, m) {
  const tmp = `${tmpdir()}/yoga2-level-${process.pid}.mp3`;
  let gain = TARGET - m.phone;
  for (let i = 0; i < 3; i++) {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', file, '-af', `volume=${gain.toFixed(2)}dB,alimiter=limit=${10 ** ((PEAK - 3) / 20)}:level=false:attack=3:release=60`, '-c:a', 'libmp3lame', '-b:a', '112k', tmp] /* MP3: open-source Chromium has no AAC */);
    const now = measure(tmp);
    if (Math.abs(now.phone - TARGET) <= .5) break;
    gain += TARGET - now.phone; // the limiter took some of it: ask for a little more
  }
  await rename(tmp, `${file}.leveled`);
}

async function rewriteManifest(id) {
  const path = `${ROOT}/${id}/manifest.json`, m = JSON.parse(await readFile(path, 'utf8'));
  for (const f of m.files) {
    const bytes = await readFile(`${ROOT}/${f.file}`);
    f.bytes = bytes.length; f.sha256 = createHash('sha256').update(bytes).digest('hex');
  }
  m.bytes = m.files.reduce((s, f) => s + f.bytes, 0);
  if (m.smallBytes != null) m.smallBytes = m.bytes; // a show's sound is the same file on phones
  await writeFile(path, JSON.stringify(m, null, 2) + '\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const fix = process.argv.includes('--fix');
  const ids = (await readdir(ROOT)).filter(id => existsSync(`${ROOT}/${id}/audio.mp3`)).sort();
  let bad = 0;
  console.log(`表演聲音檢查（目標：手機喇叭 ${TARGET}±${TOLERANCE} LUFS，最大 ${PEAK} dB，${SECONDS} 秒）`);
  for (const id of ids) {
    const file = `${ROOT}/${id}/audio.mp3`;
    let m = measure(file), problems = verdict(m);
    if (fix && problems.length && !problems.some(p => p.startsWith('長度'))) {
      const before = m.phone;
      await level(file, m); await rename(`${file}.leveled`, file); await rewriteManifest(id);
      m = measure(file); problems = verdict(m);
      console.log(`  ${id}: 調整 ${before} → ${m.phone} LUFS`);
    }
    bad += problems.length ? 1 : 0;
    console.log(`${problems.length ? '✗' : '✓'} ${id.padEnd(8)} 手機 ${String(m.phone).padStart(5)}  全頻 ${String(m.full).padStart(5)}  最大 ${String(m.peak).padStart(5)} dB  ${m.seconds.toFixed(1)} 秒${problems.length ? '  ' + problems.join('；') : ''}`);
  }
  if (fix) execFileSync('node', ['scripts/pack-bundles.mjs'], { stdio: 'inherit' });
  process.exit(bad ? 1 : 0);
}
