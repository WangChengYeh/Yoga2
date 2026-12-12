// Pose sheet: Luna in every lesson pose, for a person to review (the person,
// 2026-12-12: 「Luna 要擺出各種瑜伽姿勢都要漂亮，avatar 之前有一張姿勢圖做review」).
// Each pose at the middle of its hold, from the front, the front-left and the
// side, and a close look at the chest and armpits (from behind when bent forward).
// tests/pose-stretch.test.js measures the same poses for tears.
//   npm run build && npm run test:pose-sheet   (CHROMIUM_BIN to pick Chrome)
// Writes test-results/pose-sheet/poses.png (one row per pose, read top to bottom).
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { spawn, execFileSync } from 'node:child_process';
import { extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';

const root = resolve('dist'), out = resolve('test-results/pose-sheet'), port = 48010 + Math.floor(Math.random() * 8), debugPort = 9500 + Math.floor(Math.random() * 30);
let chrome = process.env.CHROMIUM_BIN;
if (!chrome) for (const c of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) try { chrome = execFileSync('which', [c], { encoding: 'utf8' }).trim(); break; } catch { /* next */ }
if (!chrome && process.platform === 'darwin') chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
assert.ok(chrome, 'Set CHROMIUM_BIN to an installed Chromium/Chrome executable.');

// The built files import each other with ?v=<version>: use the same, or the
// lessons would load twice.
const V = (await readFile(join(root, 'rig.js'), 'utf8')).match(/course\.js(\?v=[^'"]*)/)?.[1] || '';
const PAGE = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#eef2ec">
<script type="importmap">{"imports":{"three":"./vendor/three/three.module.js","three/addons/":"./vendor/addons/"}}</script>
<script type="module">
import * as THREE from 'three';
import { createPracticeScene, loadCoachModel } from './practice-scene.js${V}';
import { prepareStandingCoach } from './rig.js${V}';
import { ALL_LESSONS } from './course.js${V}';
${(await readFile('tests/helpers/pose-frames.js', 'utf8')).replace('export function', 'function')}
const W = 300, H = 420;
const { renderer, scene, coachStage, camera } = createPracticeScene({});
renderer.setPixelRatio(1); renderer.setSize(W, H);
const model = await loadCoachModel('./models/luna-v2.glb'); coachStage.add(model);
const pose = prepareStandingCoach(model);
const list = poseFrames(ALL_LESSONS);
const views = [['正面', [0, .05, 1], 1], ['左前 45°', [.7, .05, .7], 1], ['側面', [1, .05, 0], 1], ['胸口、腋下', [0, .02, 1], 2.6]];
const sheet = document.createElement('canvas'); sheet.width = W * views.length; sheet.height = (H + 34) * list.length;
const g = sheet.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, sheet.width, sheet.height);
list.forEach((f, row) => {
  pose(f.time, f.id); model.updateMatrixWorld(true);
  const chest = new THREE.Vector3(); model.getObjectByName('Spine2')?.getWorldPosition(chest);
  const box = new THREE.Box3().setFromObject(model, true), c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  const top = row * (H + 34); g.fillStyle = '#123'; g.font = '20px sans-serif'; g.fillText(f.name + '　' + f.id + '　' + f.time + ' 秒', 8, top + 24);
  // Bent forward, a close look at the chest shows only hair: look from behind instead.
  const upright = new THREE.Vector3(0, 1, 0).applyQuaternion(model.getObjectByName('Spine2').getWorldQuaternion(new THREE.Quaternion())).y > .6;
  const shown = upright ? views : [...views.slice(0, 3), ['背面', [0, .05, -1], 1]];
  shown.forEach(([label, d, zoom], col) => {
    const focus = zoom > 1 ? new THREE.Vector3(0, chest.y, 0) : c;
    const dist = Math.max(size.x, size.y) * 1.9 / zoom, dir = new THREE.Vector3(...d).normalize();
    camera.aspect = W / H; camera.near = .02; camera.updateProjectionMatrix();
    camera.position.copy(focus).addScaledVector(dir, dist); camera.lookAt(focus); renderer.render(scene, camera);
    g.drawImage(renderer.domElement, col * W, top + 34); g.fillStyle = '#555'; g.font = '15px sans-serif'; g.fillText(label, col * W + 8, top + 34 + H - 10);
  });
});
window.result = { poses: list.length, png: sheet.toDataURL('image/png') };
</script>`;

const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.hdr': 'application/octet-stream' };
const server = createServer(async (q, r) => {
  let path = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (path === '/__poses.html') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(PAGE); }
  try { const data = await readFile(join(root, path)); r.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }); r.end(data); }
  catch { r.writeHead(404); r.end(); }
}).listen(port, '127.0.0.1');

const profile = await mkdtemp(join(tmpdir(), 'yoga2-pose-sheet-'));
const browser = spawn(chrome, ['--headless=new', `--user-data-dir=${profile}`, `--remote-debugging-port=${debugPort}`, '--no-first-run', '--no-sandbox', '--disable-dev-shm-usage',
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=900,900', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let result, errors = [];
try {
  let target; for (let i = 0; i < 60 && !target; i++) { await sleep(500); try { target = (await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json()).find(t => t.type === 'page'); } catch { /* starting */ } }
  assert.ok(target, 'Chrome did not start');
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((ok, fail) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', fail, { once: true }); });
  let id = 0; const waiting = new Map();
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id) waiting.get(m.id)?.(m); if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text); });
  const send = (method, params = {}) => new Promise(ok => { const n = ++id; waiting.set(n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
  const evaluate = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.result?.value;
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/__poses.html` });
  for (let i = 0; i < 240 && !result && !errors.length; i++) { await sleep(1000); result = await evaluate('window.result'); }
  ws.close();
} finally { browser.kill(); server.close(); await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }).catch(() => {}); }
assert.deepEqual(errors, [], 'the page threw');
assert.ok(result, 'the pose sheet was not drawn');
await mkdir(out, { recursive: true });
await writeFile(join(out, 'poses.png'), Buffer.from(result.png.split(',')[1], 'base64'));
console.log(`pose sheet — ${result.poses} poses: ${join(out, 'poses.png')}`);
