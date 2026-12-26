// A coach's picture for the Cosplay 館 (src/venues/wardrobe.js): standing, from the front, nothing behind.
//   node scripts/coach/figure.mjs <file.glb> <out.webp> [--shadow]     --shadow: only the outline, for one that is not ready
import { createServer } from 'node:http'; import { spawn } from 'node:child_process';
import { closeWithTool } from '../close-with-tool.mjs'; import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path'; import { tmpdir } from 'node:os'; import { fileURLToPath } from 'node:url'; import { findChrome, freePort } from '../chrome.mjs';
const root = fileURLToPath(new URL('../../', import.meta.url)), [glb, out] = process.argv.slice(2).map(f => resolve(f)), dark = process.argv.includes('--shadow'), types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json' };
const PAGE = `<!doctype html><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">
import * as THREE from 'three';
const V = (await (await fetch('/src/app.js')).text()).match(/coach-glb\\.js(\\?v=[^'"]*)/)?.[1] || '', load = p => import(p + V);
try { const { fitCoachModel } = await load('/src/devices/display/scene.js'), { loadUploadedAvatar } = await load('/src/coach/model/glb-avatar.js'), { prepareStandingCoach } = await load('/src/coach/lesson/rig.js');
  const model = fitCoachModel(await loadUploadedAvatar({ schema: 3, glb: await (await fetch('/__coach.glb')).blob(), name: 'coach.glb' })), W = 448, H = 1024, renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); renderer.setSize(W, H); renderer.setPixelRatio(1);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(12, W / H, .1, 100), sun = new THREE.DirectionalLight(0xfff3e4, 2.2); sun.position.set(2, 5, 6); scene.add(model, new THREE.HemisphereLight(0xffffff, 0xb9b2a6, 2), sun); prepareStandingCoach(model)(0); const { createClothes } = await load('/src/coach/model/clothes.js'); let wearError; const clothes = createClothes({ storage: { getItem: () => null }, onFailure: (...args) => { wearError = args.at(-1)?.error || new Error('clothing failed'); } }); await clothes.arrive(model); if (wearError) throw wearError; model.updateMatrixWorld(true);
  if (${dark}) model.traverse(o => { if (o.isMesh) o.material = new THREE.MeshBasicMaterial({ color: 0x35524a }); });
  camera.position.set(0, .93, 1.96 / 2 / Math.tan(6 * Math.PI / 180)); camera.lookAt(0, .93, 0); renderer.render(scene, camera); await new Promise(r => setTimeout(r, 800)); renderer.render(scene, camera); window.result = renderer.domElement.toDataURL('image/webp', .86);
} catch (error) { window.result = 'FAIL ' + error.stack; }</script>`;
const server = createServer(async (q, r) => { const path = decodeURIComponent(new URL(q.url, 'http://x').pathname); try { const body = path === '/' ? PAGE : await readFile(path === '/__coach.glb' ? glb : join(root, path.replace(/\.\./g, ''))); r.writeHead(200, { 'content-type': path === '/' ? 'text/html' : types[extname(path)] || 'application/octet-stream' }); r.end(body); } catch { r.writeHead(404); r.end(); } });
await new Promise(ok => server.listen(0, '127.0.0.1', ok)); const profile = await mkdtemp(join(tmpdir(), 'yoga2-figure-')), port = await freePort(), sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = closeWithTool(spawn(findChrome(), ['--headless=new', `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, '--no-first-run', `http://127.0.0.1:${server.address().port}/`], { stdio: 'ignore' }));
try {
  let target; for (let i = 0; i < 40 && !target; i++) { await sleep(400); try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'); } catch { /* not up yet */ } }
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(ok => { ws.onopen = ok; }); let got = null; ws.onmessage = e => { got = JSON.parse(e.data).result?.result?.value ?? got; };
  for (let i = 0; i < 120 && !got; i++) { ws.send(JSON.stringify({ id: i + 1, method: 'Runtime.evaluate', params: { expression: 'window.result', returnByValue: true } })); await sleep(500); }
  if (!got?.startsWith('data:')) throw new Error(got || 'no picture'); const bytes = Buffer.from(got.split(',')[1], 'base64'); await writeFile(out, bytes); console.log(`${out}: ${Math.round(bytes.length / 1024)} KB`); ws.close();
} finally { browser.kill(); server.close(); await sleep(300); await rm(profile, { recursive: true, force: true }).catch(() => {}); }
process.exit();
