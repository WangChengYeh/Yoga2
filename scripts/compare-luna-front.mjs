// Compares the coach as the app draws her with the Blender Workbench "Studio" picture the person chose
// (docs/images/luna-front-studio.jpg, made by scripts/render-luna-front.py), with the same camera:
// the GLB's own pose, orthographic, 2 m tall, centred 0.95 m up, from the front, light background.
//   npm run build && node scripts/compare-luna-front.mjs   (CHROMIUM_BIN to pick Chrome)
// Writes test-results/luna-front/compare.png (the app above, Blender in the middle, the app's own lens below) and result.json, and fails
// when the mean colour error over her is 15 or more (of 255; it was 51 before coach-look.js), in the
// studio or under any venue's fog and environment (issue 454: every scene).
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { spawn, execFileSync } from 'node:child_process';
import { extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';

const LIMIT = 15;
const root = resolve('dist'), ref = resolve('docs/images/luna-front-studio.jpg'), out = resolve('test-results/luna-front');
const port = 48030 + Math.floor(Math.random() * 8), debugPort = 9540 + Math.floor(Math.random() * 30);
let chrome = process.env.CHROMIUM_BIN;
if (!chrome) for (const c of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) try { chrome = execFileSync('which', [c], { encoding: 'utf8' }).trim(); break; } catch { /* next */ }
if (!chrome && process.platform === 'darwin') chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
assert.ok(chrome, 'Set CHROMIUM_BIN to an installed Chromium/Chrome executable.');
const VENUES = ['gym', 'house', 'arena', 'ring', 'shore', 'street'];
const V = (await readFile(join(root, 'coach/lesson/rig.js'), 'utf8')).match(/course\.js(\?v=[^'"]*)/)?.[1] || '';

const PAGE = `<!doctype html><meta charset="utf-8"><body style="margin:0">
<script type="importmap">{"imports":{"three":"./vendor/three/three.module.js","three/addons/":"./vendor/addons/"}}</script>
<script type="module">
import * as THREE from 'three';
import { loadCoachModel, ORBIT } from './devices/display/scene.js${V}';
import { STAGE_LIGHTS } from './devices/display/lighting.js${V}';
const VENUES = ${JSON.stringify(VENUES)};
const W = 600, H = 800, renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H); renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE[STAGE_LIGHTS.toneMapping]; renderer.toneMappingExposure = STAGE_LIGHTS.exposure;   // as the studio
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xe3e4e2);
const camera = new THREE.OrthographicCamera(-.75, .75, 1, -1, .1, 20); camera.position.set(0, .95, 5); camera.lookAt(0, .95, 0);
scene.add(await loadCoachModel('./models/luna-v2.glb'));
const img = new Image(); img.src = './__ref.jpg'; await img.decode();
const cv = document.createElement('canvas'); cv.width = W; cv.height = H * 3; const g = cv.getContext('2d', { willReadFrequently: true });
g.drawImage(img, 0, H, W, H);
const b = g.getImageData(0, H, W, H).data, bg = [b[0], b[1], b[2]];
// Her colour error against the picture, over her pixels in the picture.
const measure = (view = camera) => {
  renderer.render(scene, view); g.drawImage(renderer.domElement, 0, 0); const a = g.getImageData(0, 0, W, H).data;
  let n = 0, err = 0; const mean = [0, 0, 0], refMean = [0, 0, 0];
  for (let i = 0; i < a.length; i += 4) {
    if (Math.abs(b[i] - bg[0]) + Math.abs(b[i + 1] - bg[1]) + Math.abs(b[i + 2] - bg[2]) <= 25) continue;
    n++; for (let k = 0; k < 3; k++) { err += Math.abs(a[i + k] - b[i + k]); mean[k] += a[i + k]; refMean[k] += b[i + k]; }
  }
  return { error: err / n / 3, pixels: n, mean: mean.map(x => Math.round(x / n)), refMean: refMean.map(x => Math.round(x / n)) };
};
// Every scene she is in (the person, issue 454: 「全場景都要遵守」): the studio, then each venue's
// fog and environment, as the venue puts them on the scene (play-levels.js). Her own lights, so
// the venue's lights do not reach her; the background stays the picture's, so only she is judged.
const scenes = [{ id: 'studio', ...measure() }];
for (const id of VENUES) {
  const venue = await (await import('./venues/' + id + '.js${V}')).default.build({ THREE, renderer, quality: 'low' });
  scene.fog = venue.fog || null; scene.environment = venue.environment?.texture || null;
  scenes.push({ id, ...measure() });
  scene.fog = null; scene.environment = null;
}
// The app's own lens (issue 457: 「Yoga vs 原始圖」): a perspective camera with the yoga room's field
// of view, level at the picture's centre, as far back as frames the same 2 m. A short lens stands
// close and sees her face from below (chin up); this has to look like the straight-on picture too.
const lens = new THREE.PerspectiveCamera(ORBIT.fov, W / H, .1, 60), back = 1 / Math.tan(ORBIT.fov * Math.PI / 360);
lens.position.set(0, .95, back); lens.lookAt(0, .95, 0);
scenes.push({ id: 'lens', fov: ORBIT.fov, distance: +back.toFixed(2), faceBelowDeg: +(Math.atan2(1.6 - .95, back) * 180 / Math.PI).toFixed(1), ...measure(lens) });
renderer.render(scene, lens); g.drawImage(renderer.domElement, 0, H * 2);   // third row: the app's lens
renderer.render(scene, camera); g.drawImage(renderer.domElement, 0, 0);
window.result = { ...scenes[0], scenes, png: cv.toDataURL('image/png') };
</script>`;

const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm' };
const server = createServer(async (q, r) => {
  const path = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (path === '/__compare.html') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(PAGE); }
  try { const data = await readFile(path === '/__ref.jpg' ? ref : join(root, path)); r.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }); r.end(data); }
  catch { r.writeHead(404); r.end(); }
}).listen(port, '127.0.0.1');
const profile = await mkdtemp(join(tmpdir(), 'yoga2-luna-front-'));
const browser = spawn(chrome, ['--headless=new', `--user-data-dir=${profile}`, `--remote-debugging-port=${debugPort}`, '--no-first-run', '--no-sandbox', '--disable-dev-shm-usage',
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=700,900', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let result; const errors = [];
try {
  let target; for (let i = 0; i < 60 && !target; i++) { await sleep(500); try { target = (await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json()).find(t => t.type === 'page'); } catch { /* starting */ } }
  assert.ok(target, 'Chrome did not start');
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((ok, fail) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', fail, { once: true }); });
  let id = 0; const waiting = new Map();
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id) waiting.get(m.id)?.(m); if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text); });
  const send = (method, params = {}) => new Promise(ok => { const n = ++id; waiting.set(n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
  const evaluate = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.result?.value;
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/__compare.html` });
  for (let i = 0; i < 400 && !result && !errors.length; i++) { await sleep(1000); result = await evaluate('window.result'); }
  ws.close();
} finally { browser.kill(); server.close(); await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }).catch(() => {}); }
assert.deepEqual(errors, [], 'the page threw');
assert.ok(result, 'nothing was drawn');
await mkdir(out, { recursive: true });
await writeFile(join(out, 'compare.png'), Buffer.from(result.png.split(',')[1], 'base64'));
const { png, ...numbers } = result; await writeFile(join(out, 'result.json'), JSON.stringify(numbers, null, 1));
for (const r of result.scenes) console.log(`  ${r.error < LIMIT ? 'ok  ' : 'FAIL'} ${r.id.padEnd(7)} mean colour error ${r.error.toFixed(1)} (limit ${LIMIT}); app ${r.mean} vs Blender ${r.refMean}`);
console.log(`luna front — ${result.scenes.length} scenes: ${join(out, 'compare.png')}`);
assert.deepEqual(result.scenes.filter(r => !(r.error < LIMIT)).map(r => r.id), [], 'the coach does not look like the Blender Studio render in these scenes');
const lensView = result.scenes.find(r => r.id === 'lens');
assert.ok(lensView.faceBelowDeg < 5, `the app's lens sees her face ${lensView.faceBelowDeg}° from below (issue 457)`);
