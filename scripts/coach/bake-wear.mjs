// The clothes drawn into a coach's GLB itself (我的造型, src/outfits/README.md): the garments of scripts/coach/glb-wear.mjs (their cloth pictures,
// masks and lengths) are put on her by src/coach/model/wear.js, as the app does, but drawn where each point lies in her own picture (uvBake) and
// laid over that picture. So the file shows the new clothes anywhere it is opened, not only in the app. Her body, bones and other pictures are
// not touched. Headless Chrome; nothing goes out.
//   node scripts/coach/bake-wear.mjs <in.glb> <wear.json> <out.glb>        wear.json: { top?: { …, picture: base64 webp }, bottom?: {…} }
import { createServer } from 'node:http'; import { spawn } from 'node:child_process';
import { closeWithTool } from '../close-with-tool.mjs'; import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path'; import { tmpdir } from 'node:os'; import { fileURLToPath } from 'node:url'; import { findChrome } from '../chrome.mjs';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';

const root = fileURLToPath(new URL('../../', import.meta.url)), types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json' };
const PAGE = `<!doctype html><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">
import * as THREE from 'three'; import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const V = (await (await fetch('/src/app.js')).text()).match(/coach-glb\\.js(\\?v=[^'"]*)/)?.[1] || '', load = p => import(p + V);
try {
  const { inspectHumanoidRig } = await load('/src/coach/lesson/humanoid-rig.js'), { createWear } = await load('/src/coach/model/wear.js'), wearing = await (await fetch('/__wear.json')).json();
  const gltf = await new GLTFLoader().parseAsync(await (await fetch('/__in.glb')).arrayBuffer(), ''), model = gltf.scene, checked = inspectHumanoidRig(model);
  if (!checked.diagnostics.compatible) throw new Error('the skeleton is not one the app knows'); for (const [name, bone] of checked.bones) bone.name = name; model.updateMatrixWorld(true);
  const picture = async b64 => { const i = new Image(); i.src = 'data:image/webp;base64,' + b64; await i.decode(); const t = new THREE.Texture(i); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  const wear = createWear(model); for (const kind of ['top', 'bottom']) if (wearing[kind]) { const { picture: p, ...g } = wearing[kind]; wear.wear(kind, { ...g, map: await picture(p) }); }
  // Each picture of hers that a dressed material draws with: which image of the file it is, and the materials on it.
  const by = new Map(); model.traverse(o => { if (!o.isMesh) return; o.frustumCulled = false; for (const m of [o.material].flat()) { if (!m?.userData?.wear || !m.map) continue; const at = gltf.parser.associations.get(m.map); const image = at?.textures != null ? gltf.parser.json.textures[at.textures].source : null; if (image == null) continue; (by.get(image) || by.set(image, { map: m.map, materials: new Set() }).get(image)).materials.add(m); } });
  const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true }), scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); scene.add(model); wear.bake(true);
  const all = []; model.traverse(o => { if (o.isMesh) for (const m of [o.material].flat()) all.push(m); }); const kept = all.map(m => [m, m.visible, m.side, m.blending, m.depthTest, m.transparent]);
  const out = {};
  for (const [image, { map, materials }] of by) {
    const W = map.image.width, H = map.image.height, target = new THREE.WebGLRenderTarget(W, H); for (const m of all) { m.visible = materials.has(m); m.side = THREE.DoubleSide; m.blending = THREE.NoBlending; m.depthTest = false; m.transparent = false; m.needsUpdate = true; }
    const draw = () => { renderer.setRenderTarget(target); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, camera); const px = new Uint8Array(W * H * 4); renderer.readRenderTargetPixels(target, 0, 0, W, H, px); renderer.setRenderTarget(null); return px; };
    const baked = draw(); wear.bake('used'); const usedPx = draw(); wear.bake(true); target.dispose();
    // Her own picture, and the clothes laid over it wholly (half-drawn, her old clothes' seams showed through). Around each piece of the picture is
    // a margin the phone reads from when she is small on the screen: there the clothes' colour goes on outwards, so no line of her old clothes shows.
    const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; const g = canvas.getContext('2d'); g.drawImage(map.image, 0, 0, W, H); const own = g.getImageData(0, 0, W, H), px = own.data;
    const a = new Uint8Array(W * H), used = new Uint8Array(W * H), c = new Uint8ClampedArray(W * H * 3); let front = [];
    for (let i = 0; i < W * H; i++) { used[i] = usedPx[i * 4 + 3] > 8 ? 1 : 0; if (baked[i * 4 + 3] > 8) { a[i] = 1; front.push(i); c[i * 3] = baked[i * 4]; c[i * 3 + 1] = baked[i * 4 + 1]; c[i * 3 + 2] = baked[i * 4 + 2]; } }
    const reach = Math.ceil(Math.max(W, H) / 128);
    for (let step = 0; step < reach && front.length; step++) { const next = []; for (const i of front) { const x = i % W, y = (i - x) / W; for (const k of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) { if (k < 0 || a[k] || (used[k] && step > 2)) continue; a[k] = 1; c[k * 3] = c[i * 3]; c[k * 3 + 1] = c[i * 3 + 1]; c[k * 3 + 2] = c[i * 3 + 2]; next.push(k); } } front = next; }
    let changed = 0; for (let i = 0; i < W * H; i++) { if (!a[i]) continue; changed++; for (let k = 0; k < 3; k++) px[i * 4 + k] = c[i * 3 + k]; }
    g.putImageData(own, 0, 0); const mime = gltf.parser.json.images[image].mimeType || 'image/png'; out[image] = { mime, data: canvas.toDataURL(mime === 'image/jpeg' ? 'image/jpeg' : 'image/png', .93).split(',')[1], changed, size: [W, H] };
  }
  for (const [m, visible, side, blending, depthTest, transparent] of kept) Object.assign(m, { visible, side, blending, depthTest, transparent });
  window.result = JSON.stringify(out);
} catch (error) { window.result = 'FAIL ' + error.stack; }</script>`;

/** The GLB with these images' bytes in place of their own; everything else as it was. */
export function withImages(glb, images) {
  const long = glb.readUInt32LE(12), json = JSON.parse(glb.subarray(20, 20 + long).toString('utf8')), binAt = 20 + long, bin = glb.subarray(binAt + 8, binAt + 8 + glb.readUInt32LE(binAt));
  const views = json.bufferViews.map((v, i) => { const own = Object.entries(images).find(([image]) => json.images[image]?.bufferView === i); return own ? Buffer.from(own[1].data, 'base64') : bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength); });
  const parts = []; let at = 0; views.forEach((bytes, i) => { const pad = (4 - (at % 4)) % 4; if (pad) { parts.push(Buffer.alloc(pad)); at += pad; } json.bufferViews[i].byteOffset = at; json.bufferViews[i].byteLength = bytes.length; parts.push(bytes); at += bytes.length; });
  for (const [image, { mime }] of Object.entries(images)) json.images[image].mimeType = mime;
  let body = Buffer.concat(parts); if (body.length % 4) body = Buffer.concat([body, Buffer.alloc(4 - body.length % 4)]); json.buffers[0].byteLength = body.length;
  let text = Buffer.from(JSON.stringify(json), 'utf8'); if (text.length % 4) text = Buffer.concat([text, Buffer.alloc(4 - text.length % 4, 0x20)]);
  const head = Buffer.alloc(20); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + text.length + 8 + body.length, 8); head.writeUInt32LE(text.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
  const binHead = Buffer.alloc(8); binHead.writeUInt32LE(body.length, 0); binHead.writeUInt32LE(0x004e4942, 4); return Buffer.concat([head, text, binHead, body]);
}

/** glb: a Buffer; wear: { top?, bottom? } → the GLB with them drawn in. */
export async function bakeWear(glb, wear, signal) {
  const server = createServer(async (q, r) => { const path = decodeURIComponent(new URL(q.url, 'http://x').pathname); try { const body = path === '/' ? PAGE : path === '/__in.glb' ? glb : path === '/__wear.json' ? JSON.stringify(wear) : await readFile(join(root, path.replace(/\.\./g, ''))); r.writeHead(200, { 'content-type': path === '/' ? 'text/html' : types[extname(path)] || 'application/octet-stream' }); r.end(body); } catch { r.writeHead(404); r.end(); } });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok)); const profile = await mkdtemp(join(tmpdir(), 'yoga2-bake-'));
  const browser = closeWithTool(spawn(findChrome(), ['--headless=new', `--user-data-dir=${profile}`, '--remote-debugging-port=0', '--no-first-run', `http://127.0.0.1:${server.address().port}/`], { stdio: 'ignore' }));
  try {
    let target; for (let i = 0; i < 60 && !target; i++) { await sleep(300, null, { signal }); try { const port = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; target = (await (await fetch(`http://127.0.0.1:${port}/json`, { signal })).json()).find(t => t.type === 'page'); } catch { /* not up yet */ } }
    if (!target) throw new Error('Chrome did not start'); const ws = new WebSocket(target.webSocketDebuggerUrl); await once(ws, 'open', { signal }); let got = null; ws.onmessage = e => { got = JSON.parse(e.data).result?.result?.value ?? got; };
    for (let i = 0; i < 400 && !got; i++) { ws.send(JSON.stringify({ id: i + 1, method: 'Runtime.evaluate', params: { expression: 'window.result', returnByValue: true } })); await sleep(500, null, { signal }); }
    ws.close(); if (!got?.startsWith('{')) throw new Error(got || 'no picture'); const images = JSON.parse(got); if (!Object.values(images).some(i => i.changed > 1000)) throw new Error('nothing was drawn'); return withImages(glb, images);
  } finally { browser.kill(); server.close(); await sleep(300); await rm(profile, { recursive: true, force: true }).catch(() => {}); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [input, wearFile, output] = process.argv.slice(2); if (!output) { console.error('usage: node scripts/coach/bake-wear.mjs <in.glb> <wear.json> <out.glb>'); process.exit(1); }
  const made = await bakeWear(await readFile(resolve(input)), JSON.parse(await readFile(resolve(wearFile), 'utf8'))); await writeFile(resolve(output), made); console.log(`${output}: ${(made.length / 1e6).toFixed(1)} MB`); process.exit();
}
