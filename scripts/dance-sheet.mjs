// The dances drawn to be looked at (docs/DANCE.md, docs/RULES.md 「工作方式」 19): each coach, frame by frame, from the real models and the real rig.
//   npm run build && node scripts/dance-sheet.mjs                 a strip of each dance (every beat of 10 s), each coach: test-results/dance/<dance>-<coach>.png
//   ONLY=happy,spin COACH=luna,orange,man SECONDS=10 PER=2 (pictures a beat) FROM=1 TO=9 (beats) VIEW=front|side|three ZOOM=1.5
//   VIDEO=1 ONLY=happy COACH=luna: test-results/dance/<dance>-<coach>.mp4, 30 pictures a second with the dance's own music (needs ffmpeg)
//   CHROMIUM_BIN picks Chrome. GRID=1 draws lines on the floor, 0.5 m apart, so that a sliding foot shows.
import { closeWithTool } from './close-with-tool.mjs';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { spawn, spawnSync } from 'node:child_process';
import { drawWith, findChrome, freePort } from './chrome.mjs';
import { extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';

const env = process.env, root = resolve(env.ROOT || 'dist'), out = resolve(env.OUT || 'test-results/dance'), port = await freePort(), debugPort = await freePort(), chrome = findChrome();
assert.ok(chrome, 'Set CHROMIUM_BIN to an installed Chromium/Chrome executable.');
const V = (await readFile(join(root, 'coach/lesson/rig.js'), 'utf8')).match(/course\.js(\?v=[^'"]*)/)?.[1] || '';
const want = { only: env.ONLY || '', coach: env.COACH || '', seconds: Number(env.SECONDS) || 10, per: Number(env.PER) || 1, from: Number(env.FROM) || 0, to: Number(env.TO) || 0, view: env.VIEW || 'three', zoom: Number(env.ZOOM) || 1, video: Boolean(env.VIDEO), fps: Number(env.FPS) || 30, grid: Boolean(env.GRID), cols: Number(env.COLS) || 8 };
const PAGE = `<!doctype html><meta charset="utf-8"><body style="margin:0">
<script type="importmap">{"imports":{"three":"./vendor/three/three.module.js","three/addons/":"./vendor/addons/"}}</script>
<script type="module">
import * as THREE from 'three';
import { createPracticeScene, loadCoachModel } from './devices/display/scene.js${V}';
import { prepareStandingCoach } from './coach/lesson/rig.js${V}';
import { COACHES } from './coach/model/coaches.js${V}';
import { createPlayCoach } from './coach/roam/play-motion.js${V}';
import { TEMPOS, danceTime } from './devices/sound-out/dance-time.js${V}';
import { moveAt } from './coach/roam/dance/choreo.js${V}';
import { cheerScore, playScore } from './devices/sound-out/cheer.js${V}';
const want = ${JSON.stringify(want)}, W = Math.round((want.video ? 480 : 210) * want.zoom), H = Math.round((want.video ? 640 : 290) * want.zoom);
const { renderer, scene, coachStage, camera } = createPracticeScene({}); renderer.setPixelRatio(1); renderer.setSize(W, H); window.sheets = [];
if (want.grid) { const g = new THREE.GridHelper(4, 8, 0x335577, 0x88a0b0); g.position.y = .021; scene.add(g); }
if (want.video) scene.background = new THREE.Color(0xe9f0ee);
const mat = coachStage.getObjectByName('Yoga2PracticeMat'); if (mat) scene.attach(mat);
const DIR = { front: [0, .12, 1], side: [1, .12, 0], three: [.42, .16, 1], back: [0, .12, -1] }[want.view];
for (const coach of COACHES) {
  if (want.coach && !want.coach.split(',').includes(coach.id)) continue;
  const model = await loadCoachModel(coach.file ? './coaches/' + coach.file : './models/luna-v2.glb'); coachStage.add(model);
  const pose = prepareStandingCoach(model), tall = 1.72;
  camera.aspect = W / H; camera.near = .05; camera.fov = 30; camera.updateProjectionMatrix(); const look = new THREE.Vector3(0, tall * .56, 0); camera.position.copy(look).addScaledVector(new THREE.Vector3(...DIR).normalize(), 5.1); camera.lookAt(look);
  for (const style of Object.keys(TEMPOS)) {
    if (want.only && !want.only.split(',').includes(style)) continue;
    const time = danceTime(style, want.seconds), me = createPlayCoach({ who: () => coach.id }); me.run([{ name: 'dance', arguments: { style, seconds: want.seconds } }]); let now = 0;
    const to = t => { let m; for (; t - now > .05; now += .05) me.update(.05); m = me.update(Math.max(1e-4, t - now)); now = t; const s = me.state; coachStage.position.set(s.x, s.y, s.z); coachStage.rotation.y = s.heading; scene.updateMatrixWorld(true); pose(0, 'reach', m); scene.updateMatrixWorld(true); renderer.render(scene, camera); };
    if (want.video) { const n = Math.round(want.seconds * want.fps); for (let i = 0; i < n; i++) { to(i / want.fps); while (sheets.filter(s => s.png).length > 40) await new Promise(r => setTimeout(r, 20)); sheets.push({ file: style + '-' + coach.id + '/' + String(i).padStart(5, '0') + '.jpg', png: renderer.domElement.toDataURL('image/jpeg', .9) }); if (i % 10 === 0) await new Promise(r => setTimeout(r)); }
      const rate = 44100, off = new OfflineAudioContext(1, Math.ceil(want.seconds * rate), rate); playScore(off, off.destination, cheerScore(style, want.seconds)); const pcm = (await off.startRendering()).getChannelData(0), wav = new Int16Array(pcm.length); for (let i = 0; i < pcm.length; i++) wav[i] = Math.max(-1, Math.min(1, pcm[i])) * 32767; const bytes = new Uint8Array(wav.buffer); let text = ''; for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192)); sheets.push({ file: style + '-' + coach.id + '/music.pcm', png: 'data:,' + btoa(text) }); continue; }
    const last = want.to || time.beats, counts = []; for (let b = want.from; b <= last + 1e-6; b += 1 / want.per) counts.push(b);
    const sheet = document.createElement('canvas'), rows = Math.ceil(counts.length / want.cols); sheet.width = W * want.cols; sheet.height = (H + 20) * rows + 24; const g = sheet.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, sheet.width, sheet.height); g.fillStyle = '#123'; g.font = '16px sans-serif'; g.fillText(coach.name + '  ' + style + '  ' + Math.round(60 / time.beat) + ' BPM', 6, 18);
    counts.forEach((b, i) => { const t = Math.min(want.seconds - 1e-3, b * time.beat); to(t); const x = i % want.cols * W, y = 24 + Math.floor(i / want.cols) * (H + 20), m = moveAt(style, want.seconds, t); g.drawImage(renderer.domElement, x, y); g.fillStyle = '#123'; g.font = '13px sans-serif'; g.fillText(m.name + (m.mirror ? '~' : '') + ' ' + (Math.round(m.count * 100) / 100), x + 5, y + H + 14); });
    sheets.push({ file: style + '-' + coach.id + '.png', png: sheet.toDataURL('image/png') }); await new Promise(r => setTimeout(r));
  }
  coachStage.remove(model);
}
window.result = sheets.length;
</script>`;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const server = createServer(async (q, r) => {
  const path = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (path === '/__dance.html') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(PAGE); }
  try { const data = await readFile(join(root, path)); r.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }); r.end(data); } catch { r.writeHead(404); r.end(); }
}).listen(port, '127.0.0.1');
const profile = await mkdtemp(join(tmpdir(), 'yoga2-dance-')), browser = spawn(chrome, ['--headless=new', '--mute-audio', '--js-flags=--stack-size=500', `--user-data-dir=${profile}`, `--remote-debugging-port=${debugPort}`, '--no-first-run', '--no-sandbox', '--disable-dev-shm-usage', ...drawWith(), '--window-size=900,900', 'about:blank'], { stdio: 'ignore' });
closeWithTool(browser);
const sleep = ms => new Promise(r => setTimeout(r, ms)), errors = [], made = new Set(); let result;
try {
  let target; for (let i = 0; i < 60 && !target; i++) { await sleep(500); try { target = (await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json()).find(t => t.type === 'page'); } catch { /* starting */ } }
  assert.ok(target, 'Chrome did not start');
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((ok, fail) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', fail, { once: true }); });
  let id = 0; const waiting = new Map(); ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id) waiting.get(m.id)?.(m); if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text); });
  const send = (method, params = {}) => new Promise(ok => { const n = ++id; waiting.set(n, ok); ws.send(JSON.stringify({ id: n, method, params })); }), evaluate = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.result?.value;
  await send('Page.enable'); await send('Runtime.enable'); await send('Page.navigate', { url: `http://127.0.0.1:${port}/__dance.html` }); await mkdir(out, { recursive: true }); let got = 0;
  for (let still = 0; still < 240 && !errors.length;) {
    const sheet = await evaluate(`(()=>{const s=window.sheets?.[${got}];if(!s)return null;const r={file:s.file,png:s.png};s.png='';return r;})()`);
    if (!sheet) { result = await evaluate('window.result'); if (result && got === result) break; await sleep(want.video ? 100 : 500); still++; continue; }
    const file = join(out, sheet.file); if (sheet.file.includes('/')) { const dir = join(file, '..'); if (!made.has(dir)) { await rm(dir, { recursive: true, force: true }); await mkdir(dir, { recursive: true }); made.add(dir); } }
    await writeFile(file, Buffer.from(sheet.png.split(',')[1], 'base64')); got++; still = 0;
  }
  ws.close();
} finally { browser.kill(); server.close(); await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }).catch(() => {}); }
assert.deepEqual(errors, [], 'the page threw'); assert.ok(result, 'the dances were not drawn to the end');
for (const dir of made) { const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(want.fps), '-i', join(dir, '%05d.jpg'), '-f', 's16le', '-ar', '44100', '-ac', '1', '-i', join(dir, 'music.pcm'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '23', '-c:a', 'aac', '-b:a', '128k', '-shortest', `${dir}.mp4`], { stdio: 'inherit' }); assert.equal(r.status, 0, 'ffmpeg'); await rm(dir, { recursive: true, force: true }); }
console.log(`${made.size || result} in ${out}`);
