// The picture a player takes to an AI of their own to have the coach dressed anew (src/outfits/README.md 「客製化」): each coach from the front,
// as the GLB stands in its file (arms off the body), on white; and where its joints are in that picture, for reading the clothes of what comes back.
//   node scripts/coach/reference.mjs          writes public/coaches/<id>-ref.jpg and scripts/coach/reference.json
import { createHash } from 'node:crypto'; import { createServer } from 'node:http'; import { spawn } from 'node:child_process';
import { closeWithTool } from '../close-with-tool.mjs'; import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path'; import { tmpdir } from 'node:os'; import { fileURLToPath } from 'node:url'; import { findChrome } from '../chrome.mjs';
import { COACHES } from '../../src/coach/model/coaches.js';

const root = fileURLToPath(new URL('../../', import.meta.url)), types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json' };
const list = COACHES.filter(c => c.ready).map(c => ({ id: c.id, glb: c.file ? `/public/coaches/${c.file}` : '/public/models/luna-v2.glb' }));
// --wear <id>,<id> --out <folder>: the same pictures with garments on, for trying what reads them (nothing in the repository is written)
const arg = n => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; }, to = arg('--out'), wearing = await Promise.all((arg('--wear') || '').split(',').filter(Boolean).map(async id => ({ id, ...JSON.parse(await readFile(join(root, 'src/outfits', `${id}.json`), 'utf8')) })));
const PAGE = `<!doctype html><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">
import * as THREE from 'three';
const V = (await (await fetch('/src/app.js')).text()).match(/coach-glb\\.js(\\?v=[^'"]*)/)?.[1] || '', load = p => import(p + V), list = ${JSON.stringify(list)}, wearing = ${JSON.stringify(wearing)}, out = {};
// Vision's names for the joints (scripts/coach/find_clothes.swift), and the bones they are.
const JOINTS = { neck_1: 'Neck', head: 'Head', left_shoulder_1: 'LeftArm', right_shoulder_1: 'RightArm', left_forearm: 'LeftForeArm', right_forearm: 'RightForeArm', left_hand: 'LeftHand', right_hand: 'RightHand', left_upLeg: 'LeftUpLeg', right_upLeg: 'RightUpLeg', left_leg: 'LeftLeg', right_leg: 'RightLeg', left_foot: 'LeftFoot', right_foot: 'RightFoot' };
try { const { fitCoachModel } = await load('/src/devices/display/scene.js'), { loadUploadedAvatar } = await load('/src/coach/model/glb-avatar.js'), { bonesOf } = await load('/src/show-kit/bones.js');
  const W = 1024, H = 1024, renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.setSize(W, H); renderer.setPixelRatio(1); renderer.setClearColor(0xffffff, 1);
  for (const c of list) {
    const model = fitCoachModel(await loadUploadedAvatar({ schema: 3, glb: await (await fetch(c.glb)).blob(), name: 'coach.glb' })), bones = bonesOf(model);
    // Arms half up from where the app lets them hang: sleeves and sides are seen, and an AI keeps such a pose.
    for (const [s, sign] of [['Left', 1], ['Right', -1]]) { const arm = bones[s + 'Arm'], hand = bones[s + 'Hand'], a = new THREE.Vector3(), h = new THREE.Vector3(); model.updateMatrixWorld(true); arm.getWorldPosition(a); hand.getWorldPosition(h); const now = Math.atan2(a.y - h.y, (h.x - a.x) * sign), want = 35 * Math.PI / 180; arm.parent.updateMatrixWorld(); const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), (now - want) * sign), pq = arm.parent.getWorldQuaternion(new THREE.Quaternion()); arm.quaternion.premultiply(pq.clone().invert().multiply(q).multiply(pq)); }
    model.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(model), mid = box.getCenter(new THREE.Vector3()), tall = Math.max(box.max.y - box.min.y, (box.max.x - box.min.x)) * 1.12;
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(10, W / H, .1, 100), sun = new THREE.DirectionalLight(0xfff3e4, 2); sun.position.set(1.5, 4, 6); scene.add(model, new THREE.HemisphereLight(0xffffff, 0xc9c2b6, 2.2), sun);
    camera.position.set(0, mid.y, tall / 2 / Math.tan(5 * Math.PI / 180)); camera.lookAt(0, mid.y, 0); camera.updateMatrixWorld(true);
    if (wearing.length) { const { createWear } = await load('/src/coach/model/wear.js'), wear = createWear(model); for (const o of wearing) { const i = new Image(); i.src = '/public/outfits/' + o.id + '.webp'; await i.decode(); const map = new THREE.Texture(i); map.colorSpace = THREE.SRGBColorSpace; map.needsUpdate = true; wear.wear(o.kind, { ...o, map }); } }
    for (let i = 0; i < 2; i++) { renderer.render(scene, camera); await new Promise(r => setTimeout(r, i ? 0 : 600)); }
    const joints = {}, v = new THREE.Vector3(); for (const [name, bone] of Object.entries(JOINTS)) { if (!bones[bone]) continue; bones[bone].getWorldPosition(v).project(camera); joints[name + '_joint'] = [+(v.x / 2 + .5).toFixed(4), +(.5 - v.y / 2).toFixed(4), 1]; }
    // The outline's box in the picture: what comes back is laid on it.
    const px = document.createElement('canvas'); px.width = W; px.height = H; const g = px.getContext('2d'); g.drawImage(renderer.domElement, 0, 0); const d = g.getImageData(0, 0, W, H).data; let l = W, r = 0, t = H, b = 0; for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) { const i = (y * W + x) * 4; if (d[i] + d[i + 1] + d[i + 2] < 720) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); } }
    out[c.id] = { joints, box: [l / W, t / H, r / W, b / H].map(n => +n.toFixed(4)), picture: renderer.domElement.toDataURL('image/jpeg', .9) };
  }
  window.result = JSON.stringify(out);
} catch (error) { window.result = 'FAIL ' + error.stack; }</script>`;
const server = createServer(async (q, r) => { const path = decodeURIComponent(new URL(q.url, 'http://x').pathname); try { const body = path === '/' ? PAGE : await readFile(join(root, path.replace(/\.\./g, ''))); r.writeHead(200, { 'content-type': path === '/' ? 'text/html' : types[extname(path)] || 'application/octet-stream' }); r.end(body); } catch { r.writeHead(404); r.end(); } });
await new Promise(ok => server.listen(0, '127.0.0.1', ok)); const profile = await mkdtemp(join(tmpdir(), 'yoga2-reference-')), sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = closeWithTool(spawn(findChrome(), ['--headless=new', `--user-data-dir=${profile}`, '--remote-debugging-port=0', '--no-first-run', `http://127.0.0.1:${server.address().port}/`], { stdio: 'ignore' }));
try {
  let target; for (let i = 0; i < 60 && !target; i++) { await sleep(300); try { const port = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'); } catch { /* not up yet */ } }
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(ok => { ws.onopen = ok; }); let got = null; ws.onmessage = e => { got = JSON.parse(e.data).result?.result?.value ?? got; };
  for (let i = 0; i < 240 && !got; i++) { ws.send(JSON.stringify({ id: i + 1, method: 'Runtime.evaluate', params: { expression: 'window.result', returnByValue: true } })); await sleep(400); }
  ws.close(); if (!got?.startsWith('{')) throw new Error(got || 'no picture'); const all = JSON.parse(got), kept = {};
  for (const [id, { picture, ...rest }] of Object.entries(all)) { const bytes = Buffer.from(picture.split(',')[1], 'base64'); await writeFile(to ? join(to, `${id}.jpg`) : join(root, 'public/coaches', `${id}-ref.jpg`), bytes); kept[id] = { ...rest, bytes: bytes.length, glb: createHash('sha256').update(await readFile(join(root, list.find(c => c.id === id).glb))).digest('hex') /* the file it was drawn from (issue 2436) */ }; console.log(`public/coaches/${id}-ref.jpg: ${Math.round(bytes.length / 1024)} KB`); }
  if (!to) await writeFile(join(root, 'scripts/coach/reference.json'), JSON.stringify(kept, null, 1) + '\n');
} finally { browser.kill(); server.close(); await sleep(300); await rm(profile, { recursive: true, force: true }).catch(() => {}); }
process.exit();
