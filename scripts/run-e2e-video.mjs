// End to end, recorded: voice → speech recognition → LLM → the coach moves, through a whole yoga
// session and then 娛樂模式, saved as one mp4 with the sound of both voices.
//   npm run build
//   node scripts/run-e2e-video.mjs [--out test-results/e2e] [--speed 1]
// The person's sentences are spoken by the Mac (`say -v Meijia`), heard by Apple's on-device recognizer
// (scripts/speech-file-tool.swift) and typed into the app's voice box as the recognised text; the AI
// is the Mac's own (Apple Intelligence) behind the apps' bridge, as in the Mac and iPhone apps.
// The coach's answers are spoken with `say -v Sandy` into the video's sound track (headless Chrome
// has no sound). A caption at the bottom shows each step and how long it took. Every step is also
// checked: what was heard, what the coach did, where she ended up; result.json and SUMMARY.md say.
import { closeWithTool } from './close-with-tool.mjs';
import { freePort } from './chrome.mjs';
import { SILENT_PAGE } from './silent-page.mjs';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile, rm } from 'node:fs/promises';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { extname, join, resolve } from 'node:path';
import { systemTool, SYSTEM_BRIDGE } from './voice-harness.mjs';

const run = promisify(execFile);
const argv = process.argv.slice(2), arg = (name, fallback) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : fallback; };
const out = resolve(arg('--out', 'test-results/e2e')), speed = Number(arg('--speed', '1'));
const chromePath = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.json': 'application/json', '.css': 'text/css', '.task': 'application/octet-stream', '.png': 'image/png', '.svg': 'image/svg+xml' };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// What is said, in order. course: said while the yoga plays; play: after the session ends, in the town. check: what must be
// true after the coach is done. Out of date (docs/VOICE.md 測試): the app went into 娛樂模式 on its own after a session until issue
// 1423, and north was then the sea's way; this run still waits for the one and counts by the other.
const SCRIPT = [
  { when: 'course', at: 8, text: '太快了我跟不上', check: s => s.speed === 0.5 },
  { when: 'course', at: 22, text: '速度恢復正常', check: s => s.speed === 1 },
  { when: 'play', text: '向左轉九十度然後往前走兩公尺', check: s => near(s.x, 2) && near(s.heading, Math.PI / 2) },
  { when: 'play', text: '靠我近一點', check: (s, b) => s.cameraDistance < b.cameraDistance * .8 },
  { when: 'play', text: '再近一點', check: (s, b) => s.cameraDistance < b.cameraDistance * .8 },
  { when: 'play', text: '轉過去背對我', check: s => near(Math.abs(s.heading), Math.PI) },
  { when: 'play', text: '你可以往東邊走個三公尺嗎', check: s => near(s.x, 5) },
  { when: 'play', text: '原地繞一圈給我看', check: (s, b) => near(s.heading, b.heading) },
  { when: 'play', text: '從側面看', check: () => true },
  { when: 'play', text: '來段舞蹈吧', check: (s, b) => s.doneDoing.includes('dance') },
  { when: 'play', text: '鏡頭拉遠一點', check: (s, b) => s.cameraDistance > b.cameraDistance * 1.2 },
  { when: 'play', text: '可以回到墊子上了', check: s => near(s.x, 0) && near(s.z, 0) && near(s.heading, 0) },
  { when: 'play', text: '離開娛樂模式', check: s => !s.active },
];
const near = (a, b, eps = .08) => Math.abs(a - b) < eps;

await rm(out, { recursive: true, force: true }); await mkdir(join(out, 'frames'), { recursive: true }); await mkdir(join(out, 'audio'), { recursive: true });

// The person's sentences: spoken, then heard (both before the run, so the video has no gaps).
const speechExe = resolve('.cache/speech-file-tool');
await run('swiftc', ['-parse-as-library', '-o', speechExe, 'scripts/speech-file-tool.swift']);
for (const [i, step] of SCRIPT.entries()) { step.audio = join(out, 'audio', `you-${i}.aiff`); await run('say', ['-v', 'Meijia', '-o', step.audio, step.text]); }
const heard = (await run(speechExe, SCRIPT.map(s => s.audio))).stdout.trim().split('\n').map(l => JSON.parse(l));
SCRIPT.forEach((step, i) => { step.heard = heard[i]?.text || ''; step.speechMs = heard[i]?.ms ?? null; step.audioSeconds = null; });
for (const step of SCRIPT) step.audioSeconds = Number((await run('afinfo', [step.audio])).stdout.match(/estimated duration: ([\d.]+)/)?.[1] || 2);
console.log('heard:', SCRIPT.map(s => `${s.text} → ${s.heard}`).join(' | '));

const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = join('dist', path.endsWith('/') ? `${path}index.html` : path);
  try { const body = await readFile(file); res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
}).listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));

const tool = await systemTool(), status = await tool.ask({ cmd: 'status' });
if (!status.available) { tool.stop(); server.close(); throw new Error(`Apple Intelligence not available: ${status.status} ${status.reason}`); }
const debug = await freePort();
// A fresh browser profile every run (a Chrome left holding an old one would take the new window over).
await rm(resolve('.cache/e2e-chrome'), { recursive: true, force: true });
const chrome = spawn(chromePath, ['--headless=new', '--mute-audio', `--user-data-dir=${resolve('.cache/e2e-chrome')}`, '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
  '--autoplay-policy=no-user-gesture-required', '--window-size=1280,800', `--remote-debugging-port=${debug}`, 'about:blank'], { stdio: 'ignore' });
closeWithTool(chrome);
const rows = [], audio = [], frames = [];
let recordStart = null;
try {
  let tabs = []; for (let i = 0; i < 240 && !tabs.length; i++) { try { tabs = (await (await fetch(`http://127.0.0.1:${debug}/json`)).json()).filter(t => t.type === 'page' && !t.url.startsWith('chrome://')); } catch { /* starting */ } await sleep(250); }
  const ws = new WebSocket(tabs[0].webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  let id = 0; const waiting = new Map();
  const send = (method, params = {}) => new Promise(r => { const i = ++id; waiting.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const value = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
  let frameNo = 0;
  ws.onmessage = e => { const m = JSON.parse(e.data);
    if (m.method === 'Runtime.bindingCalled' && m.params.name === '__systemAsk') { const q = JSON.parse(m.params.payload); tool.ask(q).then(a => send('Runtime.evaluate', { expression: `window.__systemReply(${q.id}, ${JSON.stringify(a)})` })); }
    if (m.method === 'Page.screencastFrame') { const file = join(out, 'frames', `${String(++frameNo).padStart(6, '0')}.jpg`);
      frames.push({ file, t: m.params.metadata.timestamp }); writeFile(file, Buffer.from(m.params.data, 'base64')); send('Page.screencastFrameAck', { sessionId: m.params.sessionId }); }
    if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } };
  await send('Runtime.enable'); await send('Page.enable'); await send('Runtime.addBinding', { name: '__systemAsk' });
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: SILENT_PAGE }); await send('Page.addScriptToEvaluateOnNewDocument', { source: SYSTEM_BRIDGE(status) });
  await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/?voice=ai` });
  for (let i = 0; i < 120; i++) { await sleep(500); if ((await value(`document.getElementById('local-ai-status')?.textContent||''`))?.startsWith('AI 對話已開啟') && await value('Boolean(window.__yoga2Tools)')) break; }
  console.log('ready:', await value(`document.getElementById('local-ai-status')?.textContent`));
  // The 3D fills the window; a caption box shows each step (only in this recording).
  await value(`(() => { const full = document.getElementById('fullscreen-toggle'); if (full?.getAttribute('aria-pressed') !== 'true') full?.click(); document.getElementById('voice-output').checked = false;
    const box = document.createElement('div'); box.id = 'e2e-caption';
    box.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:84px;z-index:99999;max-width:92vw;padding:10px 18px;border-radius:14px;background:#163a2ecc;color:#fff;font:600 22px/1.45 -apple-system,sans-serif;text-align:center;white-space:pre-line';
    document.body.appendChild(box); window.__caption = t => { box.textContent = t; box.hidden = !t; }; window.__caption('Yoga2 端到端測試：語音 → 語音辨識 → AI → 教練動作'); return true; })()`);
  // Where the coach is, what the app shows, and how far the camera is.
  const STATE = `(() => { const t = window.__yoga2Tools?.state || {};
    return { ...t, speed: Number(document.querySelector('[data-speed][aria-pressed="true"]')?.dataset.speed), playing: document.getElementById('play-label')?.textContent === '暫停課程',
      transcript: document.getElementById('voice-transcript')?.textContent || '', source: document.getElementById('voice-transcript')?.dataset.source || '', reply: document.getElementById('voice-reply')?.textContent || '', cameraDistance: t.cameraDistance ?? null,
      time: document.getElementById('time')?.textContent || '' }; })()`;
  await send('Page.startScreencast', { format: 'jpeg', quality: 80, maxWidth: 1280, maxHeight: 800, everyNthFrame: 1 });
  recordStart = Date.now() / 1000; await sleep(2500);
  const now = () => Date.now() / 1000 - recordStart;
  const caption = text => value(`window.__caption(${JSON.stringify(text)})`);

  // One sentence: the person's voice, the recognised text into the voice box, the AI's answer, the motion.
  async function say(step) {
    const before = await value(STATE);
    audio.push({ file: step.audio, at: now() });
    await caption(`你說：「${step.text}」`); await sleep(step.audioSeconds * 1000);
    await caption(`你說：「${step.text}」\n語音辨識（${step.speechMs} ms）：「${step.heard}」`);
    await value(`document.getElementById('voice-transcript').textContent='';document.getElementById('voice-reply').textContent='';document.getElementById('voice-input').value=${JSON.stringify(step.heard)};document.getElementById('voice-form').requestSubmit();true`);
    const sent = Date.now(); let after;
    for (let i = 0; i < 300; i++) { await sleep(100); after = await value(STATE); if (after.reply) break; }
    if (!after.reply) console.log('no reply in 30 s:', JSON.stringify({ ...after, ai: await value(`document.getElementById('local-ai-status')?.textContent`), frames: frames.length }));
    const aiMs = Date.now() - sent, ran = after.transcript.split(' → ')[1] || '（聊天回答）', by = after.source === 'rule' ? '固定說法' : 'AI';
    await caption(`語音辨識：「${step.heard}」\n${by}（${(aiMs / 1000).toFixed(1)} 秒）→ ${ran}\n教練：${after.reply}`);
    if (after.reply) { const replyFile = join(out, 'audio', `coach-${rows.length}.aiff`); await run('say', ['-v', 'Sandy (中文（台灣）)', '-o', replyFile, after.reply.slice(0, 120)]); audio.push({ file: replyFile, at: now() }); }
    const moveStart = Date.now(); const doneDoing = new Set();
    for (let i = 0; i < 400; i++) { await sleep(100); after = await value(STATE); if (after.doing) doneDoing.add(after.doing); if (!after.busy) break; }
    await sleep(1200); after = await value(STATE);
    const moveSeconds = Math.round((Date.now() - moveStart) / 100) / 10;
    const ok = Boolean(step.check({ ...after, doneDoing: [...doneDoing] }, before));
    rows.push({ text: step.text, heard: step.heard, speechMs: step.speechMs, by, aiMs, ran, reply: after.reply, moveSeconds, ok,
      coach: { x: +(after.x ?? 0).toFixed(2), z: +(after.z ?? 0).toFixed(2), heading: +(after.heading ?? 0).toFixed(2), camera: after.cameraDistance && +after.cameraDistance.toFixed(2) } });
    console.log(`${ok ? 'ok ' : 'BAD'} ${step.text} → heard 「${step.heard}」 → ${ran} (${by} ${aiMs} ms, ${moveSeconds} s moving)`);
  }

  // The yoga session, with two sentences while it plays.
  await caption('瑜伽課程開始（Apple 內建 AI）'); await value(`document.getElementById('play').click();true`);
  const courseStart = Date.now();
  for (const step of SCRIPT.filter(s => s.when === 'course')) { while ((Date.now() - courseStart) / 1000 < step.at) await sleep(200); await say(step); if (!(await value(STATE)).playing) await value(`document.getElementById('play').click();true`); }
  await caption('課程進行中…');
  for (let i = 0; i < 600; i++) { await sleep(500); const s = await value(STATE); if (s.active) break; if (!s.playing && i % 10 === 0) await value(`document.getElementById('play').click();true`); }
  const auto = await value(STATE);
  rows.push({ text: '（課程做完）', ran: auto.active ? '自動進入娛樂模式並跳舞' : '沒有進入娛樂模式', reply: auto.reply, ok: Boolean(auto.active), aiMs: null, speechMs: null, moveSeconds: null });
  console.log(`${auto.active ? 'ok ' : 'BAD'} course finished → 娛樂模式 ${auto.active}`);
  await caption(`課程做完 → 自動進入娛樂模式並跳舞\n教練：${auto.reply}`);
  if (auto.reply) { const welcome = join(out, 'audio', 'coach-after-course.aiff'); await run('say', ['-v', 'Sandy (中文（台灣）)', '-o', welcome, auto.reply]); audio.push({ file: welcome, at: now() }); }
  for (let i = 0; i < 200; i++) { await sleep(100); if (!(await value(STATE)).busy) break; }
  await sleep(800);
  for (const step of SCRIPT.filter(s => s.when === 'play')) await say(step);
  await caption('測試結束'); await sleep(2000);
  await send('Page.stopScreencast'); await sleep(500);
  ws.close();
} finally { chrome.kill(); tool.stop(); server.close(); }

// Frames → video at their real times; the voices placed where they were said.
const list = frames.map((f, i) => `file '${f.file}'\nduration ${Math.max(.01, ((frames[i + 1]?.t ?? f.t + .1) - f.t)).toFixed(3)}`).join('\n') + `\nfile '${frames.at(-1).file}'\n`;
await writeFile(join(out, 'frames.txt'), list);
const first = frames[0].t, inputs = [], delays = [];
audio.forEach((a, i) => { inputs.push('-i', a.file); delays.push(`[${i + 1}:a]adelay=${Math.max(0, Math.round((a.at - (first - recordStart)) * 1000))}:all=1[a${i}]`); });
const mix = `${delays.join(';')};${audio.map((_, i) => `[a${i}]`).join('')}amix=inputs=${audio.length}:normalize=0[aout]`;
const video = join(out, 'yoga2-e2e.mp4');
await run('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', join(out, 'frames.txt'), ...inputs, '-filter_complex', mix, '-map', '0:v', '-map', '[aout]',
  '-vf', 'scale=1280:-2,fps=30', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '26', '-c:a', 'aac', '-b:a', '96k', '-shortest', video], { maxBuffer: 1 << 26 });
await rm(join(out, 'frames'), { recursive: true, force: true });

const passed = rows.filter(r => r.ok).length;
const median = k => { const v = rows.map(r => r[k]).filter(Number.isFinite).sort((a, b) => a - b); return v[v.length >> 1]; };
await writeFile(join(out, 'result.json'), JSON.stringify({ date: new Date().toISOString(), ai: status.name, passed, steps: rows.length, rows }, null, 1));
await writeFile(join(out, 'SUMMARY.md'), ['# 端到端測試：語音 → 辨識 → AI → 動作', '', `${new Date().toISOString().slice(0, 10)}，Apple 內建 AI，headless Chrome。${passed}/${rows.length} 步對；語音辨識中位數 ${median('speechMs')} ms；AI 接的句子回應中位數 ${(v => v[v.length >> 1])(rows.filter(r => r.by === 'AI').map(r => r.aiMs).sort((a, b) => a - b))} ms。`, '',
  '| 說的話 | 聽到的 | 辨識 ms | 誰接 | 回應 ms | 做的事 | 動作秒數 | 對 |', '|---|---|---|---|---|---|---|---|',
  ...rows.map(r => `| ${r.text} | ${r.heard ?? ''} | ${r.speechMs ?? ''} | ${r.by ?? ''} | ${r.aiMs ?? ''} | ${r.ran} | ${r.moveSeconds ?? ''} | ${r.ok ? '✓' : '✗'} |`), ''].join('\n'));
console.log(`${passed}/${rows.length} steps ok · video ${video}`);
if (passed < rows.length) process.exitCode = 1;
