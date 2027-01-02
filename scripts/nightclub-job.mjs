#!/usr/bin/env node
// Nightclub made-to-order worker (mirroring scripts/outfit-job.mjs):
// Takes a player's custom song request JSON -> generates original Mandarin+English lyrics (all English when the theme has no
// Chinese in it: the person, 2026-12-31 「做一首英文的歌」) & Lyria 4 vocal MP3
// via `gemini-api` CLI -> loudness-normalizes with ffmpeg -> measures exact BPM/phase with measure-song-beat.py ->
// writes beat-locked choreography + karaoke song.json & song.mp3.
//
// Usage: node scripts/nightclub-job.mjs <request.json> <work_dir> <out_mp3> <out_song_json>
// Prints `JOB_OK <id>` on success or `JOB_FAIL <code>` on failure.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const STYLE_PROFILES = {
  diva:   { bpm: 124, label: '天后勁舞', genre: 'Mandopop EDM dance-pop diva anthem, bright synths, punchy four-on-the-floor kick, charismatic female vocal', sub: ['sweet', 'waack', 'spin', 'homerun', 'kpop'] },
  sweet:  { bpm: 118, label: '甜心舞', genre: 'Bubblegum C-pop sweetheart idol dance-pop, bouncy disco bass, sparkly chimes, cute energetic female vocal', sub: ['sweet', 'happy', 'waack', 'arms', 'homerun'] },
  kpop:   { bpm: 114, label: '韓系花漾舞', genre: 'K-pop elegance fusion electronic dance with shimmering guzheng plucks and modern 808 synth drop, crisp female vocal', sub: ['arms', 'kpop', 'diva', 'spin', 'kpop'] },
  hiphop: { bpm: 99,  label: '酷帥街舞', genre: 'Girl-crush trap-hop dance anthem, heavy sub-bass, crisp snare snaps, confident Mandarin+English female rap-pop vocal', sub: ['hiphop', 'diva', 'hit', 'hiphop', 'hiphop'] },
  waack:  { bpm: 126, label: '復古放克舞', genre: 'Retro 80s nu-disco funk dancefloor hit, slap bass, brass stabs, shimmering strings, soulful upbeat female vocal', sub: ['waack', 'happy', 'diva', 'spin', 'homerun'] },
  latin:  { bpm: 105, label: '拉丁天后舞', genre: 'Bossa-reggaeton tropical Latin pop dance hit, dembow percussion, nylon acoustic guitar, warm sultry female vocal', sub: ['latin', 'spin', 'diva', 'latin', 'latin'] },
  club:   { bpm: 128, label: '冷酷 DJ 卡點舞', genre: 'Cool commanding Bass House club bounce DJ anthem, four-on-the-floor kick, rubbery wobble bass, sharp metallic stabs, icy confident female vocal', sub: ['club', 'hiphop', 'diva', 'club', 'club'] },
  dunhuang: { bpm: 85, label: '敦煌飛天舞', genre: 'Ethereal Silk Road Dunhuang classical electro-folk dance anthem, pipa plucks, bamboo flute, temple bells, slow cinematic sub-bass, soaring crystalline female vocal', sub: ['dunhuang', 'kpop', 'arms', 'dunhuang', 'dunhuang'] },
  captain: { bpm: 122, label: '艦長女團舞', genre: 'Sleek K-pop girl-group electro-pop & bass house concert anthem, punchy four-on-the-floor kick, glossy synth bass, crisp snare claps, rising siren sweep, charismatic female idol vocal', sub: ['captain', 'diva', 'kpop', 'captain', 'captain'] },
  lyrical: { bpm: 96, label: '深情抒情舞', genre: 'Sweeping cinematic orchestral pop power ballad with Irish tin whistle, shimmering harp, grand piano, lush symphony strings, soaring emotional female vocal', sub: ['lyrical', 'arms', 'lyrical', 'lyrical', 'lyrical'] },
};

// An all-English song when the app is in English (request lang 'en': the person, 2026-12-31 「要注意語言選擇」) or the theme has
// no Chinese character in it; the style's genre loses its Mandarin words then.
export const englishOnly = (prompt, lang) => lang === 'en' || !/[\u3400-\u9fff\uf900-\ufaff]/.test(String(prompt));
const genreOf = (prof, english) => english ? prof.genre.replace(/Mandopop /g, '').replace(/C-pop/g, 'pop').replace(/Mandarin\+English /g, '') : prof.genre;

function findGeminiCli() {
  if (process.env.GEMINI_API_BIN && existsSync(process.env.GEMINI_API_BIN)) return process.env.GEMINI_API_BIN;
  const local = join(homedir(), '.local', 'bin', 'gemini-api');
  if (existsSync(local)) return local;
  return 'gemini-api';
}

function fail(code, detail = '') {
  if (detail) console.error(detail);
  console.log(`JOB_FAIL ${code}`);
  process.exit(1);
}

export function buildFallbackPlan(prompt, style, customTitle, lang) {
  const prof = STYLE_PROFILES[style] || STYLE_PROFILES.diva, english = englishOnly(prompt, lang);
  const shortTopic = prompt.replace(/[\r\n]+/g, ' ').trim().slice(0, english ? 32 : 12);
  if (english) {
    const topic = /[\u3400-\u9fff\uf900-\ufaff]/.test(shortTopic) ? '' : shortTopic; // a Chinese theme is not sung in an English song
    const title = (customTitle || topic || 'Neon Night').slice(0, 24);
    const lyrics = [
      [1.5, 8.2, topic ? `Tonight it's ${topic}, feel the beat!` : 'Tonight is the night, feel the beat!'], [8.2, 16.0, 'Neon lights are on, come and move with me'],
      [16.0, 23.8, 'Hands up high, shine with every drum'], [23.8, 31.2, 'Faster now, get ready, hold that beat!'],
      [31.2, 42.5, 'Step to the left, step to the right, all the way up'], [42.5, 53.5, 'Spin around, wave your hands, this stage is ours'],
      [53.5, 63.5, 'Draw a circle, freeze, and look at me'], [63.5, 68.0, 'Everybody jump!'], [68.0, 81.0, `${title}, the dance floor never stops!`],
    ];
    const musicPrompt = `${genreOf(prof, true)}, ${prof.bpm} BPM, energetic catchy English pop hook about "${prompt}", sung entirely in English, crystal clear studio mix, 80 seconds structure with intro, verse, pre-chorus build, 1-second beat-drop pause, explosive catchy chorus, bridge, and crisp finale.`;
    return { title, musicPrompt, lyrics };
  }
  const title = (customTitle || shortTopic || prof.label).slice(0, 24);
  const lyrics = [
    [1.5, 8.2, `今晚的主題：${shortTopic}，節拍準備好！`],
    [8.2, 16.0, `霓虹亮起來，跟著${shortTopic}一起搖擺`],
    [16.0, 23.8, `雙手舉高高，全場跟著鼓點閃耀`],
    [23.8, 31.2, `節奏加快，準備好卡點停一拍！`],
    [31.2, 42.5, `${shortTopic}閃耀全場，左一步右一步嗨到最高峰`],
    [42.5, 53.5, `轉個圈甩個手，今晚的舞台屬於我們！`],
    [53.5, 63.5, `雙手畫個圈，停頓一秒看鏡頭！`],
    [63.5, 68.0, `全場跳起來！`],
    [68.0, 81.0, `${title}，霓虹舞池熱情停不了！`],
  ];
  const musicPrompt = `${prof.genre}, ${prof.bpm} BPM, energetic catchy Douyin-style Mandarin and English pop hook about "${prompt}", crystal clear studio mix, 80 seconds structure with intro, verse, pre-chorus build, 1-second beat-drop pause, explosive catchy chorus, bridge, and crisp finale.`;
  return { title, musicPrompt, lyrics };
}

function planSongWithGemini(cli, prompt, style, customTitle, lang) {
  const prof = STYLE_PROFILES[style] || STYLE_PROFILES.diva, english = englishOnly(prompt, lang);
  const words = english ? 'English' : 'Mandarin+English';
  const instruction = [
    `Return ONLY valid JSON (no markdown fences) for an original ~80-second ${english ? 'all-English' : 'Mandarin+English'} dance pop song.`,
    `User theme: ${JSON.stringify(prompt)}`,
    `Dance style: ${style} (${prof.label}, target ${prof.bpm} BPM, genre: ${genreOf(prof, english)})`,
    customTitle ? `Preferred title: ${JSON.stringify(customTitle)}` : english ? 'Invent a catchy English title of 2-5 words.' : 'Invent a catchy 4-10 char Traditional Chinese title.',
    'Rules: 100% original, family-friendly, no artist/celebrity names or copyrighted lyrics.' + (english ? ' Every sung word is English; no Chinese at all.' : ''),
    `JSON schema: {"title": string, "musicPrompt": string (English production prompt for Lyria 4 including BPM, instruments, vibe, and concise singable ${words} chorus lyrics${english ? ', sung entirely in English' : ''}), "lyrics": [[startSec, endSec, "${english ? 'English' : 'Traditional Chinese'} caption line"], ...] (8-9 lines spanning 1.5s to 80s)}`,
  ].join('\n');
  const res = spawnSync(cli, ['generate', instruction, '--model', 'gemini-4-neon', '--stream=false'], { encoding: 'utf8', timeout: 45000 });
  if (res.status !== 0 || !res.stdout) return buildFallbackPlan(prompt, style, customTitle, lang);
  try {
    const raw = res.stdout.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
    const start = raw.indexOf('{'), end = raw.lastIndexOf('}');
    const parsed = JSON.parse(start >= 0 && end > start ? raw.slice(start, end + 1) : raw);
    const title = String(customTitle || parsed.title || '').trim().slice(0, 24) || buildFallbackPlan(prompt, style, customTitle, lang).title;
    const musicPrompt = String(parsed.musicPrompt || '').trim();
    const lyrics = Array.isArray(parsed.lyrics)
      ? parsed.lyrics
        .filter(x => Array.isArray(x) && x.length >= 3 && Number.isFinite(Number(x[0])) && Number.isFinite(Number(x[1])) && String(x[2]).trim())
        .map(([a, b, text]) => [+Number(a).toFixed(2), +Number(b).toFixed(2), String(text).trim().slice(0, 48)])
      : [];
    if (!musicPrompt || lyrics.length < 4) return buildFallbackPlan(prompt, style, customTitle, lang);
    return { title, musicPrompt, lyrics };
  } catch {
    return buildFallbackPlan(prompt, style, customTitle, lang);
  }
}

export function buildSections(style, duration) {
  const prof = STYLE_PROFILES[style] || STYLE_PROFILES.diva;
  const [intro, s2, s3, s4, s5] = prof.sub;
  const d = Math.max(20, Number(duration) || 80);
  const at = frac => +(d * frac).toFixed(2);
  return [
    { start: 0, end: at(0.10), style: intro, beatOff: 0 },
    { start: at(0.10), end: at(0.28), style, beatOff: 0 },
    { start: at(0.28), end: at(0.36), style: s2, beatOff: 4 },
    { start: at(0.36), end: at(0.38), style, freezeBeat: 10 },
    { start: at(0.38), end: at(0.50), style, beatOff: 12 },
    { start: at(0.50), end: at(0.64), style: s2, beatOff: 16 },
    { start: at(0.64), end: at(0.74), style: s3, beatOff: 4 },
    { start: at(0.74), end: at(0.76), style, freezeBeat: 6 },
    { start: at(0.76), end: at(0.81), style: s4, beatOff: 8 },
    { start: at(0.81), end: at(0.92), style, beatOff: 12 },
    { start: at(0.92), end: at(0.97), style: s5, beatOff: 16 },
    { start: at(0.97), end: +(d + 1).toFixed(2), style, ending: true },
  ];
}

function scaleLyrics(lyrics, duration) {
  if (!lyrics.length) return [];
  const lastEnd = Math.max(...lyrics.map(l => l[1]), 1);
  const target = Math.max(15, duration - 1.2);
  const ratio = lastEnd > duration ? target / lastEnd : 1;
  return lyrics.map(([a, b, text]) => [+(a * ratio).toFixed(2), +(Math.min(duration - 0.3, b * ratio)).toFixed(2), text]).filter(([a, b]) => b > a);
}

async function main() {
  const [reqPath, workDir, outMp3, outSong] = process.argv.slice(2);
  if (!reqPath || !workDir || !outMp3 || !outSong) fail('host', 'Missing arguments');
  const req = JSON.parse(await readFile(reqPath, 'utf8'));
  const id = String(req.id || '');
  const prompt = String(req.prompt || '').trim();
  const style = STYLE_PROFILES[req.style] ? req.style : 'diva';
  const customTitle = String(req.title || '').trim(), lang = req.lang === 'en' ? 'en' : 'zh';
  if (!id || !prompt) fail('badJson', 'Invalid request payload');

  await mkdir(workDir, { recursive: true });
  const cli = findGeminiCli();
  const plan = planSongWithGemini(cli, prompt, style, customTitle, lang);
  const rawMp3 = join(workDir, 'raw.mp3');

  const gen = spawnSync(cli, ['music', plan.musicPrompt, '--model', 'lyria-4', '--out', rawMp3], { encoding: 'utf8', timeout: 180000 });
  if (gen.status !== 0 || !existsSync(rawMp3)) fail('music', gen.stderr || gen.stdout || 'Lyria 4 generation failed');

  // Loudness-normalize to -17 LUFS 128k stereo MP3 matching Yoga2's built-in Nightclub songs
  const norm = spawnSync('ffmpeg', [
    '-y', '-v', 'error', '-i', rawMp3,
    '-af', 'loudnorm=I=-17:TP=-2.0:LRA=7',
    '-c:a', 'libmp3lame', '-b:a', '128k', '-ar', '44100', '-ac', '2',
    outMp3,
  ], { encoding: 'utf8', timeout: 60000 });
  if (norm.status !== 0 || !existsSync(outMp3)) fail('music', norm.stderr || 'ffmpeg normalize failed');

  // Measure real BPM, beat-0 phase, and duration
  const beatRes = spawnSync('python3', [join(ROOT, 'scripts', 'measure-song-beat.py'), outMp3, '--json'], { encoding: 'utf8', timeout: 60000 });
  let bpm = STYLE_PROFILES[style].bpm, phase = 0.05, duration = 80;
  if (beatRes.status === 0 && beatRes.stdout) {
    try {
      const m = JSON.parse(beatRes.stdout);
      if (Number.isFinite(m.bpm)) bpm = m.bpm;
      if (Number.isFinite(m.phase)) phase = m.phase;
      if (Number.isFinite(m.duration)) duration = +m.duration.toFixed(2);
    } catch { /* keep defaults */ }
  }

  const song = {
    id,
    title: plan.title,
    style,
    bpm,
    phase,
    duration,
    sections: buildSections(style, duration),
    lyrics: scaleLyrics(plan.lyrics, duration),
  };
  await writeFile(outSong, JSON.stringify(song, null, 2), 'utf8');
  console.log(`JOB_OK ${id}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(err => fail('host', err?.stack || String(err)));
}
