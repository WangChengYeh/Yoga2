// Draws coaches standing as the app stands them, their arms hanging a little back (ARM_HANG in src/coach/lesson/rig.js): the one tool for a
// standing picture, for ChatGPT's candidates and for ours (docs/GLB_CHANGE.md), so two pictures differ only by the GLB. It turns no bone itself.
//   node scripts/coach/stand.mjs <file.glb> [<another.glb> ...] <folder>     (needs npm ci, not a build; CHROMIUM_BIN to pick Chrome)
// front.png, angle.png (45 degrees), side.png, back.png: 900 x 1860, 1000 pixels a metre, no perspective, one folder a file when there are
// several; sheet.png: all of them, a row a file, named with the start of its SHA-256.
import { createServer } from 'node:http'; import { spawn } from 'node:child_process'; import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'; import { basename, extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os'; import { fileURLToPath } from 'node:url';
import { closeWithTool } from '../close-with-tool.mjs'; import { drawWith, findChrome } from '../chrome.mjs';
const root = fileURLToPath(new URL('../../', import.meta.url)), args = process.argv.slice(2).map(f => resolve(f)), out = args.pop(), stop = text => { console.error(text); process.exit(1); };
if (!args.length || args.some(f => !f.endsWith('.glb')) || out.endsWith('.glb')) stop('usage: node scripts/coach/stand.mjs <file.glb> [<another.glb> ...] <folder>');
const chrome = findChrome(); if (!chrome) stop('No Chrome found: set CHROMIUM_BIN');
const glbs = await Promise.all(args.map(f => readFile(f))), names = args.map((f, i) => `${basename(f, '.glb')}  ${createHash('sha256').update(glbs[i]).digest('hex').slice(0, 8)}`);
const PAGE = `<!doctype html><meta charset="utf-8"><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">
import * as THREE from 'three';
const V = (await (await fetch('/src/app.js')).text()).match(/rig\\.js(\\?v=[^'"]*)/)?.[1] || '', load = p => import(p + V);
try {
  const { loadCoachModel } = await load('/src/devices/display/scene.js'), { STAGE_LIGHTS } = await load('/src/devices/display/lighting.js'), { prepareStandingCoach } = await load('/src/coach/lesson/rig.js'), { ALL_LESSONS } = await load('/src/coach/lesson/course.js'), { inspectHumanoidRig } = await load('/src/coach/lesson/humanoid-rig.js');
  const W = 900, H = 1860, names = ${JSON.stringify(names)}, renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.setSize(W, H);
  renderer.toneMapping = THREE[STAGE_LIGHTS.toneMapping]; renderer.toneMappingExposure = STAGE_LIGHTS.exposure;
  const camera = new THREE.OrthographicCamera(-.45, .45, .93, -.93, .1, 20), sheet = document.createElement('canvas'), g = sheet.getContext('2d'), all = [], arms = [];
  sheet.width = W * 2; sheet.height = (H / 2 + 40) * names.length; g.fillStyle = '#fff'; g.fillRect(0, 0, sheet.width, sheet.height);
  for (let i = 0; i < names.length; i++) {
    const scene = new THREE.Scene(), model = await loadCoachModel('/__' + i + '.glb'), shots = {}; scene.background = new THREE.Color(0xe3e4e2); scene.add(model);
    prepareStandingCoach(model)(0, 'reach', ALL_LESSONS.reach.motion(0)); scene.updateMatrixWorld(true);
    const bones = inspectHumanoidRig(model).bones, at = n => bones.get(n).getWorldPosition(new THREE.Vector3()), back = s => { const a = at(s + 'Arm'), b = at(s + 'ForeArm'); return Math.atan2(a.z - b.z, a.y - b.y) * 180 / Math.PI; }; arms.push([back('Right'), back('Left')]);
    g.fillStyle = '#123'; g.font = '600 26px sans-serif'; g.fillText(names[i], 12, i * (H / 2 + 40) + 29);
    for (const [k, [name, deg]] of Object.entries({ front: 0, angle: 45, side: 90, back: 180 }).entries()) {
      const a = deg * Math.PI / 180; camera.position.set(-5 * Math.sin(a), .88, 5 * Math.cos(a)); camera.lookAt(0, .88, 0); renderer.render(scene, camera);
      shots[name] = renderer.domElement.toDataURL('image/png'); g.drawImage(renderer.domElement, k * W / 2, i * (H / 2 + 40) + 40, W / 2, H / 2);
    }
    all.push(shots);
  }
  window.result = { all, arms, sheet: sheet.toDataURL('image/png') };
} catch (error) { window.result = { error: String(error?.stack || error) }; }</script>`;
const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm' };
const server = createServer(async (q, r) => {
  const path = decodeURIComponent(new URL(q.url, 'http://x').pathname), own = path.match(/^\/__(\d+)\.glb$/);
  try { const data = path === '/' ? PAGE : own ? glbs[own[1]] : await readFile(join(root, path.replace(/\.\./g, ''))); r.writeHead(200, { 'content-type': path === '/' ? 'text/html' : types[extname(path)] || 'application/octet-stream' }); r.end(data); } catch { r.writeHead(404); r.end(); }
}); await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const profile = await mkdtemp(join(tmpdir(), 'yoga2-stand-')), sleep = ms => new Promise(ok => setTimeout(ok, ms));
const browser = closeWithTool(spawn(chrome, ['--headless=new', '--mute-audio', `--user-data-dir=${profile}`, '--remote-debugging-port=0', '--no-first-run', '--no-sandbox', '--disable-dev-shm-usage', ...drawWith(), `http://127.0.0.1:${server.address().port}/`], { stdio: 'ignore' }));
let got = null;
try {
  let target; for (let i = 0; i < 60 && !target; i++) { await sleep(500); try { const port = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'); } catch { /* starting */ } }
  if (!target) throw new Error('Chrome did not start');
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; }); ws.onmessage = e => { got = JSON.parse(e.data).result?.result?.value ?? got; };
  for (let i = 0; i < 600 && !got; i++) { ws.send(JSON.stringify({ id: i + 1, method: 'Runtime.evaluate', params: { expression: 'window.result', returnByValue: true } })); await sleep(500); }
  ws.close(); if (!got || got.error) throw new Error(got?.error || 'no picture');
  const save = async (file, url) => writeFile(file, Buffer.from(url.split(',')[1], 'base64'));
  for (const [i, shots] of got.all.entries()) {
    const folder = args.length > 1 ? join(out, `${i + 1}-${basename(args[i], '.glb')}`) : out; await mkdir(folder, { recursive: true });
    for (const [name, url] of Object.entries(shots)) await save(join(folder, `${name}.png`), url);
    console.log(`${names[i]}: upper arms ${got.arms[i].map(v => v.toFixed(1)).join(' / ')} degrees back (right / left): ${folder}`);
  }
  await save(join(out, 'sheet.png'), got.sheet); console.log(join(out, 'sheet.png'));
} catch (error) { console.error(error.message); process.exitCode = 1; }
finally { browser.kill(); server.close(); await sleep(300); await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }).catch(() => {}); }
process.exit();
