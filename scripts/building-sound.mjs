// The music of a show written with show-kit/story.js, made from its `music` (src/buildings/README.md): no recording, no
// one's song. Writes public/shows/<id>/audio.mp3 as loud as the other shows on a phone (check-shows.mjs). Needs ffmpeg.
//   music: { mood: 'bright' | 'calm' | 'exciting' | 'mystery', bpm?, key?, hits: [[second, 'sound'], …] }
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile, rm, rename } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { measure, verdict, TARGET, PEAK } from './check-shows.mjs';

const SR = 44100, SECONDS = 30, N = SR * SECONDS, TAU = Math.PI * 2;
export const MOODS = {
  bright: { bpm: 116, key: 60, chords: [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14]], drum: .8, lead: 'pluck', pad: .12 },
  calm: { bpm: 76, key: 57, chords: [[0, 4, 7], [5, 9, 12], [-3, 0, 4], [7, 11, 14]], drum: .12, lead: 'bell', pad: .3 },
  exciting: { bpm: 132, key: 57, chords: [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]], drum: 1, lead: 'saw', pad: .14 },
  mystery: { bpm: 88, key: 55, chords: [[0, 3, 7], [1, 5, 8], [0, 3, 7], [-2, 1, 5]], drum: .25, lead: 'bell', pad: .32 },
};
const random = seed => () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const hz = m => 440 * 2 ** ((m - 69) / 12);
// [how long, sample(t, noise)]: what a hit sounds like.
export const HITS = {
  whistle: [.45, t => Math.sin(TAU * 2900 * t + 4 * Math.sin(TAU * 28 * t)) * Math.min(1, t / .02, (.45 - t) / .05) * .45],
  bell: [1.6, t => (Math.sin(TAU * 1046 * t) + .5 * Math.sin(TAU * 2093 * t * 1.003) + .3 * Math.sin(TAU * 3140 * t)) * Math.exp(-t * 3) * .4],
  sparkle: [.9, t => { const k = Math.floor(t / .07); return Math.sin(TAU * hz(84 + [0, 4, 7, 12, 16, 19, 24][Math.min(6, k)]) * t) * Math.exp(-(t - k * .07) * 14) * (k < 7 ? .4 : 0); }],
  clap: [.18, (t, n) => n * Math.exp(-t * 26) * .7],
  thud: [.35, (t, n) => (Math.sin(TAU * (60 * t + 4 * (1 - Math.exp(-t * 20)))) * Math.exp(-t * 12) + .35 * n * Math.exp(-t * 28)) * .9],
  drum: [.3, (t, n) => Math.sin(TAU * (170 * t + 1.5 * (1 - Math.exp(-t * 30)))) * Math.exp(-t * 14) * .9 + .15 * n * Math.exp(-t * 40)],
  splash: [1, (t, n) => n * Math.exp(-t * 4.5) * Math.min(1, t / .01) * .55],
  whoosh: [.5, (t, n) => n * Math.sin(Math.PI * t / .5) ** 2 * .35],
  pop: [.12, t => Math.sin(TAU * (400 * t + 900 * t * t * 4)) * Math.exp(-t * 30) * .8],
  cheer: [2.2, (t, n) => n * Math.sin(Math.PI * Math.min(1, t / 2.2)) * (.75 + .25 * Math.sin(TAU * 5 * t)) * .32],
};

/** What a show's music is made from: a show that asks (show-kit/play.js) has no length, so its music goes round. */
export const musicOf = show => (show.interactive ? { ...show.music, loop: true } : show.music);

export function render(music = {}) {
  const m = { ...(MOODS[music.mood] || MOODS.bright), ...Object.fromEntries(Object.entries(music).filter(([k]) => ['bpm', 'key'].includes(k))) }, mix = new Float32Array(N), noise = random(11), loop = Boolean(music.loop);
  // Going round: a whole number of bars, and what rings past the end is heard at the start.
  const beat = loop ? SECONDS / 4 / Math.round(SECONDS * m.bpm / 240) : 60 / m.bpm;
  const put = (at, dur, f, gain) => { const i0 = Math.round(at * SR), n = loop ? Math.round(dur * SR) : Math.min(Math.round(dur * SR), N - i0); for (let i = 0; i < n; i++) if (i0 + i >= 0) mix[(i0 + i) % N] += f(i / SR, noise()) * gain; };
  const leads = { pluck: (f, t) => (Math.sin(TAU * f * t) + .4 * Math.sin(TAU * 2 * f * t) + .2 * Math.sin(TAU * 3 * f * t)) * Math.exp(-t * 6), bell: (f, t) => (Math.sin(TAU * f * t) + .35 * Math.sin(TAU * 2.76 * f * t)) * Math.exp(-t * 2.6), saw: (f, t) => { let x = 0; for (let k = 1; k < 7; k++) x += Math.sin(TAU * f * k * t) / k; return x * .6 * Math.exp(-t * 5); } };
  const end = loop ? SECONDS - beat / 2 : SECONDS - 1.6, tune = random(music.mood === 'calm' ? 5 : 7); // the last moments ring out into the lesson
  for (let b = 0; b * beat < end; b++) {
    const t = b * beat, chord = m.chords[Math.floor(b / 4) % 4], root = m.key + chord[0] - 12;
    if (b % 4 === 0) for (const n of chord) put(t, beat * 4.3, x => Math.sin(TAU * hz(m.key + n) * x) * Math.min(1, x / .25) * Math.max(0, Math.min(1, (beat * 4.3 - x) / .4)), m.pad * .5);
    put(t, beat * .9, x => (Math.sin(TAU * hz(root) * x) + .45 * Math.sin(TAU * 2 * hz(root) * x)) * Math.exp(-x * 5), .22);
    put(t, .2, (x, n) => Math.sin(TAU * (55 * x + 3 * (1 - Math.exp(-x * 32)))) * Math.exp(-x * 14) + .04 * n * Math.exp(-x * 60), .5 * m.drum);
    if (b % 2) put(t, .16, (x, n) => n * Math.exp(-x * 26), .28 * m.drum);
    put(t + beat / 2, .05, (x, n) => n * Math.exp(-x * 70), .14 * m.drum);
    for (const half of [0, .5]) if (tune() > (half ? .1 : -.55)) { const n = m.key + 12 + chord[Math.floor((tune() + 1) * 1.49)]; put(t + half * beat, .9, x => leads[m.lead](hz(n), x), .2); }
  }
  for (const [at, name] of music.hits || []) { const [dur, f] = HITS[name] || (() => { throw new Error(`music.hits: no sound 「${name}」; there are ${Object.keys(HITS).join(', ')}`); })(); put(at, dur, f, .75); }
  const top = mix.reduce((p, x) => Math.max(p, Math.abs(x)), 1e-6), fade = SR * .8; for (let i = 0; i < N; i++) mix[i] = mix[i] / top * .9 * (loop ? 1 : Math.min(1, i / 400, (N - i) / fade));
  const out = Buffer.alloc(44 + N * 2); out.write('RIFF', 0); out.writeUInt32LE(36 + N * 2, 4); out.write('WAVEfmt ', 8); out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22); out.writeUInt32LE(SR, 24); out.writeUInt32LE(SR * 2, 28); out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34); out.write('data', 36); out.writeUInt32LE(N * 2, 40);
  for (let i = 0; i < N; i++) out.writeInt16LE(Math.round(mix[i] * 32000), 44 + i * 2); return out;
}

/** Makes the file, as loud as the others. Returns what a phone's speaker gives (LUFS). */
export async function buildingSound(id, music, root = 'public/shows') {
  const wav = `${tmpdir()}/yoga2-${id}-${process.pid}.wav`, mp3 = wav.replace('.wav', '.mp3'); await writeFile(wav, render(music)); let gain = 0, limit = PEAK - 1.5, m;
  for (let i = 0; i < 5; i++) {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-af', `volume=${gain.toFixed(2)}dB,alimiter=limit=${10 ** (limit / 20)}:level=false:attack=3:release=60`, '-t', String(SECONDS), '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '112k', mp3]);
    m = measure(mp3); if (Math.abs(m.phone - TARGET) <= .5 && m.peak <= PEAK) break; gain += TARGET - m.phone; if (m.peak > PEAK) limit -= m.peak - PEAK + .2; // the mp3's own ringing goes over the limiter
  }
  const bad = verdict(m); if (bad.length) throw new Error(`${id}: ${bad.join('；')}`);
  await mkdir(`${root}/${id}`, { recursive: true }); await rename(mp3, `${root}/${id}/audio.mp3`).catch(async () => { const { copyFile } = await import('node:fs/promises'); await copyFile(mp3, `${root}/${id}/audio.mp3`); await rm(mp3, { force: true }); }); await rm(wav, { force: true }); return m;
}
