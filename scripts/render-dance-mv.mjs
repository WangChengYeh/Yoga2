// Renders a 9:16 portrait 3D Music Video directly from Yoga2's unified Nightclub system
// (src/shows/nightclub.js + src/venues/nightclub.js + src/show-kit/mv-camera.js + src/coach/watch/sing-mouth.js).
// One song catalog, one dance engine, one lip-sync call, one clear-shot camera across Party, MV mode, and YouTube MV (issue #3040).
//
// Usage:
//   node scripts/render-dance-mv.mjs --song neon-heartbeat --out test-results/mv/neon-heartbeat-1080p.mp4
//   node scripts/render-dance-mv.mjs --song city-flow --coach da-fei-yu --out test-results/mv/dfy-city-flow-1080p.mp4
//
// Optional flags: --coach luna|man|orange|da-fei-yu --model path/to/custom.glb --audio path/to/song.mp3
//                 --width 1080 --height 1920 --fps 30 --crf 16 --closeup
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { spawn, spawnSync } from 'node:child_process';
import { dirname, extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import { closeWithTool } from './close-with-tool.mjs';
import { drawWith, findChrome, freePort } from './chrome.mjs';
import nightclub from '../src/shows/nightclub.js';

function parseArgs(argv) {
  const out = { width: 1080, height: 1920, fps: 30, crf: 16, song: 'neon-heartbeat', coach: 'luna', audio: '', out: '', model: '', closeup: false };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i], v = argv[i + 1];
    if (k === '--song' && v) { out.song = v; i++; }
    else if (k === '--coach' && v) { out.coach = v; i++; }
    else if (k === '--audio' && v) { out.audio = v; i++; }
    else if (k === '--out' && v) { out.out = v; i++; }
    else if (k === '--model' && v) { out.model = v; i++; }
    else if (k === '--closeup') { out.closeup = true; }
    else if (k === '--width' && v) { out.width = Number(v); i++; }
    else if (k === '--height' && v) { out.height = Number(v); i++; }
    else if (k === '--fps' && v) { out.fps = Number(v); i++; }
    else if (k === '--crf' && v) { out.crf = Number(v); i++; }
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
assert.ok(args.out, 'Pass --out <path/to/output.mp4>');
const SONG = nightclub.songs.find(s => s.id === args.song);
assert.ok(SONG, `Unknown --song "${args.song}". Available: ${nightclub.songs.map(s => s.id).join(', ')}`);

const ROOT = resolve('.');
const AUDIO = resolve(args.audio || join('public/shows/nightclub', SONG.file));
const OUT_MP4 = resolve(args.out);
const CUSTOM_MODEL = args.model ? resolve(args.model) : '';
const COACH = args.coach;
const CLOSEUP = Boolean(args.closeup);
const W = args.width, H = args.height, FPS = args.fps, CRF = args.crf;
const DURATION = Number(SONG.duration);
const FRAMES = Math.ceil(DURATION * FPS);

const html = await readFile('index.html', 'utf8');
const V = `?v=${html.match(/early\.js\?v=([\d.]+)/)[1]}`;
const IMPORTMAP = html.match(/<script type="importmap">.*?<\/script>/s)[0].replaceAll('"./vendor', '"/vendor');

const chrome = findChrome();
assert.ok(chrome, 'Set CHROMIUM_BIN to an installed Chromium/Chrome executable.');
const port = await freePort(), debugPort = await freePort();

const PAGE = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#0d0824;overflow:hidden">
${IMPORTMAP}
<script type="module">
import * as THREE from 'three';
const from = p => import('/src/' + p + '${V}');
const { createPracticeScene, loadCoachModel } = await from('devices/display/scene.js');
const { prepareStandingCoach } = await from('coach/lesson/rig.js');
const { createShowRig, captureRest } = await from('coach/show/show-rig.js');
const { COACHES } = await from('coach/model/coaches.js');
const show = (await from('shows/nightclub.js')).default;
const place = (await from('venues/nightclub.js')).default;

const W = ${W}, H = ${H}, FPS = ${FPS}, FRAMES = ${FRAMES}, DURATION = ${DURATION}, CLOSEUP = ${CLOSEUP};
const SONG_ID = ${JSON.stringify(SONG.id)}, COACH = ${JSON.stringify(COACH)};
const CUSTOM = ${Boolean(CUSTOM_MODEL)};

const { renderer, scene, coachStage, camera, lights } = createPracticeScene({ lowPower: false });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 0.98;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
for (const k of ['hemisphere', 'fill', 'rim', 'floor']) lights[k].visible = false;
lights.key.intensity = 1.05;
scene.environmentIntensity = 0.45;
const mat = coachStage.getObjectByName('Yoga2PracticeMat');
if (mat) mat.visible = false;

const hall = await place.build({ THREE, renderer, quality: 'high' });
scene.add(hall.group);
scene.background = new THREE.Color(hall.sky ?? 0x120a28);
if (hall.fog) scene.fog = new THREE.Fog(hall.sky ?? 0x120a28, hall.fog[0], hall.fog[1]);

const coachInfo = COACHES.find(c => c.id === COACH) || COACHES[0];
const modelUrl = CUSTOM ? '/__custom-model.glb' : (coachInfo.file ? '/public/coaches/' + coachInfo.file : '/public/models/luna-v2.glb');
const model = await loadCoachModel(modelUrl);
coachStage.add(model);
scene.updateMatrixWorld(true);
const rig = createShowRig({ model, stage: coachStage, rest: captureRest(model) });
rig.begin();
const dance = prepareStandingCoach(model);

const game = show.live.create({ mv: true });
const songs = [];
const first = game.song;
do { songs.push(game.song); game.choose(0); } while (game.song !== first);
const songIndex = songs.findIndex(s => s.id === SONG_ID);
if (songIndex < 0) throw new Error('Song not found in show playlist: ' + SONG_ID);
const songOffset = songs.slice(0, songIndex).reduce((s, x) => s + x.duration, 0);
const songObj = songs[songIndex];
const player = await show.build({ THREE, rig, dance, who: () => COACH });

const comp = document.createElement('canvas');
comp.width = W; comp.height = H;
const ctx = comp.getContext('2d');
const headPos = new THREE.Vector3();

// Matches the App MV mode visual style (style.css html[data-mv]): clean large centered lyrics without boxes,
// and the song title softly displayed during the opening title window.
function wrapCaption(text, maxWidth) {
  const parts = String(text || '').split(/(?<=[，。！？、])/).map(s => s.trim()).filter(Boolean);
  if (parts.length <= 1) {
    if (ctx.measureText(text).width <= maxWidth) return [text];
    const words = text.split(' '), lines = [];
    let cur = '';
    for (const w of words) {
      const next = cur ? cur + ' ' + w : w;
      if (cur && ctx.measureText(next).width > maxWidth) { lines.push(cur); cur = w; } else cur = next;
    }
    if (cur) lines.push(cur);
    return lines;
  }
  const lines = [];
  let cur = '';
  for (const part of parts) {
    const next = cur ? cur + part : part;
    if (cur && ctx.measureText(next).width > maxWidth) { lines.push(cur); cur = part; } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

function drawMvCaption(caption, t) {
  const scale = W / 540;
  ctx.save();
  ctx.scale(scale, scale);
  const W2 = 540, H2 = H / scale;
  // Opening song title (mirrors level-panel.js html[data-mv="title"])
  if (t < 2.6) {
    const alpha = Math.min(1, t / 0.35, (2.6 - t) / 0.45);
    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 28px "PingFang TC", "Hiragino Sans", sans-serif';
    ctx.shadowColor = 'rgba(8, 4, 20, 0.9)'; ctx.shadowBlur = 14;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(songObj.title, W2 / 2, 76);
    ctx.restore();
  }
  if (caption) {
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 30px "PingFang TC", "Hiragino Sans", sans-serif';
    const lines = wrapCaption(caption, W2 * 0.84);
    ctx.shadowColor = 'rgba(8, 4, 20, 0.95)'; ctx.shadowBlur = 14;
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(10, 6, 26, 0.78)';
    ctx.fillStyle = '#ffffff';
    const lineH = 40;
    const baseY = H2 - 74 - (lines.length - 1) * lineH * 0.5;
    lines.forEach((line, idx) => {
      const y = baseY + idx * lineH;
      ctx.strokeText(line, W2 / 2, y);
      ctx.fillText(line, W2 / 2, y);
    });
    ctx.restore();
  }
  // Fade in/out at song edges (mirrors App MV mode scene === 'title' / 'out')
  const fadeIn = t < 0.35 ? 1 - t / 0.35 : 0;
  const fadeOut = t > DURATION - 0.5 ? (t - (DURATION - 0.5)) / 0.5 : 0;
  const fade = Math.max(0, Math.min(1, Math.max(fadeIn, fadeOut)));
  if (fade > 0.005) {
    ctx.fillStyle = \`rgba(8, 4, 20, \${fade.toFixed(3)})\`;
    ctx.fillRect(0, 0, W2, H2);
  }
  ctx.restore();
}

const aspect = W / H;
for (let i = 0; i < FRAMES; i++) {
  const t = Math.min(i / FPS, DURATION - 0.005);
  const second = songOffset + t;
  player.hold(second);
  const f = player.frame(second, aspect);
  hall.update(f.venue);
  const c = f.camera;
  if (CLOSEUP) {
    const head = rig.where('Head', headPos);
    const angle = Math.sin(t * 0.35) * 0.14;
    camera.position.set(head.x + Math.sin(angle) * 1.45, head.y + 0.02, head.z + Math.cos(angle) * 1.45);
    camera.fov = 34; camera.aspect = aspect; camera.near = 0.05; camera.far = 60;
    camera.updateProjectionMatrix();
    camera.lookAt(head.x, head.y - 0.03, head.z);
  } else {
    camera.position.set(...c.pos);
    camera.fov = c.fov; camera.aspect = aspect; camera.near = 0.05; camera.far = 60;
    camera.updateProjectionMatrix();
    camera.lookAt(...c.look);
  }
  hall.seen?.(camera.position);
  scene.updateMatrixWorld(true);
  camera.updateMatrixWorld(true);

  renderer.render(scene, camera);
  ctx.drawImage(renderer.domElement, 0, 0, W, H);
  drawMvCaption(f.caption, t);

  const blob = await new Promise(ok => comp.toBlob(ok, 'image/jpeg', 0.96));
  const resp = await fetch('/frame/' + String(i).padStart(5, '0'), { method: 'POST', body: blob });
  if (!resp.ok) throw new Error('Frame upload failed: ' + resp.status);
}
window.done = FRAMES;
</script>`;

const frameDir = await mkdtemp(join(tmpdir(), 'yoga2-mv-frames-'));
let received = 0;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.wasm': 'application/wasm' };

const server = createServer(async (req, res) => {
  const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (urlPath === '/__mv.html') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(PAGE); }
  if (CUSTOM_MODEL && urlPath === '/__custom-model.glb') {
    const data = await readFile(CUSTOM_MODEL);
    res.writeHead(200, { 'content-type': 'model/gltf-binary' });
    return res.end(data);
  }
  if (req.method === 'POST' && urlPath.startsWith('/frame/')) {
    const idx = urlPath.slice('/frame/'.length);
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    await writeFile(join(frameDir, `${idx}.jpg`), Buffer.concat(chunks));
    received++;
    if (received % 300 === 0 || received === FRAMES) console.log(`Rendered ${received}/${FRAMES} frames (${Math.round(received / FRAMES * 100)}%)`);
    res.writeHead(200); return res.end('ok');
  }
  try {
    const data = await readFile(join(ROOT, urlPath));
    res.writeHead(200, { 'content-type': types[extname(urlPath)] || 'application/octet-stream' });
    res.end(data);
  } catch { res.writeHead(404); res.end(); }
}).listen(port, '127.0.0.1');

const profile = await mkdtemp(join(tmpdir(), 'yoga2-mv-chrome-'));
const browser = spawn(chrome, [
  '--headless=new', '--mute-audio', '--js-flags=--stack-size=500',
  `--user-data-dir=${profile}`, `--remote-debugging-port=${debugPort}`,
  '--no-first-run', '--no-sandbox', '--disable-dev-shm-usage',
  ...drawWith(), `--window-size=${W},${H}`, 'about:blank',
], { stdio: 'ignore' });
closeWithTool(browser);

const sleep = ms => new Promise(r => setTimeout(r, ms));
const errors = [];
try {
  let target;
  for (let i = 0; i < 60 && !target; i++) {
    await sleep(300);
    try { target = (await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json()).find(t => t.type === 'page'); } catch { /* starting */ }
  }
  assert.ok(target, 'Chrome did not start');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, fail) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', fail, { once: true }); });
  let id = 0;
  const waiting = new Map();
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data);
    if (m.id) waiting.get(m.id)?.(m);
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text);
  });
  const send = (method, params = {}) => new Promise(ok => { const n = ++id; waiting.set(n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
  const evaluate = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.result?.value;
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/__mv.html` });

  let lastCount = -1, stalled = 0;
  while (!errors.length) {
    const done = await evaluate('window.done');
    if (done === FRAMES && received >= FRAMES) break;
    if (received === lastCount) {
      stalled++;
      if (stalled > 120) throw new Error(`Render stalled at ${received}/${FRAMES}`);
    } else { lastCount = received; stalled = 0; }
    await sleep(500);
  }
  ws.close();
} finally {
  browser.kill();
  server.close();
  await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }).catch(() => {});
}

assert.deepEqual(errors, [], `Browser threw: ${errors.join('; ')}`);
assert.equal(received, FRAMES, `Expected ${FRAMES} frames, got ${received}`);

await mkdir(dirname(OUT_MP4), { recursive: true });
const ff = spawnSync('ffmpeg', [
  '-y', '-loglevel', 'error',
  '-framerate', String(FPS),
  '-i', join(frameDir, '%05d.jpg'),
  '-i', AUDIO,
  '-c:v', 'libx264', '-preset', 'medium', '-crf', String(CRF), '-profile:v', 'high', '-level', '4.2', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
  '-movflags', '+faststart',
  '-shortest',
  OUT_MP4,
], { stdio: 'inherit' });
await rm(frameDir, { recursive: true, force: true });
assert.equal(ff.status, 0, 'ffmpeg failed');
console.log(`Rendered ${W}x${H}@${FPS}fps MV (${SONG.id}, coach=${COACH}) -> ${OUT_MP4}`);
