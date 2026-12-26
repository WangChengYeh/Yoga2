// #2371. App shader and surface normals in the same low-angle camera.
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { closeWithTool } from '../../../scripts/close-with-tool.mjs';
import { findChrome } from '../../../scripts/chrome.mjs';
import { extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';

const [glbArg, outArg] = process.argv.slice(2); assert.ok(glbArg && outArg, 'usage: low.mjs <coach.glb> <folder> [--level] [--speech]');
const root = resolve('dist'), glb = resolve(glbArg), out = resolve(outArg);
const port = 48050 + Math.floor(Math.random() * 40), debugPort = 9580 + Math.floor(Math.random() * 40);
const chrome = findChrome();
assert.ok(chrome, 'Set CHROMIUM_BIN to an installed Chromium/Chrome executable.');
const V = (await readFile(join(root, 'coach/lesson/rig.js'), 'utf8')).match(/course\.js(\?v=[^'"]*)/)?.[1] || '';

const PAGE = `<!doctype html><meta charset="utf-8"><body style="margin:0">
<script type="importmap">{"imports":{"three":"./vendor/three/three.module.js","three/addons/":"./vendor/addons/"}}</script>
<script type="module">
import * as THREE from 'three';
import { loadCoachModel } from './devices/display/scene.js${V}';
import { STAGE_LIGHTS } from './devices/display/lighting.js${V}';
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE[STAGE_LIGHTS.toneMapping];
renderer.toneMappingExposure = STAGE_LIGHTS.exposure;
const app = new THREE.Scene(), shots = {};
app.background = new THREE.Color(0xaed4ee);
const actor = await loadCoachModel('./__coach.glb');
app.add(actor);
const normal = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
for (const [name, degrees] of [['front',0],['left',40],['right',-40],['normal',40],['lashes',0], ...(${process.argv.includes('--level')} ? [['level',0]] : [])]) {
  const lash = name === 'lashes', a = degrees * Math.PI / 180;
  const w = lash ? 1280 : 640, h = lash ? 410 : 830;
  const cam = new THREE.PerspectiveCamera(lash ? 3.4 : 18, w / h, .03, 4);
  cam.position.set(.003 + .75 * Math.sin(a), name === 'level' ? 1.47 : 1.12, .065 + .75 * Math.cos(a));
  cam.lookAt(.003, lash ? 1.506 : 1.46, .065);
  renderer.setSize(w,h);
  app.overrideMaterial = name === 'normal' ? normal : null;
  renderer.render(app, cam);
  shots[name] = renderer.domElement.toDataURL('image/png');
  if (${process.argv.includes('--speech')} && ['front', 'left', 'right'].includes(name)) {
    // Same two syllables and pause as town-phone.mjs, seen from below.
    const { createMouthMotion, SYLLABLES_A_SECOND } = await import('./coach/watch/mouth.js${V}');
    const motion = createMouthMotion(actor);
    motion.setSpeech(false, 0, '', 0);
    for (let i = 0; i <= 46; i++) {
      const t = i / (20 * SYLLABLES_A_SECOND);
      motion.setSpeech(true, t, '好好，', 1 + t);
      if (![25, 30, 46].includes(i)) continue;
      renderer.render(app, cam);
      const phase = i === 25 ? 'opening' : i === 30 ? 'speech' : 'pause';
      shots[phase + '-' + name] = renderer.domElement.toDataURL('image/png');
    }
    motion.setSpeech(false, 0, '', 2);
  }
}
window.result = { shots };
</script>`;

const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm' };
const server = createServer(async (q, r) => {
  const path = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (path === '/__coach.html') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(PAGE); }
  try { const data = await readFile(path === '/__coach.glb' ? glb : join(root, path)); r.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }); r.end(data); }
  catch { r.writeHead(404); r.end(); }
}).listen(port, '127.0.0.1');
const profile = await mkdtemp(join(tmpdir(), 'yoga2-coach-views-'));
const browser = closeWithTool(spawn(chrome, ['--headless=new', `--user-data-dir=${profile}`, `--remote-debugging-port=${debugPort}`, '--no-first-run', '--no-sandbox', '--disable-dev-shm-usage',
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=700,900', 'about:blank'], { stdio: 'ignore' }));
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
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/__coach.html` });
  for (let i = 0; i < 400 && !result && !errors.length; i++) { await sleep(1000); result = await evaluate('window.result'); }
  ws.close();
} finally { browser.kill(); server.close(); await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }).catch(() => {}); }
assert.deepEqual(errors, [], 'the page threw');
assert.ok(result, 'nothing was drawn');
await mkdir(out, { recursive: true });
for (const [name, png] of Object.entries(result.shots)) await writeFile(join(out, name + '.png'), Buffer.from(png.split(',')[1], 'base64'));
console.log(`${Object.keys(result.shots).length} pictures in ${out}`);
