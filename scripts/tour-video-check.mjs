#!/usr/bin/env node
// Checks a recorded Tour (scripts/tour-video.mjs) for bugs, by program (the person, 2026-12-19: 「影片有沒有bug?」「寫程式檢查」):
//   the picture   never stands still 8 s (the app hung; 3 to 8 s is listed: a held pose, waiting on the map), no black over 1 s;
//   the music     every show has it (a show is never silent for 3 s), each piece placed inside the video;
//   the voice     two lines never sound at once; lines cut more than 1 s early are listed (the app's own cancel, or a slow voice);
//   the tour      it walked every stop, and the video is as long as it says.
// npm run tour-video-check -- [folder]   (default ~/Documents/Claude/runs/tour-video): prints, writes check.json, exit 1 on a bug.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { pathToFileURL } from 'node:url';

export const LIMITS = Object.freeze({ freeze: 3, hung: 8, settle: 10, black: 1, quiet: 3, overlap: .1, cut: 1, length: 2 });

/** The phases from tour.json, or (older recordings) from tour.log's 「at 49s show house-1」 lines. */
export function phasesOf(tour, log = '') {
  if (Array.isArray(tour.phases)) return tour.phases;
  return [...log.matchAll(/ at (\d+(?:\.\d+)?)s (\w+) ?(\S*)/g)].map(m => ({ at: +m[1], phase: m[2], level: m[3] || null }));
}

/** events: { freezes: [[start, end]], blacks: [[start, end]], quiet: [[start, end]], duration }. → { bugs: [], notes: [] } */
export function judge(tour, events, phases = tour.phases || []) {
  const bugs = [], notes = [], L = LIMITS, end = tour.seconds;
  const spans = phases.map((p, i) => ({ ...p, from: p.at, to: phases[i + 1]?.at ?? end }));
  const during = t => spans.findLast(s => s.from <= t) || { phase: 'start', level: null };
  const where = t => { const s = during(t); return `${t.toFixed(1)} s (${s.phase}${s.level ? ' ' + s.level : ''})`; };
  if (!tour.tour || tour.tour.walked !== tour.tour.of || tour.tour.stopped) (tour.try ? notes : bugs).push(`the tour did not walk every stop: ${JSON.stringify(tour.tour)}`);
  if (Math.abs(events.duration - end) > L.length) bugs.push(`the video is ${events.duration.toFixed(1)} s, the recording says ${end} s`);
  for (const [a, b0] of events.freezes) { const b = Math.min(b0, end - L.settle), from = Math.max(a, L.settle); if (b - from >= L.freeze) (b - from >= L.hung ? bugs : notes).push(`the picture stands still ${(b - from).toFixed(1)} s at ${where(from)}`); } // not the start's loading nor the end
  for (const [a, b] of events.blacks) (b - a > L.black ? bugs : notes).push(`black ${(b - a).toFixed(2)} s at ${where(a)}`);
  if (!tour.music?.length) bugs.push('no music was recorded');
  for (const m of tour.music || []) if (!Number.isFinite(m.start) || m.start > end || m.start < -end) bugs.push(`music ${m.file || ''} placed at ${m.start} s: outside the video, so it is not heard`);
  for (const s of spans.filter(s => s.phase === 'show')) {
    for (const [a, b] of events.quiet) { const from = Math.max(a, s.from + 1), to = Math.min(b, s.to - 1); if (to - from >= L.quiet) bugs.push(`the show ${s.level} is silent ${(to - from).toFixed(1)} s from ${where(from)}: no music`); }
  }
  const lines = (tour.lines || []).filter(l => l.text.trim()), stop = l => l.cut ?? l.start + l.seconds;
  for (let i = 1; i < lines.length; i++) { const over = stop(lines[i - 1]) - lines[i].start; if (over > L.overlap) bugs.push(`two lines at once for ${over.toFixed(2)} s at ${where(lines[i].start)}: 「${lines[i - 1].text}」 and 「${lines[i].text}」`); }
  const cut = lines.filter(l => l.cut != null && l.start + l.seconds - l.cut > L.cut);
  if (cut.length) notes.push(`${cut.length} lines cut more than ${L.cut} s early, e.g. ${cut.slice(0, 3).map(l => `「${l.text}」 at ${where(l.start)}`).join(', ')}`);
  return { bugs, notes };
}

const pairs = (text, a, b) => { const s = [...text.matchAll(new RegExp(`${a}[:=] ?(-?[\\d.]+)`, 'g'))].map(m => +m[1]), e = [...text.matchAll(new RegExp(`${b}[:=] ?(-?[\\d.]+)`, 'g'))].map(m => +m[1]); return s.map((x, i) => [x, e[i] ?? Infinity]); };

/** Runs ffmpeg's detectors on the video: freezes, black, quiet (the whole mix under -45 dB). */
export async function detect(file) {
  const run = promisify(execFile), opts = { maxBuffer: 1 << 26 };
  const { stderr } = await run('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-vf', `freezedetect=n=0.001:d=${LIMITS.freeze},blackdetect=d=0.3`, '-af', `silencedetect=n=-45dB:d=${LIMITS.quiet}`, '-f', 'null', '-'], opts);
  const { stdout } = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]);
  return { freezes: pairs(stderr, 'freeze_start', 'freeze_end'), blacks: pairs(stderr, 'black_start', 'black_end'), quiet: pairs(stderr, 'silence_start', 'silence_end'), duration: +stdout };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = resolve(process.argv[2] || join(homedir(), 'Documents/Claude/runs/tour-video'));
  const tour = JSON.parse(readFileSync(join(dir, 'tour.json'), 'utf8')), log = existsSync(join(dir, 'tour.log')) ? readFileSync(join(dir, 'tour.log'), 'utf8') : '';
  const events = await detect(join(dir, 'tour.mp4')), { bugs, notes } = judge(tour, events, phasesOf(tour, log));
  writeFileSync(join(dir, 'check.json'), JSON.stringify({ checked: new Date().toISOString(), bugs, notes, events }, null, 1));
  for (const b of bugs) console.log('BUG ', b);
  for (const n of notes) console.log('note', n);
  console.log(bugs.length ? `${bugs.length} bugs (${join(dir, 'check.json')})` : `no bugs: ${tour.seconds} s, ${tour.lines.length} lines, ${tour.music.length} music`);
  process.exit(bugs.length ? 1 : 0);
}
