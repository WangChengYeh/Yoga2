// Sound and picture check for a formal release (the person, 2026-12-14: 「要確保 show 都有完整聲音，教練語音都完整，畫面都沒有卡住」…麥克風應該要開啟，把全部只錄製，
// 就有完整聲音可以比對」): the phone's own microphone records what its speaker really played during each level's show,
// and every second of the show's music (public/shows/<id>/audio.mp3) must be found in the recording.
//
//   scripts/android-sound-check.sh            the Android app on the phone (the dev version)
//   node scripts/sound-check.mjs --attach=9334 [--levels=2,3] [--out=test-results/sound/app] [--break=10] [--listening=on]
//
// The recording is raw: no echo cancel, no noise suppression, no automatic gain (those would take the phone's own
// sound out). Listening for commands is off meanwhile unless --listening=on (the Android sound check passes it, #1636).
// A tone is played and recorded first: no tone heard means the volume or the microphone is wrong, and the run is
// void (exit 2), not a failure of the app. Writes per show: the recording (.webm), and result.json.
// --adb=PATH (scripts/android-sound-check.sh gives it): the media volume is read at the start and after each show. Turned
// by hand meanwhile (the Pixel, 2026-12-24, 05:45: 12 to 4, then all shows after it looked faint), the run is void and
// stops there: whoever turned it down wants it quiet, and the takes say nothing about the app.
import { NIGHT, STOP_PAGE, endAtNight, maySound } from './silent-page.mjs';
import { writeFile, mkdir, readFile } from 'node:fs/promises';
import { realpathSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mediaVolume } from './android-phone-parts.mjs';

const arg = (name, fallback) => process.argv.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const port = Number(arg('attach', 9334)), out = arg('out', 'test-results/sound/app');
const only = arg('levels', '').split(',').map(Number).filter(Boolean);
// --break=10: the check checking itself: the page's sound is suspended 3 s, 10 s into each show; those seconds must be reported missing.
const breakAt = Number(arg('break', 0));
const listening = arg('listening', 'off');
// --only=shows | voice (default both). voice: the coach's lines in a lesson in the 瑜伽館 (--lesson=1), each line
// cut from the recording, heard with this Mac's own recogniser (scripts/speech-file-tool.swift) and checked against
// what she was asked to say: most of it heard, and its end heard (a line cut off loses its end).
const onlyPart = arg('only', 'all'), lessonNo = Number(arg('lesson', 1));
// --cut=11: the check checking itself: the line she is saying 11 s into the lesson is cut off; it must be reported.
const cutAt = Number(arg('cut', 0));
// --freeze=12: the picture check checking itself: 12 s into each show the page is kept busy 1.2 s (a stuck frame) and the show held 3 s (she stands frozen).
const freezeAt = Number(arg('freeze', 0));
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---- the analysis (also used by tests/sound-check.test.js) ----
const RATE = 16000, FRAME = 1024, HOP = 800, BANDS = 24;   // 50 ms steps, 24 log-spaced bands 150 Hz – 7 kHz
/** Mono 16 kHz samples of any audio file (ffmpeg). */
export function decode(path) {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', path, '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
  return new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
}
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) {
      const ur = re[i + k], ui = im[i + k], vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci, vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
      re[i + k] = ur + vr; im[i + k] = ui + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
      const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } }
  }
}
/** Log band energies per 50 ms frame: [frames][BANDS], and loudness per frame (dB). */
export function bands(samples) {
  const edges = Array.from({ length: BANDS + 1 }, (_, k) => Math.round(150 * Math.pow(7000 / 150, k / BANDS) * FRAME / RATE));
  const win = Float32Array.from({ length: FRAME }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / FRAME));
  const frames = [], loud = [];
  for (let s = 0; s + FRAME <= samples.length; s += HOP) {
    const re = new Float64Array(FRAME), im = new Float64Array(FRAME); let e = 0;
    for (let i = 0; i < FRAME; i++) { re[i] = samples[s + i] * win[i]; e += samples[s + i] ** 2; }
    fft(re, im); const v = new Float64Array(BANDS);
    for (let b = 0; b < BANDS; b++) { let p = 1e-10; for (let k = edges[b]; k < Math.max(edges[b + 1], edges[b] + 1); k++) p += re[k] ** 2 + im[k] ** 2; v[b] = Math.log10(p); }
    frames.push(v); loud.push(10 * Math.log10(e / FRAME + 1e-12));
  }
  return { frames, loud };
}
// Each band's loudness over time with its own average taken out (the speaker and the room change the balance of the
// bands, not their rises and falls).
function contour(frames) {
  const mean = new Float64Array(BANDS); for (const v of frames) for (let b = 0; b < BANDS; b++) mean[b] += v[b] / frames.length;
  return frames.map(v => v.map((x, b) => x - mean[b]));
}
const corr = (a, b) => { let sa = 0, sb = 0, sab = 0, saa = 0, sbb = 0, n = a.length; for (let i = 0; i < n; i++) { sa += a[i]; sb += b[i]; } const ma = sa / n, mb = sb / n; for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; sab += x * y; saa += x * x; sbb += y * y; } return saa && sbb ? sab / Math.sqrt(saa * sbb) : 0; };
function blockCorr(R, Q, from, to, lag) {
  const a = [], b = [];
  for (let i = from; i < to; i++) { const j = i + lag; if (j < 0 || j >= Q.length) continue; for (let k = 0; k < BANDS; k++) { a.push(R[i][k]); b.push(Q[j][k]); } }
  return a.length ? corr(a, b) : 0;
}
/**
 * Generalised cross-correlation with phase transform (GCC-PHAT): how well b matches a, shifted by each lag. The
 * phases of every frequency must line up, so a phone speaker's colour, a room's echo and noise matter little, and
 * a beat that repeats does not fool it (the loudness alone did: 「athlete」 was found one beat off).
 * Returns the correlation for lags minLag…maxLag samples (b later than a by lag).
 */
function gccPhat(a, b, minLag, maxLag) {
  let n = 1; while (n < a.length + b.length) n <<= 1;
  const ar = new Float64Array(n), ai = new Float64Array(n), br = new Float64Array(n), bi = new Float64Array(n);
  ar.set(a); br.set(b); fft(ar, ai); fft(br, bi);
  for (let k = 0; k < n; k++) { const re = br[k] * ar[k] + bi[k] * ai[k], im = bi[k] * ar[k] - br[k] * ai[k], m = Math.hypot(re, im) || 1; ar[k] = re / m; ai[k] = -im / m; }
  fft(ar, ai);   // the conjugate trick: the inverse transform, unscaled
  const out = new Float64Array(maxLag - minLag + 1);
  for (let l = minLag; l <= maxLag; l++) out[l - minLag] = ar[((l % n) + n) % n] / n;
  return out;
}
const peakOf = c => { let at = 0; for (let i = 1; i < c.length; i++) if (c[i] > c[at]) at = i; const sorted = Float64Array.from(c, Math.abs).sort(), med = sorted[sorted.length >> 1] || 1e-9; return { at, peak: c[at], clarity: c[at] / med }; };

/**
 * Where the show's music is in the recording, and second by second whether it is there.
 * Returns { lag (s), clarity, blocks: [{ at (s), loud, faint (the music there is almost only bass), found, clarity, lagS }], missing: [s…], coverage, drift (s) }.
 */
export function compare(reference, recording, { blockS = .5, sure = 8, maybe = 5, aboveFloor = 10, quiet = 20, slack = .1, bass = 22 } = {}) {
  // The whole show first: where it starts in the take (anywhere: walking to the door takes 5–20 s).
  const whole = peakOf(gccPhat(reference, recording, 0, Math.max(0, recording.length - Math.round(reference.length / 2))));
  const lag = whole.at, B = Math.round(blockS * RATE), S = Math.round(slack * RATE), r = bands(reference), maxRef = Math.max(...r.loud), blocks = [];
  // What the phone's small speaker can play of the music: its bands from 500 Hz up, per frame.
  const mid = Math.ceil(BANDS * Math.log(500 / 150) / Math.log(7000 / 150)), highs = r.frames.map(v => 10 * Math.log10(v.slice(mid).reduce((sum, x) => sum + 10 ** x, 0))), maxHighs = highs.reduce((x, y) => Math.max(x, y), -200);
  // The room's own level: the quietest tenth of the take. A second that holds only that is silence.
  const q = bands(recording), floor = [...q.loud].sort((x, y) => x - y)[Math.floor(q.loud.length / 10)] ?? -120;
  for (let from = 0; from < reference.length; from += B) {
    const piece = reference.subarray(from, Math.min(reference.length, from + B));
    const fi = Math.floor(from / HOP), ti = Math.ceil((from + piece.length) / HOP), loud = Math.max(-200, ...r.loud.slice(fi, ti)) > maxRef - quiet;   // the soft passages are not judged
    const faint = Math.max(-200, ...highs.slice(fi, ti)) < maxHighs - bass;
    // The same second in the take, ±slack around where the whole show says it is.
    const start = Math.max(0, from + lag - S), window = recording.subarray(start, Math.min(recording.length, from + lag + piece.length + S));
    const p = window.length > piece.length ? peakOf(gccPhat(piece, window, 0, window.length - piece.length)) : { at: 0, clarity: 0 };
    const wf = Math.floor(start / HOP), wt = Math.ceil((start + window.length) / HOP), recLoud = Math.max(-200, ...q.loud.slice(wf, wt));
    // Found: a clear match; or a weaker one where the take is clearly louder than the room (music under noise).
    const found = !loud || p.clarity >= sure || (p.clarity >= maybe && recLoud >= floor + aboveFloor);
    blocks.push({ at: +(from / RATE).toFixed(2), loud, faint, found, clarity: +p.clarity.toFixed(1), overFloorDb: +(recLoud - floor).toFixed(1), lagS: +((start + p.at - from) / RATE).toFixed(3) });
  }
  const loudBlocks = blocks.filter(b => b.loud), found = loudBlocks.filter(b => b.found);
  const firstLag = found[0]?.lagS ?? 0, lastLag = found.at(-1)?.lagS ?? 0;
  return { lag: +(lag / RATE).toFixed(3), clarity: +whole.clarity.toFixed(1), blocks, missing: loudBlocks.filter(b => !b.found).map(b => b.at), coverage: loudBlocks.length ? +(found.length / loudBlocks.length).toFixed(2) : 1, drift: +(lastLag - firstLag).toFixed(3) };
}
/**
 * A missing half second in which one of her lines begins or is being said, with the music found right before and right
 * after it, is music under her voice (about 20 dB louder on the phone), not a gap: 第 11 關 at 22 s, found when the same
 * show is played with her silent (2026-12-23). Two in a row, or none of her lines there, is still a gap.
 * lines: [{ start, end }] in seconds from the show's start. → { missing, covered }.
 */
export function coveredByHer({ blocks, missing }, lines, blockS = .5) {
  const covered = missing.filter(at => {
    const i = blocks.findIndex(b => b.at === at), near = [blocks[i - 1], blocks[i + 1]];
    return near.every(b => b?.found && b.loud) && lines.some(l => l.start < at + blockS && (l.end ?? l.start) > at);
  });
  return { missing: missing.filter(at => !covered.includes(at)), covered };
}
/**
 * A missing half second where the song itself is almost only bass, with the music found right before and right after it, is
 * not a gap: 第 6 關 at 24 s, the last of the K.O. dying away, 200–400 Hz, which the phone hardly plays. Three takes held it
 * at the same level, and two of them fell just under the mark (2026-12-23). Two in a row is still a gap. → { missing, faint }.
 */
export function onlyBass({ blocks, missing }) {
  const faint = missing.filter(at => { const i = blocks.findIndex(b => b.at === at); return blocks[i]?.faint && [blocks[i - 1], blocks[i + 1]].every(b => b?.found && b.loud); });
  return { missing: missing.filter(at => !faint.includes(at)), faint };
}
/**
 * Where the take falls silent while the song plays on, 50 ms by 50 ms: compare() alone let a 1 s gap pass (its half seconds
 * reach .1 s to each side and pick up the music there). Only the sound from 500 Hz up, which a phone's speaker plays. Silent:
 * within floorUp dB of the room for at least `least` s, and in it at least `need` moments where the song, as loud as it is
 * in the rest of the take, should have been `under` dB louder. The song's own pauses between beats prove nothing, so they
 * neither make a gap nor end one. A gap under her voice is not seen.
 * On 37 takes from the OnePlus (0.20.15-0.20.27) nothing is reported; with 1 s of them replaced by the room's sound, at ten
 * places each, 365 of 370 are (the other: 第 6 關 at 24.5 s, only bass).
 * → { gaps: [{ at, long }] (s), overRoom: how far the music is over the room (dB); under 15 the take is too quiet to judge }.
 */
export function silentGaps(reference, recording, lagS, { least = .7, need = 3, under = 12, floorUp = 8, soft = 28 } = {}) {
  const mid = Math.ceil(BANDS * Math.log(500 / 150) / Math.log(7000 / 150)), highs = x => bands(x).frames.map(v => 10 * Math.log10(v.slice(mid).reduce((sum, y) => sum + 10 ** y, 0)));
  const middle = a => [...a].sort((x, y) => x - y)[a.length >> 1] ?? NaN;
  const song = highs(reference), all = highs(recording), shift = Math.round(lagS * RATE / HOP), take = song.map((_, i) => all[i + shift]);
  const top = song.reduce((x, y) => Math.max(x, y), -200), room = [...all].sort((x, y) => x - y)[Math.floor(all.length / 10)] ?? NaN;
  const plain = song.map((v, i) => i).filter(i => song[i] > top - 22 && take[i] != null), gain = middle(plain.map(i => take[i] - song[i])), gaps = [];
  let from = -1, proof = 0;
  for (let i = 0; i <= song.length; i++) {
    if (i < song.length && take[i] < room + floorUp) { if (from < 0) { from = i; proof = 0; } if (song[i] > top - soft && take[i] < song[i] + gain - under) proof++; continue; }
    if (from >= 0 && (i - from) * HOP / RATE >= least && proof >= need) gaps.push({ at: +(from * HOP / RATE).toFixed(2), long: +((i - from) * HOP / RATE).toFixed(2) });
    from = -1;
  }
  return { gaps, overRoom: +(middle(plain.map(i => take[i])) - room).toFixed(1) };
}
/**
 * How long her voice is in a line's part of the recording (10 values a second, dB): from its first loud tenth to its last,
 * a pause at a comma (up to maxPause s) being part of the line. Counting only the loud tenths failed lines said to their
 * end, 「換邊，輕輕側彎。」 with .5 s of pause (12 of 16 on 0.20.15). A line that breaks off stays short.
 */
export function voicedSeconds(envelope, over, maxPause = .8) {
  let first = -1, last = -1, n = 0;
  envelope.forEach((v, i) => { if (!(v > over)) return; n += last >= 0 && i - last - 1 <= maxPause * 10 ? i - last : 1; if (first < 0) first = i; last = i; });
  return n / 10;
}
const plain = t => String(t).normalize('NFKC').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
function lcs(a, b) { const d = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1)); for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = a[i - 1] === b[j - 1] ? d[i - 1][j - 1] + 1 : Math.max(d[i - 1][j], d[i][j - 1]); return d[a.length][b.length]; }
/** A line she was asked to say against what the recogniser heard: { heard (share of its characters), end (its last characters heard), ok }. */
export function lineHeard(said, heard, { enough = .6, tail = 3 } = {}) {
  const a = plain(said), b = plain(heard);
  if (!a) return { heard: 1, end: true, ok: true };
  const share = lcs(a, b) / a.length, last = a.slice(-Math.min(tail, a.length)), end = lcs(last, b) >= 1;   // one of its last three: a sound-alike may change the others (「前傾」 heard 「前妻」), a cut takes them all
  return { heard: +share.toFixed(2), end, ok: share >= enough && end };
}
/** Whether a recording holds the calibration tone (1 kHz). */
export function toneHeard(samples) {
  const { frames } = bands(samples), band = Math.round(BANDS * Math.log(1000 / 150) / Math.log(7000 / 150));
  let peak = -Infinity, floor = Infinity; for (const v of frames) { const rel = v[band] - Math.max(...v.filter((_, b) => Math.abs(b - band) > 2)); peak = Math.max(peak, rel); floor = Math.min(floor, rel); }
  return { heard: peak > 1, peak: +peak.toFixed(2) };
}

/** Was the media volume changed by somebody during the run? At the start and now, as mediaVolume gives them; one that could
 *  not be read says nothing. → 「12 to 4 of 25」, or null. */
export const volumeByHand = (start, now) => (start && now && start.now !== now.now ? `${start.now} to ${now.now} of ${now.most}` : null);

// ---- the run on the phone ----
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const byDay = () => { if (!maySound()) { console.error(NIGHT); process.exit(3); } }; byDay();
  await mkdir(out, { recursive: true });
  const target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page');
  if (!target) { console.error('No page to inspect.'); process.exit(1); }
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(ok => ws.addEventListener('open', ok, { once: true }));
  let id = 0; const waiting = new Map(); ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id) waiting.get(m.id)?.(m); });
  const send = (method, params = {}) => new Promise(ok => { const n = ++id; waiting.set(n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
  const page = async (body, timeout = 200000) => { const r = await send('Runtime.evaluate', { expression: `(async () => { ${body} })()`, awaitPromise: true, returnByValue: true, timeout }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result?.result?.value; };
  endAtNight(() => { console.error(NIGHT); send('Runtime.evaluate', { expression: STOP_PAGE }); setTimeout(() => process.exit(3), 500); });   // also in the middle of a show
  const tap = async () => { const box = await page(`const r=document.querySelector('canvas').getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2};`); for (const type of ['touchStart', 'touchEnd']) await send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchStart' ? [box] : [] }); };
  // The recorder lives in the page: raw microphone, one take at a time, handed back as base64.
  const REC = `window.__rec=window.__rec||{async start(){if(!this.stream)this.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false,channelCount:1}});this.chunks=[];this.r=new MediaRecorder(this.stream);this.r.ondataavailable=e=>e.data.size&&this.chunks.push(e.data);this.r.start(500);this.t0=performance.now();},
    async stop(){await new Promise(ok=>{this.r.onstop=ok;this.r.stop();});const b=new Blob(this.chunks,{type:this.r.mimeType});const s=new Uint8Array(await b.arrayBuffer());let t='';for(let i=0;i<s.length;i+=32768)t+=String.fromCharCode(...s.subarray(i,i+32768));return {type:b.type,data:btoa(t)};}};`;
  const save = async (name, take) => { const f = join(out, `${name}.${/ogg/.test(take.type) ? 'ogg' : 'webm'}`); await writeFile(f, Buffer.from(take.data, 'base64')); return f; };
  await page(`for(let i=0;i<240;i++){ if(window.__yoga2Levels && document.getElementById('loading').hidden) break; await new Promise(r=>setTimeout(r,500)); } return 1;`);
  await tap();   // the page may play sound only after a tap
  // The page's sound on (a person or a random-tap test may have left 「聲音：關」 saved), listening off so the recorder
  // has the microphone, every level open.
  const soundOn = await page(`const b=[...document.querySelectorAll('button')].find(x=>/聲音：/.test(x.textContent)); if(b&&/關/.test(b.textContent)){b.click(); await new Promise(r=>setTimeout(r,500));} return [...document.querySelectorAll('button')].find(x=>/聲音：/.test(x.textContent))?.textContent||null;`);
  console.log(`sound: ${soundOn}`);
  if (soundOn && /關/.test(soundOn)) { console.log('The page\'s sound could not be turned on.'); process.exit(2); }
  // #1636: --listening=on keeps listening for commands on, as people use it (the microphone nearly always on, the phone in
  // call mode on Android): the show's music must still come out of the speaker.
  await page(`const t=document.getElementById('voice-toggle'); if(${JSON.stringify(listening)}==='on'){if(t?.getAttribute('aria-pressed')!=='true')t?.click();}else if(t?.getAttribute('aria-pressed')==='true')t.click(); localStorage.setItem('yoga2.levels.v1', JSON.stringify({done:Object.fromEntries(window.__yoga2Levels.state.levels.map(l=>[l.id,{}])),last:null})); return 1;`);
  await page(REC + `window.__said=[];{const s=window.speechSynthesis;if(s&&!s.__probe){s.__probe=true;const sp=s.speak.bind(s);s.speak=u=>{const e={text:u.text,asked:performance.now()};window.__said.push(e);const os=u.onstart,oe=u.onend,ox=u.onerror;u.onstart=v=>{e.start=performance.now();return os?.call(u,v);};u.onend=v=>{e.end=performance.now();return oe?.call(u,v);};u.onerror=v=>{e.error=String(v?.error||'error');e.end=performance.now();return ox?.call(u,v);};return sp(u);};}} return 1;`);
  // Calibration: a 1 kHz tone through the page's own sound.
  await page(`await __rec.start(); await new Promise(r=>setTimeout(r,500)); const c=new AudioContext(); await c.resume(); const o=c.createOscillator(), g=c.createGain(); g.gain.value=.5; o.frequency.value=1000; o.connect(g).connect(c.destination); o.start(); await new Promise(r=>setTimeout(r,700)); o.stop(); await new Promise(r=>setTimeout(r,500)); c.close(); return 1;`);
  const toneFile = await save('calibration', await page(`return await __rec.stop();`));
  const tone = toneHeard(decode(toneFile));
  console.log(`${tone.heard ? 'ok  ' : 'VOID'} calibration tone recorded — ${JSON.stringify(tone)}`);
  const result = { startedAt: new Date().toISOString(), tone, shows: [] };
  if (!tone.heard) { await writeFile(join(out, 'result.json'), JSON.stringify(result, null, 2)); console.log('The microphone did not hear the phone: turn the volume up, quiet the room, and run again.'); process.exit(2); }
  if (onlyPart !== 'shows') {
    // In the 瑜伽館, one lesson from its start at normal speed, recorded whole.
    const plan = await page(`const L=window.__yoga2Levels; if(L.state.phase!=='map'){L.command({name:'back_to_map'}); for(let i=0;i<120&&L.state.phase!=='map';i++) await new Promise(r=>setTimeout(r,250));}
      const into=[...document.querySelectorAll('button')].find(b=>/進入瑜伽館/.test(b.textContent)); if(into){into.click(); for(let i=0;i<120&&!/離開瑜伽館/.test(document.body.innerText);i++) await new Promise(r=>setTimeout(r,250));}
      document.querySelector('[data-speed="1"]')?.click(); await new Promise(r=>setTimeout(r,800));
      await __rec.start(); window.__said=[]; const go=document.getElementById('stage-play'); if(/開始|繼續/.test(go?.textContent||''))go.click();
      await new Promise(r=>setTimeout(r,1500)); const m=/(\\d+):(\\d\\d)/.exec(document.getElementById('stage-lesson')?.textContent||''); return {t0:__rec.t0, seconds:m?(+m[1]*60+ +m[2]):70, label:document.getElementById('stage-lesson')?.textContent};`);
    if (cutAt) await page(`setTimeout(()=>window.speechSynthesis.cancel(),${Math.max(0, cutAt * 1000 - 1500)}); return 1;`);
    // The lesson, then 15 s more: her closing line comes when it ends.
    await page(`await new Promise(r=>setTimeout(r,${(plan.seconds + 15) * 1000})); return 1;`, (plan.seconds + 45) * 1000);
    const said = await page(`return window.__said.map(e=>({text:e.text, asked:e.asked-__rec.t0, start:e.start!=null?e.start-__rec.t0:null, end:e.end!=null?e.end-__rec.t0:null, error:e.error||null}));`);
    const file = await save('lesson-voice', await page(`return await __rec.stop();`));
    // Each line: from 0.3 s before it started to 1 s after it ended (the phone's speech comes a little late).
    const take = join(out, 'lesson-voice.wav'); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', file, '-ac', '1', '-ar', '16000', take]);
    const pieces = said.filter(e => e.start != null).map((e, i) => { const f = join(out, `line-${String(i + 1).padStart(2, '0')}.aiff`); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', take, '-ss', String(Math.max(0, (e.start - 300) / 1000)), '-to', String(((e.end ?? e.start + 8000) + 1000) / 1000), f]); return { ...e, file: f }; });
    execFileSync('swiftc', ['-parse-as-library', '-o', '.cache/speech-file-tool', 'scripts/speech-file-tool.swift']);
    const heard = pieces.length ? execFileSync('.cache/speech-file-tool', pieces.map(p => p.file), { maxBuffer: 1 << 24 }).toString().trim().split('\n').map(l => JSON.parse(l)) : [];
    // Three proofs a line was said whole (the recogniser alone drops words, mostly at a line's start, on lines the
    // recording shows were said in full): it ended by itself, it lasted as long as its characters need (0.15 s each;
    // a cut line is much shorter), and the recording holds her voice over most of it. The recogniser then only shows
    // it was the right line (20 % of its characters: it drops whole phrases at times).
    const samples = decode(take), envelope = []; for (let i = 0; i + 1600 <= samples.length; i += 1600) { let e = 0; for (let k = i; k < i + 1600; k++) e += samples[k] ** 2; envelope.push(10 * Math.log10(e / 1600 + 1e-12)); }
    const room = [...envelope].sort((x, y) => x - y)[Math.floor(envelope.length / 10)] ?? -90;
    const lines = pieces.map(p => {
      const got = heard.find(x => x.file === p.file)?.text || '', words = lineHeard(p.text, got, { enough: .3 }), chars = plain(p.text).length;
      const spokenS = p.end != null ? (p.end - p.start) / 1000 : 0, from = Math.floor(p.start / 100), to = Math.ceil(((p.end ?? p.start) + 600) / 100);
      const voiced = voicedSeconds(envelope.slice(from, to), room + 15);
      const ended = p.end != null && !p.error, longEnough = spokenS >= chars * .15, voicedEnough = voiced >= spokenS * .6;
      return { text: p.text, got, startS: +(p.start / 1000).toFixed(1), spokenS: +spokenS.toFixed(1), voicedS: +voiced.toFixed(1), ended, error: p.error, words: words.heard, ok: ended && longEnough && voicedEnough && words.heard >= .2 };
    });
    const unspoken = said.filter(e => e.start == null).map(e => e.text);
    const voiceOk = lines.length > 0 && lines.every(l => l.ok) && unspoken.length === 0;
    result.voice = { lesson: plan.label, lines, unspoken, ok: voiceOk };
    for (const l of lines) console.log(`  ${l.ok ? 'ok ' : 'BAD'} ${l.startS}s 「${l.text}」 ${l.spokenS} s said, ${l.voicedS} s of voice, recogniser: 「${l.got}」 (${Math.round(l.words * 100)} %)${l.ended ? '' : ' — did not end: ' + l.error}`);
    console.log(`${voiceOk ? 'ok  ' : 'FAIL'} the coach's lines in ${plan.label}: ${lines.filter(l => l.ok).length} of ${lines.length} heard whole${unspoken.length ? `, ${unspoken.length} never started` : ''} — ${file}`);
  }
  if (onlyPart === 'voice') { result.endedAt = new Date().toISOString(); result.ok = result.voice.ok; await writeFile(join(out, 'result.json'), JSON.stringify(result, null, 2)); ws.close(); process.exit(result.ok ? 0 : 1); }
  const levels = (await page(`return window.__yoga2Levels.state.levels.map((l,i)=>({number:i+1,id:l.id,name:l.name}));`));
  const { LEVELS, SHOWS } = await import('../src/levels/index.js');
  const adb = arg('adb', ''), volume = () => { if (!adb) return null; try { return mediaVolume(execFileSync(adb, ['shell', 'cmd media_session volume --stream 3 --get'], { timeout: 15000 }).toString()); } catch { return null; } };
  const volumeAtStart = volume();
  for (const level of levels) {
    byDay();   // a run begun by day stops when the evening comes
    const show = LEVELS.find(l => l.id === level.id)?.show; if (!show || (only.length && !only.includes(level.number))) continue;
    if ((await SHOWS[show]()).default.interactive) { console.log(`  --  ${level.name}: its show asks and has no length: not compared`); continue; }
    let reference; try { await readFile(`public/shows/${show}/audio.mp3`); reference = `public/shows/${show}/audio.mp3`; } catch { continue; }
    // 「去第 N 關」 from wherever she is: from a level the app goes out to the map first and walks on (back_to_map and
    // then go_level at once lost every other level while she was still walking out of the door).
    const steps = await page(`const L=window.__yoga2Levels; await __rec.start(); window.__goAt=Date.now(); window.__startPerf=null; L.command({name:'go_level',arguments:{number:${level.number}}});
      for(let i=0;i<600&&L.state.phase!=='show';i++) await new Promise(r=>setTimeout(r,250)); return {phase:L.state.phase,waits:L.showWaitsForTap};`);
    if (steps.waits) await tap();
    if (freezeAt) await page(`setTimeout(()=>{const t=performance.now();while(performance.now()-t<1200){} const L=window.__yoga2Levels; const p=L.state; setTimeout(()=>{L.holdShow?.(${freezeAt + 1.5}); setTimeout(()=>L.holdShow?.(null),3000);},500);},${freezeAt * 1000}); return 1;`);
    // The page's own 聲音 switch off for 3 s: the music goes silent while the show's time runs on.
    if (breakAt) await page(`const b=()=>[...document.querySelectorAll('button')].find(x=>/聲音：/.test(x.textContent)); setTimeout(()=>{b()?.click(); setTimeout(()=>b()?.click(),3000);},${breakAt * 1000}); return 1;`);
    // The picture's clock starts at the show's own start (its 'start' runtime event, as the music starts), not at the
    // tap: the frames before it are the show being got ready behind 「準備中…」 (#1940), not the show (issue 1903).
    // The picture while the show plays: every frame's gap (over 0.25 s a stutter, over 1 s stuck), and whether she
    // moves (her head, feet and hips on the screen every 0.5 s; the same for 2 s while the show runs is a frozen show:
    // a show's own holds are shorter, the workout's last flex is 1.6 s). Not while the picture is from her own eyes (camera.eyes,
    // 瞭望鐵塔's lift): the camera goes with her head, so her body stays where it is on the screen however she moves.
    const ended = await page(`const L=window.__yoga2Levels,t0=performance.now(),len=L.state.showSeconds||Infinity,gaps=[],still=[]; let last=performance.now(),run=true,pose=null,same=0,sameFrom=0;
      const begun=()=>{ if(window.__startPerf==null){ const ev=(JSON.parse(localStorage.getItem('yoga2.runtime.v1')||'{}').events||[]).filter(e=>e.type==='show'&&e.phase==='start'&&Date.parse(e.at)>=window.__goAt-1000).pop(); if(ev) window.__startPerf=performance.now()-Math.max(0,Date.now()-Date.parse(ev.at)); } return window.__startPerf; };
      const frame=()=>{const now=performance.now(),s=begun(); if(s!=null&&now>s){const dt=now-Math.max(last,s); if(dt>250)gaps.push({at:+((now-s)/1000).toFixed(1),ms:Math.round(dt)});} last=now; if(run)requestAnimationFrame(frame);}; requestAnimationFrame(frame);
      const look=setInterval(()=>{const p=L.showProbe?.(), s=begun(); if(!p||L.showWaitsForTap||s==null)return; if(L.fromEyes){same=0;pose=null;return;} const k=JSON.stringify([p.head,p.left,p.right,p.hips]); if(k===pose){if(!same)sameFrom=performance.now(); same++; if(same===4)still.push({at:+((sameFrom-s)/1000).toFixed(1)});}else{same=0;} pose=k;},500);
      const saidFrom=window.__said.length; for(let i=0;i<1600&&L.state.phase==='show';i++) await new Promise(r=>setTimeout(r,50)); const leftAt=performance.now(); run=false; clearInterval(look);
      const showS=(performance.now()-t0)/1000; await new Promise(r=>setTimeout(r,1500));
      await new Promise(r=>setTimeout(r,4000)); const lines=window.__said.slice(saidFrom).map(e=>({text:e.text, start:e.start!=null?+((e.start-leftAt)/1000).toFixed(2):null, end:e.end!=null?+((e.end-leftAt)/1000).toFixed(2):null, error:e.error||null})); return {lines, phase:L.state.phase, started:window.__startPerf!=null, toChangeS:window.__startPerf!=null?(leftAt-window.__startPerf)/1000:null, showS:Math.round(showS), stutters:gaps.filter(g=>g.ms<=1000), stuck:gaps.filter(g=>g.ms>1000), still:still.filter(x=>x.at<len)};`);   // after its end she holds the last pose while her last line finishes (issue 420): not frozen
    const file = await save(`show-${show}`, await page(`return await __rec.stop();`));
    const turned = volumeByHand(volumeAtStart, volume());
    if (turned) {
      Object.assign(result, { endedAt: new Date().toISOString(), ok: false, volumeByHand: turned }); await writeFile(join(out, 'result.json'), JSON.stringify(result, null, 2));
      console.log(`VOID 第 ${level.number} 關 ${level.name} (${show}): the volume was changed by hand (${turned}); not judged, and no more shows are played. ${result.shows.length} shows were judged before it.`); ws.close(); process.exit(2);
    }
    const song = decode(reference), take = decode(file), c = compare(song, take), { gaps, overRoom } = silentGaps(song, take, c.lag), tooQuiet = !(overRoom >= 15);
    // Every loud half second of the music is there, and it keeps its time (a stall or skip shows as drift).
    const picture = { started: ended.started, stutters: ended.stutters.length, worstMs: Math.max(0, ...ended.stutters.map(g => g.ms), ...ended.stuck.map(g => g.ms)), stuck: ended.stuck, still: ended.still };
    const pictureOk = picture.started && picture.stuck.length === 0 && picture.still.length === 0 && picture.stutters <= 3;
    // Issue 420 (「一句話沒講完整，就切畫面，很趕，要停一下」): every line she began during the show ends before the screen
    // changes to the lesson (times are from that change: a line ending after 0 was cut by it), and none was cancelled.
    // A line that began 0.1 s or less before the change is the lesson's first, not the show's. A show line without an
    // end was cut: by the next show line if one began before the change, else by the change itself.
    const showLines = ended.lines.filter(l => l.start != null && l.start < -.1);
    const cut = showLines.filter(l => l.end == null || l.end > .15 || l.error).map(l => ({ text: l.text, at: l.start, by: l.end == null && showLines.some(m => m.start > l.start) ? 'the next line' : 'the change' }));
    const linesOk = cut.length === 0;
    // Her lines on the music's clock: they are told from the change to the lesson, which is the show's own length after its start.
    const musicS = ended.toChangeS, { missing: apart, covered } = coveredByHer(c, musicS == null ? [] : ended.lines.filter(l => l.start != null).map(l => ({ start: l.start + musicS, end: l.end == null ? null : l.end + musicS }))), { missing, faint } = onlyBass({ blocks: c.blocks, missing: apart });
    const ok = steps.phase === 'show' && missing.length === 0 && gaps.length === 0 && !tooQuiet && Math.abs(c.drift) < .3 && pictureOk && linesOk;
    result.shows.push({ level: level.number, name: level.name, show, ok, started: steps.phase === 'show', ...c, missing, covered, faint, gaps, overRoom, tooQuiet, blocks: undefined, detail: c.blocks.filter(b => !b.found), picture, lines: ended.lines, cut });
    console.log(`${ok ? 'ok  ' : 'FAIL'} 第 ${level.number} 關 ${level.name} (${show}): music found in ${Math.round(c.coverage * 100)} % of its half seconds, missing at ${JSON.stringify(missing)} s${covered.length ? ` (under her voice at ${JSON.stringify(covered)} s)` : ''}${faint.length ? ` (almost only bass at ${JSON.stringify(faint)} s)` : ''}${gaps.length ? `, SILENT ${gaps.map(g => `at ${g.at} s for ${g.long} s`).join(', ')}` : ''}${tooQuiet ? `, TOO QUIET TO JUDGE (the music only ${overRoom} dB over the room: a louder phone or a quieter room; the seconds above mean nothing)` : ''}, drift ${c.drift} s, starts ${c.lag} s into the take; picture: ${picture.stutters} stutters (worst ${picture.worstMs} ms), ${picture.stuck.length} stuck, ${picture.still.length} frozen; her lines: ${showLines.length} said in the show, ${cut.filter(c => c.by === 'the next line').length} cut by the next line, ${cut.filter(c => c.by === 'the change').length} cut by the change (issue 420) — ${file}`);
  }
  result.endedAt = new Date().toISOString(); result.ok = result.shows.length > 0 && result.shows.every(s => s.ok) && (result.voice ? result.voice.ok : true);
  await writeFile(join(out, 'result.json'), JSON.stringify(result, null, 2));
  console.log(`sound check: ${result.ok ? 'all shows complete' : 'FAILED'} — ${result.shows.length} shows; ${out}`);
  ws.close(); process.exit(result.ok ? 0 : 1);
}
