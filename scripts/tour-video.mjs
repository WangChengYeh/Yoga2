// The menu's Tour (flow/tour.js: every level once, from 第 1 關, each show and its yoga lesson), recorded as one mp4 for
// YouTube (issue 1258, the person: 「把tour 錄成影片要放上youtube」; 2026-12-19: the whole Tour, upright 9:16).
//   node scripts/tour-video.mjs [--url https://wangchengyeh.github.io/Yoga2/] [--out ~/Documents/Claude/runs/tour-video]
//                               [--minutes 0 (0: the whole Tour; N: stop after N minutes, for a try)] [--voice Meijia]
// The picture: headless Chrome drawing the app at 540 × 960 CSS pixels, twice as dense (1080 × 1920), 30 frames a second.
// The sound: headless Chrome has none, so the page's own sound is taken where it leaves:
//   (afterwards it is checked: scripts/tour-video-check.mjs, check.json)
//   music and cheers  every Web Audio node that goes to the speakers also goes to a recorder in the page (opus, in pieces);
//   her voice         speechSynthesis is replaced: each line is said by the Mac (`say -v Meijia`, the iPhone's Taiwan voice),
//                     its start and end given back to the app at the real length, so the Tour keeps the pace it has on a phone.
// Afterwards ffmpeg lays the voice lines and the music under the picture: tour.mp4, with tour.json (what was said, when).
// Uploading to YouTube is the person's own step (their account).
import { closeWithTool } from './close-with-tool.mjs';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtempSync, mkdirSync, createWriteStream, writeFileSync, readFileSync, appendFileSync, existsSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { tmpdir, homedir } from 'node:os';
import { findChrome } from './chrome.mjs';
import { SILENT_PAGE } from './silent-page.mjs';
import { detect, judge } from './tour-video-check.mjs';

const run = promisify(execFile), sleep = ms => new Promise(r => setTimeout(r, ms));
const argv = process.argv.slice(2), arg = (name, fallback) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : fallback; };
const url = arg('--url', 'https://wangchengyeh.github.io/Yoga2/'), voice = arg('--voice', 'Meijia'), minutes = Number(arg('--minutes', '0'));
const out = resolve(arg('--out', join(homedir(), 'Documents/Claude/runs/tour-video')).replace(/^~/, homedir()));
const FPS = 30, W = 540, H = 960, SCALE = 2, RATE = 48000;
mkdirSync(join(out, 'speech'), { recursive: true });
const log = (...a) => { const line = `${new Date().toISOString()} ${a.join(' ')}`; console.log(line); appendFileSync(join(out, 'tour.log'), line + '\n'); };

// What runs in the page before the app: the stand-in voice and the tap on the speakers.
const PAGE = `(() => {
  // As a browser's: lines wait in turn (speak() while one sounds queues it), cancel() empties the queue too.
  const lines = new Map(), queue = []; let next = 0, current = null;
  const begin = () => { if (current || !queue.length) return; const id = queue.shift(), u = lines.get(id); current = id; window.__tourSpeak(JSON.stringify({ id, text: String(u.text), rate: u.rate || 1 })); };
  const synth = {
    get speaking() { return Boolean(current) || queue.length > 0; }, get pending() { return queue.length > 0; }, get paused() { return false; },
    getVoices: () => [{ name: 'Meijia', lang: 'zh-TW', localService: true, default: true, voiceURI: 'Meijia' }],
    speak(u) { const id = ++next; lines.set(id, u); queue.push(id); begin(); },
    cancel() { for (const id of queue.splice(0)) lines.delete(id); if (current) { const id = current; current = null; lines.delete(id); window.__tourCancel(JSON.stringify({ id })); } },
    pause() {}, resume() {}, addEventListener() {}, removeEventListener() {}, onvoiceschanged: null,
  };
  // Called by the recorder: the line is sounding (it was made), and later it is over.
  window.__tourStarted = id => { const u = lines.get(id); if (u && current === id) u.onstart?.({ utterance: u }); };
  window.__tourEnded = id => { const u = lines.get(id); lines.delete(id); if (u && current === id) { current = null; u.onend?.({ utterance: u }); begin(); } };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  window.SpeechSynthesisUtterance = class { constructor(text = '') { Object.assign(this, { text, lang: '', rate: 1, pitch: 1, volume: 1, voice: null, onstart: null, onend: null, onerror: null, onboundary: null }); } addEventListener() {} removeEventListener() {} };
  // Every node that reaches the speakers also reaches this context's recorder.
  const taps = new Map(), connect = AudioNode.prototype.connect, disconnect = AudioNode.prototype.disconnect;
  const tap = ctx => { if (taps.has(ctx)) return taps.get(ctx);
    const dest = ctx.createMediaStreamDestination(), n = taps.size, rec = new MediaRecorder(dest.stream, { mimeType: 'audio/webm;codecs=opus' });
    let seq = 0; rec.ondataavailable = async e => { if (!e.data.size) return; const b = new Uint8Array(await e.data.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); window.__tourAudio(JSON.stringify({ n, seq: seq++, b64: btoa(s) })); };
    rec.onstart = () => window.__tourAudioStart(JSON.stringify({ n, at: Date.now() }));
    rec.start(5000); taps.set(ctx, { dest, rec }); window.__tourTaps = taps; return taps.get(ctx); };
  AudioNode.prototype.connect = function (to, ...rest) { const r = connect.call(this, to, ...rest); if (to instanceof AudioDestinationNode) connect.call(this, tap(to.context).dest, rest[0] || 0); return r; };
  AudioNode.prototype.disconnect = function (...a) { const r = disconnect.apply(this, a); if (a[0] instanceof AudioDestinationNode) { try { disconnect.call(this, tap(a[0].context).dest); } catch {} } return r; };
  window.__tourFlush = () => Promise.all([...taps.values()].map(({ rec }) => new Promise(ok => { if (rec.state === 'inactive') return ok(); rec.onstop = () => setTimeout(ok, 300); rec.stop(); })));
})();`;

const chrome = spawn(findChrome(), ['--headless=new', '--mute-audio', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'tour-video-'))}`, '--remote-debugging-port=9871', '--no-first-run',
  '--autoplay-policy=no-user-gesture-required', '--use-angle=metal', '--enable-gpu', '--deny-permission-prompts', `--window-size=${W},${H}`, 'about:blank'], { stdio: 'ignore' });
closeWithTool(chrome);
let ffmpeg = null;
try {
  let target; for (let i = 0; i < 40 && !target; i++) { await sleep(500); try { target = (await (await fetch('http://127.0.0.1:9871/json')).json()).find(x => x.type === 'page'); } catch {} }
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; });
  let id = 0; const waiting = new Map(), on = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) waiting.get(m.id)?.(m); else on.get(m.method)?.(m.params); };
  const send = (method, params = {}) => new Promise(ok => { waiting.set(++id, ok); ws.send(JSON.stringify({ id, method, params })); });
  const page = async code => { const r = await send('Runtime.evaluate', { expression: `(async()=>{${code}})()`, awaitPromise: true, returnByValue: true, userGesture: true }); return r.result?.exceptionDetails ? { error: r.result.exceptionDetails.exception?.description } : r.result?.result?.value; };
  const tap = async (x, y) => { for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: SCALE, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  for (const name of ['__tourSpeak', '__tourCancel', '__tourAudio', '__tourAudioStart']) await send('Runtime.addBinding', { name });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: SILENT_PAGE }); await send('Page.addScriptToEvaluateOnNewDocument', { source: PAGE });

  // The picture: the newest frame Chrome gives, written 30 times a second from the start.
  let frame = null, t0 = 0, written = 0;
  on.set('Page.screencastFrame', p => { frame = Buffer.from(p.data, 'base64'); send('Page.screencastFrameAck', { sessionId: p.sessionId }); });
  const lines = [], phases = [], cancelled = new Set(), audio = new Map(), at = () => (t0 ? (Date.now() - t0) / 1000 : 0);
  on.set('Runtime.bindingCalled', async ({ name, payload }) => {
    const p = JSON.parse(payload);
    if (name === '__tourSpeak') {
      const file = join(out, 'speech', `${String(p.id).padStart(4, '0')}.aiff`);
      await run('say', ['-v', voice, '-r', String(Math.round(185 * p.rate)), '-o', file, p.text]);
      const seconds = Number((await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file])).stdout.trim()) || 1;
      if (cancelled.has(p.id)) return; // stopped while its sound was being made: it never sounded (it played over the next line before)
      const line = { id: p.id, text: p.text, start: at(), seconds, file }; lines.push(line);
      page(`window.__tourStarted(${p.id})`); setTimeout(() => { if (!line.cut) page(`window.__tourEnded(${p.id})`); }, seconds * 1000);
    } else if (name === '__tourCancel') { const line = lines.find(l => l.id === p.id); if (line) line.cut = at(); else cancelled.add(p.id); }
    else if (name === '__tourAudioStart') audio.set(p.n, { file: join(out, `music-${p.n}.webm`), at: p.at }); // its start from t0 is worked out at the end: it may begin before t0
    else if (name === '__tourAudio') appendFileSync(join(out, `music-${p.n}.webm`), Buffer.from(p.b64, 'base64'));
  });

  await send('Page.navigate', { url });
  for (let i = 0; i < 240; i++) { await sleep(500); if (await page(`return Boolean(window.__yoga2Levels && window.__yoga2Tools && document.getElementById('loading')?.hidden)`) === true) break; }
  await tap(W / 2, H / 3); await sleep(1500); // the tap a phone needs before any sound
  // No camera or microphone (the person's own wish, the camera button): the lessons run as they do without a camera,
  // with no 「未取得相機權限」 on the screen.
  log('camera', JSON.stringify(await page(`const b = document.getElementById('camera-toggle'); if (b?.getAttribute('aria-pressed') === 'true') b.click(); await new Promise(r => setTimeout(r, 800)); return b?.getAttribute('aria-pressed')`)));

  ffmpeg = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p', '-vf', `scale=${W * SCALE}:${H * SCALE}`, join(out, 'picture.mp4')], { stdio: ['pipe', 'ignore', 'inherit'] });
  await send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: W * SCALE, maxHeight: H * SCALE, everyNthFrame: 1 });
  for (let i = 0; i < 40 && !frame; i++) await sleep(100);
  t0 = Date.now();
  const ticker = setInterval(() => { if (!frame) return; const due = Math.floor((Date.now() - t0) / 1000 * FPS); while (written < due) { ffmpeg.stdin.write(frame); written++; } }, 1000 / FPS / 2);

  // Into the town, and the Tour from 第 1 關.
  await page(`document.getElementById('play-mode')?.click()`); await sleep(9000);
  log('tour start', JSON.stringify(await page(`window.__tourDone = null; window.__yoga2Levels.tour().then(r => { window.__tourDone = r; }, e => { window.__tourDone = { error: String(e) }; }); return window.__yoga2Levels.tourRunning`)));
  const limit = minutes > 0 ? minutes * 60000 : Infinity, began = Date.now(); let done = null, level = '';
  while (!done && Date.now() - began < limit) {
    await sleep(5000); done = await page(`return window.__tourDone`);
    const here = await page(`const s = window.__yoga2Levels.state; return s.phase + ' ' + (s.level || '')`); if (here !== level) { level = here; phases.push({ at: +at().toFixed(1), phase: here.split(' ')[0], level: here.split(' ')[1] || null }); log('at', Math.round(at()) + 's', here); }
  }
  if (!done) { log('stopping after', minutes, 'minutes'); await page(`window.__yoga2Levels.stopTour()`); }
  await sleep(3000);
  log('tour', JSON.stringify(done));
  await page(`await window.__tourFlush(); return 1`); await sleep(2000);
  clearInterval(ticker); await send('Page.stopScreencast');
  const length = written / FPS; ffmpeg.stdin.end(); await new Promise(r => ffmpeg.on('close', r)); ffmpeg = null;

  // Her voice: every line put at its time on one track (cut where the app stopped it).
  const total = Math.ceil(length * RATE), voiceTrack = new Int16Array(total);
  for (const l of lines) {
    const raw = (await run('ffmpeg', ['-v', 'error', '-i', l.file, '-f', 's16le', '-ac', '1', '-ar', String(RATE), '-'], { encoding: 'buffer', maxBuffer: 1 << 28 })).stdout;
    const s = new Int16Array(raw.buffer, raw.byteOffset, raw.length >> 1), from = Math.round(l.start * RATE), end = l.cut ? Math.round(l.cut * RATE) : Infinity;
    for (let i = 0; i < s.length && from + i < Math.min(total, end); i++) voiceTrack[from + i] = Math.max(-32768, Math.min(32767, voiceTrack[from + i] + s[i]));
  }
  const wav = Buffer.alloc(44 + voiceTrack.byteLength); wav.write('RIFF', 0); wav.writeUInt32LE(36 + voiceTrack.byteLength, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(RATE, 24); wav.writeUInt32LE(RATE * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(voiceTrack.byteLength, 40); Buffer.from(voiceTrack.buffer).copy(wav, 44);
  writeFileSync(join(out, 'voice.wav'), wav);

  // Picture + voice + the page's music, each piece of music from when its recorder began.
  const music = [...audio.values()].filter(a => existsSync(a.file)).map(a => ({ ...a, start: (a.at - t0) / 1000 })); // seconds from the picture's start; before it: cut off the front
  const inputs = ['-i', join(out, 'picture.mp4'), '-i', join(out, 'voice.wav'), ...music.flatMap(a => ['-i', a.file])];
  const mix = music.map((a, i) => `[${i + 2}:a]${a.start < 0 ? `atrim=start=${(-a.start).toFixed(3)},asetpts=PTS-STARTPTS` : `adelay=${Math.round(a.start * 1000)}:all=1`}[m${i}]`).join(';');
  const filter = `${mix}${mix ? ';' : ''}[1:a]${music.map((_, i) => `[m${i}]`).join('')}amix=inputs=${music.length + 1}:normalize=0:duration=first[a]`;
  await run('ffmpeg', ['-y', '-v', 'error', ...inputs, '-filter_complex', filter, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-t', String(length), join(out, 'tour.mp4')], { maxBuffer: 1 << 24 });
  writeFileSync(join(out, 'tour.json'), JSON.stringify({ url, voice, try: minutes > 0, seconds: Math.round(length), size: `${W * SCALE}x${H * SCALE}`, tour: done, phases, music: music.map(a => ({ file: basename(a.file), start: +a.start.toFixed(3) })), lines: lines.map(({ text, start, seconds, cut }) => ({ text, start: +start.toFixed(2), seconds: +seconds.toFixed(2), ...(cut ? { cut: +cut.toFixed(2) } : {}) })) }, null, 1));
  log('wrote', join(out, 'tour.mp4'), Math.round(length) + 's', lines.length, 'lines,', music.length, 'music tracks');
  // Then checked by program (scripts/tour-video-check.mjs): a video with a bug is not one to hand on.
  const made = JSON.parse(readFileSync(join(out, 'tour.json'), 'utf8')), events = await detect(join(out, 'tour.mp4')), verdict = judge(made, events);
  writeFileSync(join(out, 'check.json'), JSON.stringify({ checked: new Date().toISOString(), ...verdict, events }, null, 1));
  for (const b of verdict.bugs) log('BUG', b); for (const n of verdict.notes) log('note', n);
  log(verdict.bugs.length ? `${verdict.bugs.length} bugs: see check.json` : 'checked: no bugs');
} finally { ffmpeg?.stdin.end(); chrome.kill(); }
process.exit();
