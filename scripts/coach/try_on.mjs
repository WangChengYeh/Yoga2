// Garments tried on by the three coaches: a tall picture, the photo it was read from on top, then each coach from the front, half from the side and from behind.
//   node scripts/coach/try_on.mjs <out.jpg> <id> [<id>] [--photo <photo>]      ids of src/outfits/*.json, at most one top and one pair of trousers
import { createServer } from 'node:http'; import { spawn } from 'node:child_process';
import { closeWithTool } from '../close-with-tool.mjs'; import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path'; import { tmpdir } from 'node:os'; import { fileURLToPath } from 'node:url'; import { findChrome } from '../chrome.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url)), types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json', '.webp': 'image/webp' };
const PAGE = list => `<!doctype html><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">
import * as THREE from 'three';
const V = (await (await fetch('/src/app.js')).text()).match(/coach-glb\\.js(\\?v=[^'"]*)/)?.[1] || '', load = p => import(p + V), list = ${JSON.stringify(list)};
try { const { fitCoachModel } = await load('/src/devices/display/scene.js'), { loadUploadedAvatar } = await load('/src/coach/model/glb-avatar.js'), { prepareStandingCoach } = await load('/src/coach/lesson/rig.js'), { createWear } = await load('/src/coach/model/wear.js');
  const W = 360, H = 660, TOP = list.photo ? 520 : 0, sheet = document.createElement('canvas'); sheet.width = W * 3; sheet.height = TOP + H * 3; const g = sheet.getContext('2d'); g.fillStyle = '#eef3ec'; g.fillRect(0, 0, sheet.width, sheet.height);
  const image = async url => { const i = new Image(); i.src = url; await i.decode(); return i; };
  if (list.photo) { const i = await image('/__photo'), k = Math.min((sheet.width - 40) / i.width, (TOP - 40) / i.height); g.drawImage(i, (sheet.width - i.width * k) / 2, (TOP - i.height * k) / 2, i.width * k, i.height * k); }
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); renderer.setSize(W, H); renderer.setPixelRatio(1);
  for (const [row, glb] of ['/public/models/luna-v2.glb', '/public/coaches/man.glb', '/public/coaches/orange.glb'].entries()) {
    const model = fitCoachModel(await loadUploadedAvatar({ schema: 3, glb: await (await fetch(glb)).blob(), name: 'coach.glb' })), wear = createWear(model);
    for (const o of list.garments) { const map = new THREE.Texture(await image('/public/outfits/' + o.id + '.webp')); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.needsUpdate = true; wear.wear(o.kind, { ...o, map }); }
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(12, W / H, .1, 100), sun = new THREE.DirectionalLight(0xfff3e4, 2.2); scene.add(model, new THREE.HemisphereLight(0xffffff, 0xb9b2a6, 2), sun); prepareStandingCoach(model)(0); model.updateMatrixWorld(true);
    for (const [col, turn] of [0, 50, 180].entries()) { const a = turn * Math.PI / 180, far = 2 / 2 / Math.tan(6 * Math.PI / 180); camera.position.set(Math.sin(a) * far, .93, Math.cos(a) * far); camera.lookAt(0, .93, 0); sun.position.set(camera.position.x * .5 + 2, 5, camera.position.z * .5); for (let i = 0; i < 2; i++) { renderer.render(scene, camera); await new Promise(r => setTimeout(r, i ? 0 : 500)); } g.drawImage(renderer.domElement, col * W, TOP + row * H); }
  }
  window.result = sheet.toDataURL('image/jpeg', .9);
} catch (error) { window.result = 'FAIL ' + error.stack; }</script>`;

export async function tryOn(out, garments, photo = null) {
  const server = createServer(async (q, r) => { const path = decodeURIComponent(new URL(q.url, 'http://x').pathname); try { const body = path === '/' ? PAGE({ garments, photo: Boolean(photo) }) : await readFile(path === '/__photo' ? photo : join(root, path.replace(/\.\./g, ''))); r.writeHead(200, { 'content-type': path === '/' ? 'text/html' : types[extname(path)] || 'application/octet-stream' }); r.end(body); } catch { r.writeHead(404); r.end(); } });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok)); const profile = await mkdtemp(join(tmpdir(), 'yoga2-try-on-')), sleep = ms => new Promise(r => setTimeout(r, ms));
  const browser = closeWithTool(spawn(findChrome(), ['--headless=new', `--user-data-dir=${profile}`, '--remote-debugging-port=0', '--no-first-run', `http://127.0.0.1:${server.address().port}/`], { stdio: 'ignore' }));
  try {
    let target; for (let i = 0; i < 60 && !target; i++) { await sleep(300); try { const port = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'); } catch { /* not up yet */ } }
    if (!target) throw new Error('Chrome did not start'); const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(ok => { ws.onopen = ok; }); let got = null; ws.onmessage = e => { got = JSON.parse(e.data).result?.result?.value ?? got; };
    for (let i = 0; i < 240 && !got; i++) { ws.send(JSON.stringify({ id: i + 1, method: 'Runtime.evaluate', params: { expression: 'window.result', returnByValue: true } })); await sleep(400); }
    ws.close(); if (!got?.startsWith('data:')) throw new Error(got || 'no picture'); await writeFile(out, Buffer.from(got.split(',')[1], 'base64')); return out;
  } finally { browser.kill(); server.close(); await sleep(300); await rm(profile, { recursive: true, force: true }).catch(() => {}); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), at = args.indexOf('--photo'), photo = at < 0 ? null : resolve(args.splice(at, 2)[1]), [out, ...ids] = args;
  if (!out || !ids.length) { console.error('usage: node scripts/coach/try_on.mjs <out.jpg> <id> [<id>] [--photo <photo>]'); process.exit(1); }
  console.log(await tryOn(resolve(out), await Promise.all(ids.map(async id => ({ id, ...JSON.parse(await readFile(join(root, 'src/outfits', `${id}.json`), 'utf8')) }))), photo)); process.exit();
}
