// 「造型編輯」 worked from one end to the other in a real browser (issue 3124; the person, 2027-01-02: 「建立test case 把造型編輯test 補齊」). The unit tests
// (tests/look-editor.test.js) read the files and use stand-ins; here the app's own page is opened, the Cosplay hall entered, and every tool of the editor
// is used on the coach who is there: what it says and what is drawn are looked at.
//   node scripts/check-look-editor.mjs                 (CHROMIUM_BIN to pick Chrome, YOGA2_SOFTWARE=1 to draw without the graphics card)
//   node scripts/check-look-editor.mjs --only=photo    only the checks with that in their name
//   node scripts/check-look-editor.mjs --app=ios       the page the apps carry (npm run build first), as that app opens it: ios, android, mac, windows
// Without a sound. Writes test-results/look-editor/: a picture after each check, result.json. Exits 1 when a check fails.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { deflateSync } from 'node:zlib';
import { closeWithTool } from './close-with-tool.mjs';
import { drawWith, findChrome, freePort } from './chrome.mjs';
import { SILENT_PAGE } from './silent-page.mjs';

const app = process.argv.find(a => a.startsWith('--app='))?.slice(6) || '', root = resolve(app ? 'dist' : '.'), out = resolve(`test-results/look-editor${app && '-' + app}`), only = process.argv.find(a => a.startsWith('--only='))?.slice(7), PORTRAIT = [390, 844];
await rm(out, { recursive: true, force: true }); const files = join(out, 'files'), saved = join(out, 'saved'); await mkdir(files, { recursive: true }); await mkdir(saved);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.css': 'text/css', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg' };
const server = createServer(async (ask, answer) => {
  let path = decodeURIComponent(new URL(ask.url, 'http://x').pathname); if (path.endsWith('/')) path += 'index.html';
  try { if (path.includes('..')) throw new Error(path); const data = await readFile(join(root, path)); answer.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' }); answer.end(data); } catch { answer.writeHead(404); answer.end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const site = `http://127.0.0.1:${server.address().port}/`, debug = await freePort(), chrome = findChrome(); assert.ok(chrome, 'Set CHROMIUM_BIN to an installed Chromium/Chrome executable.');
const profile = await mkdtemp(join(tmpdir(), 'yoga2-look-editor-')), sleep = ms => new Promise(done => setTimeout(done, ms));
const browser = spawn(chrome, ['--headless=new', '--mute-audio', `--user-data-dir=${profile}`, `--remote-debugging-port=${debug}`, '--no-first-run', '--no-sandbox', '--disable-dev-shm-usage', ...drawWith(), '--ignore-gpu-blocklist',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', `--window-size=${PORTRAIT}`, 'about:blank'], { stdio: 'ignore' });
closeWithTool(browser);

// --- files to open: a picture, a model of two triangles that moves, scripts -----------------------------------------------------------------------
const crc = data => { let c = ~0; for (const b of data) { c ^= b; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xedb88320 : 0); } return ~c >>> 0; };
const chunk = (name, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length); b.write(name, 4, 'latin1'); data.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
function png(side, color) {
  const head = Buffer.alloc(13), rows = Buffer.alloc(side * (1 + side * 3)); head.writeUInt32BE(side); head.writeUInt32BE(side, 4); head.set([8, 2], 8);
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) rows.set(color(x / side, y / side), y * (1 + side * 3) + 1 + x * 3);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}
function movingPlane() {
  const floats = (...v) => Buffer.from(new Float32Array(v).buffer), parts = [floats(-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0), floats(0, 1, 1, 1, 1, 0, 0, 0), Buffer.from(new Uint16Array([0, 1, 2, 0, 2, 3]).buffer), floats(0, 1), floats(0, 0, 0, 1, 0, 0), png(64, () => [180, 140, 120])];
  let at = 0; const views = parts.map(p => { const view = { buffer: 0, byteOffset: at, byteLength: p.length }; at += p.length + (-p.length & 3); return view; }), bin = Buffer.alloc(at); parts.forEach((p, i) => p.copy(bin, views[i].byteOffset));
  const array = (bufferView, count, type, more = {}) => ({ bufferView, componentType: 5126, count, type, ...more });
  let json = Buffer.from(JSON.stringify({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'Plane' }], meshes: [{ primitives: [{ attributes: { POSITION: 0, TEXCOORD_0: 1 }, indices: 2, material: 0 }] }], materials: [{ name: 'Cloth', pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0 } }], textures: [{ source: 0 }], images: [{ bufferView: 5, mimeType: 'image/png' }],
    accessors: [array(0, 4, 'VEC3', { min: [-1, -1, 0], max: [1, 1, 0] }), array(1, 4, 'VEC2'), { bufferView: 2, componentType: 5123, count: 6, type: 'SCALAR' }, array(3, 2, 'SCALAR', { min: [0], max: [1] }), array(4, 2, 'VEC3')], animations: [{ name: 'Slide', channels: [{ sampler: 0, target: { node: 0, path: 'translation' } }], samplers: [{ input: 3, output: 4 }] }], buffers: [{ byteLength: at }], bufferViews: views }));
  json = Buffer.concat([json, Buffer.alloc(-json.length & 3, 32)]); const head = Buffer.alloc(20), mid = Buffer.alloc(8); [0x46546c67, 2, 28 + json.length + at, json.length, 0x4e4f534a].forEach((v, i) => head.writeUInt32LE(v, i * 4)); mid.writeUInt32LE(at); mid.writeUInt32LE(0x4e4942, 4);
  return Buffer.concat([head, json, mid, bin]);
}
const glbJson = data => { assert.equal(data.readUInt32LE(0), 0x46546c67, 'not a GLB'); assert.equal(data.readUInt32LE(8), data.length, 'the GLB’s length'); return JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12))); };
const file = name => join(files, name), put = (name, data) => writeFile(file(name), data);
await put('photo.png', png(128, (x, y) => [30 + 200 * x, 60 + 150 * y, 210])); await put('flower.png', png(256, (x, y) => { const a = Math.atan2(y - 0.5, x - 0.5), r = Math.hypot(x - 0.5, y - 0.5); return r < 0.08 ? [250, 210, 60] : r < 0.22 + 0.13 * Math.cos(5 * a) ? [225, 60, 90] : [40, 110 + 60 * y, 90]; })); await put('moving.glb', movingPlane()); await put('notes.txt', 'not a model');
// What a script of somebody else's could reach. It says so by failing.
await put('good.glb-task.js', `export default async function run({selectUV,loadPhoto,project,apply}){
  const open=[];try{localStorage.length;open.push('storage')}catch{} try{parent.document.title;open.push('the page')}catch{} try{await fetch('${site}version.json');open.push('the network')}catch{}
  if(open.length)throw Error('open: '+open);
  selectUV({material:0,polygon:[[.25,.25],[.35,.25],[.35,.35],[.25,.35]]});await loadPhoto('photo.png');project({scale:100});apply();
}`);
await put('bad.glb-task.js', 'export default async function run({selectUV}){selectUV({material:99,polygon:[[0,0],[1,0],[1,1]]})}'); await put('broken.glb-task.js', 'export default async function run({{');

// --- the browser ----------------------------------------------------------------------------------------------------------------------------------
let target; for (let i = 0; i < 80 && !target; i++) { await sleep(500); try { target = (await (await fetch(`http://127.0.0.1:${debug}/json`)).json()).find(t => t.type === 'page'); } catch { /* starting */ } }
assert.ok(target, 'Chrome did not start');
const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', no, { once: true }); });
let asked = 0; const waiting = new Map(), thrown = [], dialogs = [];
const LONGEST = 200000; // ms: a page that answers nothing ends the check, not the whole run
const send = (method, params = {}) => new Promise((ok, no) => { const id = ++asked, late = setTimeout(() => { waiting.delete(id); no(new Error(`${method}: no answer`)); }, LONGEST); waiting.set(id, m => { clearTimeout(late); ok(m); }); ws.send(JSON.stringify({ id, method, params })); });
ws.addEventListener('message', event => {
  const m = JSON.parse(event.data); if (m.id) { waiting.get(m.id)?.(m); waiting.delete(m.id); return; }
  if (m.method === 'Runtime.exceptionThrown') thrown.push((m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 300));
  if (m.method === 'Page.javascriptDialogOpening') { dialogs.push(m.params.message); void send('Page.handleJavaScriptDialog', { accept: true }); }
});
const HELP = 'const $=i=>document.getElementById(i),sleep=ms=>new Promise(r=>setTimeout(r,ms)),until=async(f,ms=20000)=>{const end=performance.now()+ms;while(performance.now()<end){try{const v=await f();if(v)return v}catch{}await sleep(60)}return false},seen=e=>Boolean(e&&e.getClientRects().length&&getComputedStyle(e).visibility!=="hidden");';
const FRAME = `const f=document.querySelector('#look-editor iframe'),d=f?.contentDocument,w=f?.contentWindow,g=i=>d.getElementById(i),on=i=>g(i).classList.contains('on'),set=(i,v,type='input')=>{g(i).value=v;g(i).dispatchEvent(new Event(type,{bubbles:true}))},tick=()=>new Promise(r=>w.requestAnimationFrame(()=>w.requestAnimationFrame(r))),toast=()=>g('toast').hidden?'':g('toast').innerText,marked=()=>Number((g('fabricLabel').textContent.match(/可填補 ([\\d,]+)/)||[0,'0'])[1].replaceAll(',',''));`;
const page = async body => { const r = await send('Runtime.evaluate', { expression: `(async()=>{${HELP}${body}})()`, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.error || r.result.exceptionDetails) throw new Error(r.error?.message || r.result.exceptionDetails.exception?.description || 'the page threw'); return r.result.result.value; };
const ed = body => page(FRAME + body);
const shot = async name => writeFile(join(out, `${name}.jpg`), Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality: 75 })).result.data, 'base64'));
const size = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 1000 });
const tab = name => ed(`if(g('app-menu').hidden)g('app-more').click();g('app-tabs').children[${['look', 'edit', 'parts', 'files'].indexOf(name)}].click();if(g('app-${name}').hidden)throw Error('the page ${name} did not open');await tick()`);
const give = async (id, ...names) => { const { result } = await send('Runtime.evaluate', { expression: `document.querySelector('#look-editor iframe').contentDocument.getElementById('${id}')` }); const r = await send('DOM.setFileInputFiles', { files: names.map(file), objectId: result.result.objectId }); if (r.error) throw new Error(r.error.message); };
const mouse = (type, x, y, more = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...more });
const at = async (x, y) => { const s = await ed("const r=g('stage').getBoundingClientRect();return [r.left,r.top,r.width,r.height]"); return [s[0] + s[2] * x, s[1] + s[3] * y]; }; // a place in the picture, 0 to 1
const click = async (x, y) => { const p = await at(x, y); await mouse('mousePressed', ...p); await mouse('mouseReleased', ...p); await sleep(150); await ed('await tick()'); };
const draw = async (...points) => { const ps = []; for (const p of points) ps.push(await at(...p)); await mouse('mousePressed', ...ps[0]); for (const p of ps.slice(1)) await mouse('mouseMoved', ...p); await mouse('mouseReleased', ...ps.at(-1)); await sleep(150); await ed('await tick()'); };
/** Chrome's own fingers on the picture: fingers('down'|'move', { id: [x, y] }) with every finger that is on it, fingers('up') for all at once (Chrome cannot
 *  lift one of two: hand() below does). Places are 0 to 1. */
const fingers = async (what, on = {}) => { const touchPoints = []; for (const [id, p] of Object.entries(on)) { const [x, y] = await at(...p); touchPoints.push({ x, y, id: Number(id) }); } const r = await send('Input.dispatchTouchEvent', { type: { down: 'touchStart', move: 'touchMove', up: 'touchEnd' }[what], touchPoints }); assert.ok(!r.error, `${what}: ${r.error?.message}`); await sleep(16); };
/** Two fingers from one distance to another (of the picture's height), about the middle. first: the finger that goes down first, 1 or 2. */
const apart = gap => ({ 1: [0.5, 0.5 - gap / 2], 2: [0.5, 0.5 + gap / 2] }), one = (id, gap) => ({ [id]: apart(gap)[id] });
const spread = async (from, to) => { for (let i = 1; i <= 6; i++) await fingers('move', apart(from + (to - from) * i / 6)); };
const pinch = async (from, to, first = 1) => { await fingers('down', one(first, from)); await fingers('down', apart(from)); await spread(from, to); await fingers('up'); await ed('await tick()'); };
/** Fingers put down, moved and lifted one by one, as a hand does: steps of [what, id, [x, y]]. Made in the page, and sent where a captured one goes. */
const hand = steps => ed(`const E=w.Element.prototype,own=[E.setPointerCapture,E.releasePointerCapture],held=w.__held=w.__held||new Map(),down=w.__down=w.__down||new Map();E.setPointerCapture=function(i){held.set(i,this)};E.releasePointerCapture=function(i){if(held.get(i)===this)held.delete(i)};
  try{const r=g('stage').getBoundingClientRect();for(const [what,id,p] of ${JSON.stringify(steps)}){const at=p?[r.left+r.width*p[0],r.top+r.height*p[1]]:down.get(id).at;if(what==='down')down.set(id,{at,first:!down.size});down.get(id).at=at;
    const to=held.get(id)||(g('trace').hidden?g('view'):g('trace'));to.dispatchEvent(new w.PointerEvent('pointer'+what,{bubbles:true,cancelable:true,composed:true,pointerId:id,pointerType:'touch',isPrimary:down.get(id).first,button:what==='move'?-1:0,buttons:what==='up'||what==='cancel'?0:1,clientX:at[0],clientY:at[1]}));
    if(what==='up'||what==='cancel'){held.delete(id);down.delete(id)}}}finally{[E.setPointerCapture,E.releasePointerCapture]=own}await tick()`);
/** Where the camera is: how far from what it looks at. */
const eye = async () => { const v = JSON.parse(await savedBy("g('save').click()", '.view.json')); return { far: Math.hypot(...v.position.map((p, i) => p - v.target[i])), position: v.position, target: v.target }; };
/** What the editor draws, small; and how much of it is another picture, 0 to 1. */
const look = () => ed("await tick();const c=document.createElement('canvas');c.width=120;c.height=120;const x=c.getContext('2d');x.drawImage(g('view'),0,0,120,120);return [...x.getImageData(0,0,120,120).data]");
const differ = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) n++; return n * 4 / a.length; };
const changed = (a, b, what, least = 0.001) => assert.ok(differ(a, b) >= least, `${what}: the picture did not change`), same = (a, b, what, most = 0.004) => assert.ok(differ(a, b) <= most, `${what}: the picture is another one (${differ(a, b).toFixed(4)})`);
/** What is saved as a file with this ending when body is done in the editor. */
const savedBy = async (body, ending) => {
  for (const n of await readdir(saved)) if (n.endsWith(ending)) await rm(join(saved, n)); await ed(body);
  for (let i = 0; i < 200; i++) { const n = (await readdir(saved)).find(n => n.endsWith(ending)); if (n) { await sleep(300); return readFile(join(saved, n)); } await sleep(100); } throw new Error(`no ${ending} was saved`);
};
const press = text => page(`const c=await until(()=>[...document.querySelectorAll('.choice')].find(c=>seen(c)&&!c.disabled&&c.innerText.includes(${JSON.stringify(text)})));if(!c)throw Error('no choice: ${text}; there are '+[...document.querySelectorAll('.choice')].map(c=>c.innerText));c.click()`);
const choices = () => page("return [...document.querySelectorAll('.choice')].filter(seen).map(c=>c.innerText.split('\\n')[0])"), choice = (...texts) => page(`return await until(()=>{const all=[...document.querySelectorAll('.choice')].filter(seen).map(c=>c.innerText);return ${JSON.stringify(texts)}.every(t=>all.some(a=>a.includes(t)))},60000)||'there are '+[...document.querySelectorAll('.choice')].map(c=>c.innerText.replaceAll('\\n','|'))`);
const note = text => page(`return await until(()=>document.body.innerText.includes(${JSON.stringify(text)}),90000)`);

const load = async () => { await page("if(!await until(()=>window.__yoga2Tools&&window.__yoga2Levels,120000))throw Error('the app did not start')"); await page("await sleep(1500);await window.__yoga2Tools.call('go_level',{number:8});if(!await until(()=>[...document.querySelectorAll('.choice')].filter(seen).length>3,120000))throw Error('the Cosplay hall did not open')"); };
const openEditor = async (text = '造型編輯') => { await press(text); assert.ok(await page("return await until(()=>document.querySelector('#look-editor.ready'),90000)"), 'the editor did not open'); await ed('await sleep(400);await tick()'); };
/** The editor as it was opened: nothing marked, nothing chosen, the view from the front. */
const calm = () => ed("if(!g('inspect').hidden)g('cancelFix').click();if(g('guide').open)g('done').click();if(!g('clearR').disabled)g('clearR').click();for(const i of ['wire','grid','spin'])if(on(i))g(i).click();g('all').click();g('reset').click();if(!g('app-menu').hidden)g('app-more').click();g('rect').click();g('combine').value='replace';await tick()");
const mark = async () => { await ed("if(!g('app-menu').hidden)g('app-more').click();if(!on('region'))g('region').click();g('rect').click();g('combine').value='replace';await tick()"); await draw([0.47, 0.36], [0.5, 0.38], [0.53, 0.41]); const n = await ed('return marked()'); assert.ok(n > 0, 'nothing was marked'); return n; };
/** Every control of the open page: inside its place, 44 px for a finger, its words whole; nothing over the picture or over another. */
const LAYOUT = `const bad=[],stage=g('stage').getBoundingClientRect(),menu=g('app-menu').getBoundingClientRect(),name=e=>e.id||e.innerText||e.title;if(menu.top<stage.bottom-1&&menu.right>stage.left+1)bad.push('the menu lies over the picture');
  for(const e of g('app-menu').querySelectorAll('button,select,input')){const r=e.getBoundingClientRect();if(!r.width)continue;const room=e.closest('label')?.getBoundingClientRect()||r;if(room.height<43.5)bad.push(name(e)+': '+Math.round(room.height)+' px high');if(r.left<menu.left-1||r.right>menu.right+1)bad.push(name(e)+': outside');if(e.tagName==='BUTTON'&&e.scrollWidth>e.clientWidth+2)bad.push(name(e)+': words cut')}
  const top=[...d.querySelectorAll('#angles button,#axis,header button')].filter(seen).map(e=>[name(e),e.getBoundingClientRect()]);top.forEach(([n,a],i)=>{if(a.right>w.innerWidth+1)bad.push(n+': off the screen');for(const [m,b] of top.slice(i+1))if(a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1)bad.push(n+' over '+m)});return bad`;

// --- the checks, in this order: 「穿上」 and what comes after it leave the editor ------------------------------------------------------------------------
const CHECKS = [
  ['menu: every page fits an upright, a small and a sideways phone and a computer', async () => {
    const bad = []; for (const [width, height] of [[844, 390], [320, 568], [1280, 900], PORTRAIT]) { await size(width, height); await sleep(400); for (const name of ['look', 'edit', 'parts', 'files']) { await tab(name); for (const b of await ed(LAYOUT)) bad.push(`${width}×${height} ${name}: ${b}`); } await shot(`menu-${width}x${height}`); }
    assert.deepEqual(bad, []);
  }],
  ['menu: marking a part, turning and the button itself shut it', async () => {
    for (const id of ['region', 'pick', 'app-more']) { await tab('look'); assert.equal(await ed(`g('${id}').click();await tick();return g('app-menu').hidden`), true, id); }
  }],
  ['view: front, side, back, top and angled are five pictures, 全景 goes back to the front', async () => {
    const all = {}; for (const view of ['front', 'side', 'back', 'top', 'iso']) { await ed(`d.querySelector('[data-v="${view}"]').click();await sleep(250)`); all[view] = await look(); }
    const names = Object.keys(all); names.forEach((a, i) => names.slice(i + 1).forEach(b => changed(all[a], all[b], `${a} and ${b}`, 0.005))); await ed("g('home').click();await sleep(250)"); same(await look(), all.front, '全景');
  }],
  ['view: 線框 draws the mesh over the coach, its slider makes it stronger, off again leaves her as she was', async () => {
    const plain = await look(); await tab('look'); await ed("g('wire').click();await tick()"); assert.equal(await ed("return g('wireControls').hidden"), false); const wire = await look(); changed(plain, wire, '線框', 0.01); await shot('wire');
    await ed("set('wireOpacity',95)"); changed(wire, await look(), '線框不透明度', 0.01); assert.equal(await ed("return g('wireValue').textContent"), '95%'); await ed("set('wireOpacity',35);g('wire').click()"); same(await look(), plain, '線框 off'); assert.equal(await ed("return g('wireControls').hidden"), true);
  }],
  ['view: 格線 and 骨架 show and go', async () => {
    const plain = await look(); for (const id of ['grid', 'bones']) { await ed(`g('${id}').click()`); changed(plain, await look(), id); await ed(`g('${id}').click()`); same(await look(), plain, `${id} off`); }
  }],
  ['view: 旋轉 turns her by itself and stops', async () => {
    const plain = await look(); await ed("g('spin').click()"); await sleep(1500); changed(plain, await look(), '旋轉', 0.005); await ed("g('spin').click()"); const still = await look(); await sleep(600); same(await look(), still, '旋轉 off');
  }],
  ['view: background, light and field of view; 還原預設檢視', async () => {
    const plain = await look(); for (const [id, value] of [['bg', 'white'], ['light', 200], ['fov', 70]]) { await ed(`set('${id}',${JSON.stringify(value)})`); changed(plain, await look(), id, 0.005); await ed("g('reset').click();await sleep(200)"); } same(await look(), plain, '還原');
    assert.deepEqual(await ed("return [g('bg').value,g('light').value,g('fov').value]"), ['dark', '100', '36']);
  }],
  ['view: 模型資訊 says what is in the model', async () => {
    const info = await ed("return g('stats').innerText.replaceAll('\\n',' ')"); for (const word of ['物件', '三角形', '材質', '骨骼', '動畫', '大小']) assert.match(info, new RegExp(`${word}\\s*[\\d,.]+`));
  }],
  ['view: 儲存設定檔 saves it, 載入設定檔 brings it back; one of another model is refused', async () => {
    const view = JSON.parse(await savedBy("set('bg','white');set('fov',60);g('grid').click();g('save').click()", '.view.json')); assert.equal(view.bg, 'white'); assert.equal(view.fov, 60); await ed("g('reset').click();await tick()");
    await put('view.json', JSON.stringify(view)); await give('config', 'view.json'); assert.ok(await ed("return await until(()=>g('bg').value==='white'&&g('fov').value==='60'&&on('grid'))"), 'not brought back');
    await put('other.json', JSON.stringify({ ...view, stamp: 'x' })); await give('config', 'other.json'); assert.ok(await ed("return await until(()=>toast().includes('相符'))"));
  }],
  ['view: 全螢幕, or why not', async () => {
    await ed("g('full').click();await until(()=>d.fullscreenElement||toast().includes('全螢幕'),5000)"); assert.ok(await ed("return Boolean(d.fullscreenElement)||toast().includes('不支援全螢幕')"), 'neither full screen nor a word about it'); await ed("if(d.fullscreenElement)await d.exitFullscreen()");
  }],
  ['parts: the list, 搜尋, the eye and 全部顯示', async () => {
    await tab('parts'); const [rows, said] = await ed("return [g('list').children.length,g('count').textContent]"); assert.ok(rows > 5); assert.match(said, new RegExp(`${rows} / ${rows}`));
    const found = await ed("set('q','teeth');const n=[...g('list').children].filter(r=>!r.hidden);return [n.length,n.every(r=>/teeth/i.test(r.innerText))]"); assert.ok(found[0] > 0 && found[0] < rows && found[1], `搜尋: ${found}`); await ed("set('q','')");
    const plain = await look(); await ed("g('list').children[0].querySelector('button:last-child').click()"); changed(plain, await look(), 'the eye', 0.01); assert.match(await ed("return g('count').textContent"), new RegExp(`${rows - 1} / ${rows}`)); await ed("g('all').click();await sleep(200)"); same(await look(), plain, '全部顯示');
  }],
  ['parts: 單獨檢視, 聚焦 and 外框 of the chosen one', async () => {
    await tab('parts'); await ed("g('list').children[1].querySelector('button').click();await tick()"); assert.equal(await ed("return ['solo','zoom','box'].some(i=>g(i).disabled)"), false); const plain = await look();
    await ed("g('box').click()"); changed(plain, await look(), '外框', 0.0005); await ed("g('box').click();g('zoom').click();await sleep(250)"); changed(plain, await look(), '聚焦', 0.01);
    await ed("g('solo').click();await sleep(250)"); assert.match(await ed("return g('count').textContent"), /顯示 1 \//); assert.equal(await ed("return g('solo').textContent"), '全部顯示'); await shot('solo'); await ed("g('solo').click()"); assert.doesNotMatch(await ed("return g('count').textContent"), /顯示 1 \//);
  }],
  ['parts: 位移 by numbers, 歸零, 復原 and 重做', async () => {
    await tab('parts'); await ed("g('list').children[1].querySelector('button').click()"); const plain = await look(); await ed("set('dX','0.2','change')"); const moved = await look(); changed(plain, moved, 'X 0.2'); await ed("g('undo').click()"); same(await look(), plain, '復原'); await ed("g('redo').click()"); same(await look(), moved, '重做');
    await ed("g('zero').click()"); same(await look(), plain, '歸零'); await ed("g('undo').click();g('undo').click()"); same(await look(), plain, 'back to the start');
  }],
  ['edit: 移動 asks for a part first, then shows its arrows; 刪除 takes the part away and 復原 brings it back', async () => {
    await tab('edit'); await ed("g('move').click()"); assert.ok(await ed("return await until(()=>toast().includes('先點教練'),3000)"), 'no word about choosing a part');
    await tab('parts'); await ed("g('pick').click()"); await tab('parts'); await ed("g('list').children[1].querySelector('button').click()"); await tab('edit'); const plain = await look(), n = await ed("return g('list').children.length"); await ed("g('move').click()"); changed(plain, await look(), 'the arrows', 0.0005); await ed("g('pick').click()"); same(await look(), plain, '轉動 after 移動'); await tab('edit');
    await ed("g('delete').click()"); changed(plain, await look(), '刪除'); assert.match(await ed("return g('count').textContent+toast()"), new RegExp(`${n - 1}.*可按復原`)); await ed("g('undo').click();await tick()"); assert.match(await ed("return g('count').textContent"), new RegExp(`${n} / ${n}`));
  }],
  ['mark: 框選, 圓形 and 套索; 加選, 減選 and 清除', async () => {
    const plain = await look(), box = await mark(); changed(plain, await look(), 'what is marked', 0.0005); await shot('marked');
    await ed("g('combine').value='add'"); await draw([0.47, 0.42], [0.5, 0.43], [0.53, 0.45]); const more = await ed('return marked()'); assert.ok(more > box, `加選: ${box} → ${more}`); await ed("g('combine').value='subtract'"); await draw([0.47, 0.42], [0.5, 0.43], [0.53, 0.45]); assert.ok(await ed('return marked()') < more, '減選');
    await ed("g('clearR').click()"); assert.equal(await ed('return marked()'), 0); same(await look(), plain, '清除');
    await ed("g('combine').value='replace';g('circle').click()"); await draw([0.5, 0.38], [0.52, 0.39], [0.54, 0.4]); assert.ok(await ed('return marked()') > 0, '圓形'); await ed("g('clearR').click();g('free').click()"); assert.equal(await ed("return g('lassoSettings').hidden"), false);
    await draw([0.46, 0.36], [0.54, 0.36], [0.54, 0.41], [0.46, 0.41], [0.46, 0.36]); assert.ok(await ed('return marked()') > 0, '套索');
  }],
  ['mark: 點選擴張 takes the one face that was clicked, again takes it off, 復原選區; 連通色塊 takes the whole color', async () => {
    await ed("if(!on('region'))g('region').click();g('grow').click()"); await click(0.5, 0.39); const one = await ed('return marked()'); assert.ok(one > 0, 'nothing was taken'); await click(0.53, 0.37); const two = await ed('return marked()'); assert.ok(two > one, `a second face: ${one} → ${two}`);
    await click(0.53, 0.37); assert.equal(await ed('return marked()'), one, 'clicked again'); await ed("g('selectionUndo').click()"); assert.equal(await ed('return marked()'), two, '復原選區'); await ed("g('clearR').click();g('growConnected').click()"); await click(0.5, 0.39); assert.ok(await ed(`return await until(()=>marked()>${two}*20)`), '連通色塊'); await ed("g('growConnected').click()");
  }],
  ['mark: 顯示選區輪廓, 不透明度 and 線寬 change how it is drawn, not what is marked', async () => {
    const n = await mark(); await ed("set('outlineOpacity',100)"); const strong = await look(); await ed("set('outlineOpacity',0);g('outlineToggle').click()"); changed(strong, await look(), '不透明度 0, no outline', 0.0005); await ed("g('outlineToggle').click();set('outlineWidth',8);set('outlineOpacity',55)"); assert.equal(await ed('return marked()'), n);
  }],
  ['mark: the wheel still zooms, the coach stays in the middle', async () => {
    await ed("if(!on('region'))g('region').click()"); const plain = await look(), p = await at(0.5, 0.5); for (let i = 0; i < 3; i++) await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: p[0], y: p[1], deltaX: 0, deltaY: -240 }); await sleep(400); changed(plain, await look(), 'the wheel', 0.02);
  }],
  ...Object.entries({ 轉動: "g('pick').click()", 選範圍: "if(!on('region'))g('region').click()", 點選擴張: "if(!on('region'))g('region').click();g('grow').click()" }).flatMap(([mode, enter]) => [
    [`pinch: ${mode}: every one of ten pinches zooms, in and out, whichever finger goes first`, async () => {
      await ed(enter); let was = (await eye()).far; const stuck = [];
      for (const [i, [from, to]] of [...Array(5).fill([0.3, 0.39]), ...Array(5).fill([0.39, 0.3])].entries()) { await pinch(from, to, 1 + i % 2); const { far } = await eye(), by = far / was; if (to > from ? by > 0.9 : by < 1.1) stuck.push(`${i + 1}: ${was.toFixed(3)} → ${far.toFixed(3)}`); was = far; }
      assert.deepEqual(stuck, []); assert.equal(await ed('return marked()'), 0, 'a pinch marked something');
    }],
    [`pinch: ${mode}: fingers lifted one by one, one kept down, a third, a broken-off pinch: the next one zooms`, async () => {
      await ed(enter); let was = (await eye()).far, id = 10; const stuck = [], top = [0.5, 0.35], low = [0.5, 0.65], out = [0.5, 0.74];
      const nearer = async what => { const { far } = await eye(); if (!(far < was * 0.95)) stuck.push(`${what}: ${was.toFixed(3)} → ${far.toFixed(3)}`); was = far; };
      for (const order of ['first', 'second', 'first', 'second']) { const [a, b] = [++id, ++id]; await hand([['down', a, top], ['down', b, low], ['move', b, [0.5, 0.7]], ['move', b, out], ['up', order === 'first' ? a : b], ['up', order === 'first' ? b : a]]); await nearer(`the ${order} finger up first`); }
      const kept = ++id; await hand([['down', kept, top]]); for (let i = 1; i <= 3; i++) { const b = ++id; await hand([['down', b, low], ['move', b, [0.5, 0.7]], ['move', b, out], ['up', b]]); await nearer(`one kept down, ${i}`); } await hand([['up', kept]]);
      if (mode !== '轉動') { const [a, b, c] = [++id, ++id, ++id]; await hand([['down', a, top], ['down', b, low], ['down', c, [0.3, 0.5]], ['move', c, [0.3, 0.55]], ['move', b, [0.5, 0.7]], ['move', b, out], ['up', c], ['up', b], ['up', a]]); await nearer('with a third finger'); }
      const [a, b] = [++id, ++id]; await hand([['down', a, top], ['down', b, low], ['move', b, [0.5, 0.67]], ['cancel', a], ['cancel', b]]); was = (await eye()).far; const [c, e] = [++id, ++id]; await hand([['down', c, top], ['down', e, low], ['move', e, out], ['up', e], ['up', c]]); await nearer('after a broken-off one');
      // The end of a finger that never came (a call, the edge of the glass): the next hand starts anew.
      if (mode !== '轉動') { const [x, y] = [++id, ++id]; await hand([['down', x, top], ['down', y, low], ['up', y]]); await ed('w.__down.clear();w.__held.clear()'); was = (await eye()).far; const [u, v] = [++id, ++id]; await hand([['down', u, top], ['down', v, low], ['move', v, out], ['up', v], ['up', u]]); await nearer('after a finger whose end never came'); }
      assert.deepEqual(stuck, []); assert.equal(await ed('return marked()'), 0, 'two fingers marked something');
    }],
  ]),
  ['pinch: after zooming, one finger still marks, in each way of choosing, and two fingers mark nothing', async () => {
    await ed("if(!on('region'))g('region').click()"); for (const way of ['rect', 'circle', 'free', 'grow']) {
      await ed(`if(!g('clearR').disabled)g('clearR').click();g('home').click();g('${way}').click();g('combine').value='replace';await tick()`); await pinch(0.3, 0.36); await pinch(0.3, 0.33); assert.equal(await ed('return marked()'), 0, `${way}: a pinch marked something`); const before = (await eye()).far;
      await fingers('down', { 1: [0.46, 0.45] }); if (way !== 'grow') for (const p of [[0.5, 0.45], [0.54, 0.47], [0.54, 0.52], [0.48, 0.52]]) await fingers('move', { 1: p }); await fingers('up'); await sleep(200);
      assert.ok(await ed('return marked()') > 0, `${way}: one finger marked nothing`); const after = (await eye()).far; assert.ok(Math.abs(after - before) < 1e-6, `${way}: one finger moved the picture`);
    }
  }],
  ['pinch: 點選擴張: some faces chosen with a finger, then zoomed in and out: it zooms each time, the faces stay chosen, and the next one can be chosen', async () => {
    const tap = async (x, y) => { await fingers('down', { 1: [x, y] }); await fingers('up'); await sleep(200); return ed('return marked()'); };
    await ed("if(!on('region'))g('region').click();g('grow').click()"); await pinch(0.3, 0.37); const one = await tap(0.5, 0.45), two = await tap(0.53, 0.47), three = await tap(0.47, 0.5); assert.ok(one > 0 && two > one && three > two, `chosen: ${one}, ${two}, ${three}`);
    const stuck = []; let was = (await eye()).far; for (const [from, to] of [[0.3, 0.37], [0.3, 0.37], [0.37, 0.3], [0.37, 0.3], [0.3, 0.37], [0.37, 0.3]]) { await pinch(from, to); const { far } = await eye(), by = far / was; if (to > from ? by > 0.9 : by < 1.1) stuck.push(`${was.toFixed(3)} → ${far.toFixed(3)}`); was = far; }
    assert.deepEqual(stuck, []); assert.equal(await ed('return marked()'), three, 'zooming changed what is chosen'); await pinch(0.37, 0.3); assert.notEqual(await tap(0.5, 0.4), three, 'no more can be chosen');
  }],
  ['pinch: zoomed as far as it goes, she is still in the picture, and it zooms out again', async () => {
    for (const mode of ["g('pick').click()", "if(!on('region'))g('region').click()"]) {
      await ed(`g('home').click();${mode}`); for (let i = 0; i < 14; i++) await pinch(0.2, 0.4); const near = await eye(), close = await look(), seen = close.filter((v, i) => i % 4 === 3 && v > 200).length / (close.length / 4); await shot('pinch-nearest');
      assert.ok(seen > 0.9, `only ${(seen * 100).toFixed(0)}% of the picture is her: the camera is inside`); await pinch(0.4, 0.2); const back = await eye(); assert.ok(back.far > near.far * 1.5, `out again: ${near.far.toFixed(4)} → ${back.far.toFixed(4)}`);
    }
  }],
  ['pinch: 聚焦 still goes to a small part after zooming', async () => {
    await pinch(0.2, 0.4); await pinch(0.2, 0.4); await tab('parts'); const far = await ed("const r=[...g('list').children].find(r=>/teeth|eye/i.test(r.innerText));r.querySelector('button').click();await tick();return r.innerText"); await ed("g('zoom').click();await sleep(250)"); const e = await eye(); assert.ok(e.far < 0.6, `${far}: ${e.far.toFixed(3)}`);
  }],
  ['paint: 填顏色 is looked at, 強度 and 看原色, 取消 leaves nothing', async () => {
    await mark(); await ed("g('uniform').click();await until(()=>!g('inspect').hidden);set('anyColor','#d84b6b')"); const filled = await look(); await ed("set('power',20)"); changed(filled, await look(), '強度', 0.0005); await ed("set('power',100);g('compare').click()"); changed(filled, await look(), '看原色', 0.0005); await ed("g('cancelFix').click()"); assert.equal(await ed('return w.glbEditor.edited'), false);
  }],
  ['paint: 取樣外圍顏色 and 抹勻顏色 from the menu and the sheet', async () => {
    await mark(); await tab('edit'); await ed("g('preview').click()"); assert.ok(await ed("return await until(()=>!g('inspect').hidden&&/外圍取樣/.test(g('fabricLabel').textContent))"), '取樣外圍顏色'); await ed("g('cancelFix').click()"); await mark(); await ed("g('smooth').click()"); assert.ok(await ed("return await until(()=>!g('inspect').hidden&&/均勻預覽/.test(g('fabricLabel').textContent))"), '抹勻顏色'); await ed("g('cancelFix').click()");
  }],
  ['paint: 貼照片, moved, turned and made larger, 填補, 復原 and 重做', async () => {
    await mark(); await give('photoFile', 'notes.txt'); assert.ok(await ed("return await until(()=>toast().includes('照片無法讀取'))"), 'a text file was taken for a photo'); await give('photoFile', 'photo.png'); assert.ok(await ed("return await until(()=>!g('photoBox').hidden)"), 'the photo did not come');
    const plain = await look(); await ed("g('project').click();await until(()=>!g('projectControls').hidden);set('pMatch',0);set('pFeather',0) /* as a sticker: what each slider moves is seen */"); let last = await look(); changed(plain, last, '貼到選的範圍', 0.0005); await shot('photo'); for (const [id, value] of [['pScale', 220], ['pAngle', 90], ['pX', 60], ['pY', -60]]) { await ed(`set('${id}',${value})`); const next = await look(); changed(last, next, id, 0.0001); last = next; }
    await ed("g('apply').click();g('pMatch').value=60"); assert.ok(await ed("return await until(()=>toast().includes('填好了'))")); assert.equal(await ed('return w.glbEditor.edited'), true); await ed("g('clearR').click()"); const done = await look(); await ed("g('undo').click()"); changed(done, await look(), '復原', 0.0005); await ed("g('redo').click()"); same(await look(), done, '重做');
  }],
  ['paint: 貼照片 grows into the coach: no hard edge, upright and whole on faces chosen one by one too, 融入周圍顏色 and 邊緣羽化 as they are set', async () => {
    // The largest step from one pixel to the next across the part: a sticker has it at its edge.
    const line = (y, x0 = 0.44, x1 = 0.56) => ed(`await tick();const v=g('view'),c=document.createElement('canvas'),n=Math.round(v.width*${x1 - x0});c.width=n;c.height=1;const x=c.getContext('2d');x.drawImage(v,Math.round(v.width*${x0}),Math.round(v.height*${y}),n,1,0,0,n,1);return [...x.getImageData(0,0,n,1).data]`);
    const edges = px => { const all = [], n = px.length / 4; for (let i = 1; i < n; i++) if (i < n * 0.34 || i > n * 0.66) all.push(Math.max(...[0, 1, 2].map(k => Math.abs(px[4 * i + k] - px[4 * i + k - 4])))); return Math.max(...all); }; // the photo's own pattern lies between
    const was = await ed('return w.glbEditor.edited'); await mark(); const bare = await line(0.385); await ed("g('outlineToggle').checked&&g('outlineToggle').click()"); await give('photoFile', 'flower.png'); await ed("await until(()=>!g('photoBox').hidden);await sleep(300);for(const [i,v] of [['pScale',100],['pAngle',0],['pX',0],['pY',0]])g(i).value=v;g('project').click();await until(()=>!g('projectControls').hidden)");
    const set = await ed("return [+g('pFeather').value,+g('pMatch').value]"); assert.ok(set[0] >= 6, `the edge is not faded: ${set}`); assert.equal(set[1], 60); const shown = await line(0.385), soft = edges(shown); assert.ok(Math.max(...shown.map((v, i) => Math.abs(v - bare[i]))) > 60, 'the photo is blended away'); await shot('blend-rect');
    await ed("set('pMatch',0)"); const faded = await look(); await ed("set('pFeather',0)"); const hard = edges(await line(0.385)); await shot('blend-rect-off'); changed(faded, await look(), '邊緣羽化', 0.0002);
    assert.ok(soft < hard * 0.5, `the edge: ${hard} without, ${soft} with`); await ed("set('pMatch',100)"); const led = edges(await line(0.385)); await shot('blend-rect-match'); assert.ok(led < hard * 0.7, `融入周圍顏色 alone: ${hard} → ${led}`); await ed("g('cancelFix').click();g('clearR').click()");
    await ed("g('grow').click()"); await give('photoFile', 'photo.png'); for (const [x, y] of [[0.47, 0.37], [0.49, 0.37], [0.51, 0.37], [0.53, 0.37], [0.47, 0.39], [0.49, 0.39], [0.51, 0.39], [0.53, 0.39], [0.48, 0.38], [0.5, 0.38], [0.52, 0.38]]) await click(x, y);
    await ed("g('project').click();await until(()=>!g('projectControls').hidden);set('pMatch',0);set('pFeather',0)"); await shot('blend-grown-off'); const row = await line(0.38, 0.475, 0.525), red = i => row[4 * Math.floor(i * (row.length / 4 - 1))]; assert.ok(red(0.9) > red(0.1) + 20, `the photo is turned on the faces: red ${red(0.1)} → ${red(0.9)}`);
    await ed("set('pMatch',60);set('pFeather',12)"); await shot('blend-grown'); await ed("g('cancelFix').click();g('clearR').click();g('rect').click();g('outlineToggle').checked||g('outlineToggle').click()"); assert.equal(await ed('return w.glbEditor.edited'), was, '取消 left something');
  }],
  ['paint: another 編輯網格 after painting keeps the paint', async () => {
    await ed("g('clearR').click()"); const painted = await look(); await tab('edit'); const was = await ed("return g('paintTarget').selectedOptions[0].text"); await ed("g('paintTarget').value='1';g('paintTarget').dispatchEvent(new Event('change'))"); assert.ok(await ed(`return await until(()=>g('paintTarget').selectedOptions[0]?.text!==${JSON.stringify(was)}&&!g('paintTarget').disabled,60000)`), 'still the first'); await ed('await sleep(500)'); assert.equal(await ed('return w.glbEditor.edited'), true);
    await ed("g('home').click();await sleep(250)"); same(await look(), painted, 'the paint', 0.01);
  }],
  ['files: 匯出 GLB holds the whole coach, with another picture on her', async () => {
    const made = glbJson(await savedBy("g('export').click()", '.glb')), first = glbJson(await readFile(resolve('public/models/luna-v2.glb'))); for (const part of ['meshes', 'materials', 'nodes', 'skins']) assert.equal(made[part]?.length, first[part]?.length, part);
  }],
  ['files: 匯出 PNG, with and without the background', async () => {
    const corner = async () => page(`const b=Uint8Array.from(atob(${JSON.stringify((await savedBy("g('png').click()", '.png')).toString('base64'))}),c=>c.charCodeAt(0)),i=await createImageBitmap(new Blob([b])),c=new OffscreenCanvas(i.width,i.height),x=c.getContext('2d');x.drawImage(i,0,0);return [i.width>200,x.getImageData(2,2,1,1).data[3]]`);
    await tab('files'); if (await ed("return g('alpha').checked")) await ed("g('alpha').click()"); assert.deepEqual(await corner(), [true, 255]); await ed("g('alpha').click()"); assert.deepEqual(await corner(), [true, 0]);
  }],
  ['files: 操作說明 opens and shuts', async () => {
    await tab('files'); assert.equal(await ed("g('help').click();return g('guide').open&&g('guide').innerText.length>200"), true); assert.equal(await ed("g('done').click();return g('guide').open"), false);
  }],
  ...(app ? [['files: a store’s app has no 執行腳本, and everything else of the menu', async () => {
    await tab('files'); assert.deepEqual(await ed("return ['runScript','scriptFiles','choose','photoFile','png','help'].map(i=>Boolean(g(i)))"), [false, false, true, true, true, true]); assert.equal(await page('return window.__yoga2Custom().ok'), true, 'something made for one player is in the app');
  }]] : [['files: 執行腳本 paints, and reaches neither what the page keeps, nor the page, nor the network; what is wrong with one is said', async () => {
    await page("localStorage.setItem('yoga2.check','x')"); dialogs.length = 0; await give('scriptFiles', 'good.glb-task.js', 'photo.png'); assert.match(await ed("return await until(()=>/腳本(執行完成|失敗)/.test(toast())&&toast(),60000)") || 'nothing was said', /腳本執行完成/); assert.match(dialogs.join(), /你信任的腳本/);
    await give('scriptFiles', 'bad.glb-task.js'); assert.ok(await ed("return await until(()=>toast().includes('材質 99'))"), 'a wrong material'); await give('scriptFiles', 'broken.glb-task.js'); assert.ok(await ed("return await until(()=>/腳本失敗.*SyntaxError/.test(toast()))"), 'a broken file'); await give('scriptFiles', 'photo.png'); assert.ok(await ed("return await until(()=>toast().includes('請同時選擇一支'))"), 'no script'); assert.equal(await ed("return d.querySelectorAll('iframe').length"), 0, 'its frame is left');
  }]]),
  ['files: 開啟模型 refuses what is no GLB, asks before an edit goes, and opens another one', async () => {
    await give('choose', 'notes.txt'); assert.ok(await ed("return await until(()=>toast().includes('.glb'))")); dialogs.length = 0; await give('choose', 'moving.glb'); assert.ok(await ed("return await until(()=>g('list').children.length===1)"), 'not opened'); assert.match(dialogs.join(), /放棄修改/);
  }],
  ['edit: 動畫 of a model that has one plays, stops and is drawn along', async () => {
    if (await ed("return g('list').children.length!==1")) { await give('choose', 'moving.glb'); await ed("await until(()=>g('list').children.length===1)"); }
    await tab('edit'); assert.deepEqual(await ed("return [g('anim').hidden,seen(g('app-still')),g('clip').selectedOptions[0].text]"), [false, false, 'Slide']); await shot('animation');
    if (!await ed("return g('play').title==='播放'")) await ed("g('play').click()"); await ed("set('scrub',0)"); const start = await look(); await ed("set('scrub',900)"); changed(start, await look(), 'drawn along', 0.01); await ed("set('scrub',0);g('play').click()"); await sleep(400); assert.ok(await ed("return Number(g('scrub').value)>0"), '播放'); await ed("g('play').click()"); const held = await ed("return g('scrub').value"); await sleep(300); assert.equal(await ed("return g('scrub').value"), held, '暫停');
  }],
  ['leave: an edit not put on is asked about once; the room is there again', async () => {
    await ed("g('app-close').click()"); if (await page("return Boolean(document.querySelector('#look-editor'))")) { assert.match(await ed('return toast()'), /還沒穿上/); await ed("g('app-close').click()"); } assert.ok(await page("return await until(()=>!document.querySelector('#look-editor'))")); assert.ok((await choices()).includes('造型編輯'));
    await openEditor(); assert.equal(await ed('return w.glbEditor.edited'), false, 'what was left is gone'); await mark(); await ed("g('uniform').click();await until(()=>!g('inspect').hidden);set('anyColor','#d84b6b');g('apply').click();await until(()=>toast().includes('填好了'));g('app-close').click()"); assert.match(await ed('return toast()'), /還沒穿上/); // the edit for the next check
  }],
  ['wear: 穿上 puts it on; 「原來的造型」 is there and brings her back, 01 with her; the edited one can be put on again', async () => {
    await ed("g('app-wear').click()"); assert.ok(await page("return await until(()=>!document.querySelector('#look-editor'),90000)"), 'still in the editor'); assert.ok(await note('穿上改好的造型了'), 'not on'); await page('await sleep(1500)'); await shot('worn'); assert.equal(await choice('原來的造型', '造型編輯'), true);
    await press('換衣服'); assert.equal(await choice('改好的造型', '原來的造型'), true); await press('原來的造型'); assert.equal(await choice('01 花瓣胸貼', '改好的造型'), true); await page('await sleep(1500)'); await shot('original');
    await press('改好的造型'); assert.equal(await choice('原來的造型'), true); await press('回上一頁'); await press('原來的造型'); assert.equal(await choice('改好的造型', '阿橘'), true); await press('改好的造型'); assert.equal(await choice('原來的造型'), true);
  }],
  ['wear: loaded again, the edited look is still on', async () => {
    await page('await sleep(1500);setTimeout(()=>location.reload(),50)'); await sleep(3000); await load(); assert.equal(await choice('原來的造型'), true);
  }],
  ['full: one whole edit: color, photo, smoothing, a part moved, saved, opened again, edited on, put on, kept, taken off', async () => {
    if (await page("return !document.querySelector('#look-editor')")) { if ((await choices()).includes('原來的造型')) { await press('原來的造型'); assert.equal(await choice('改好的造型'), true); } await openEditor(); } await calm();
    // A place is marked; when it is of another material the editor changes over first and it is marked once more.
    const area = async (...points) => { await ed("if(!g('app-menu').hidden)g('app-more').click();if(!on('region'))g('region').click();g('free').click();g('combine').value='replace';await tick()"); for (let i = 0; i < 3; i++) { await draw(...points, points[0]); if (await ed("return await until(()=>marked()>0,1500)")) return ed('return marked()'); await ed("await until(()=>!g('paintTarget').disabled,20000);await sleep(2500);if(!on('region'))g('region').click();g('free').click()"); } throw new Error(`nothing marked at ${points[0]}: ${await ed('return toast()')}`); };
    const box = (x1, y1, x2, y2) => [[x1, y1], [x2, y1], [x2, y2], [x1, y2]], done = async what => { await ed("g('apply').click()"); assert.ok(await ed("return await until(()=>toast().includes('填好了'))"), what); await ed("g('clearR').click();await tick()"); };
    const clean = () => ed("if(!g('clearR').disabled)g('clearR').click();g('pick').click();g('home').click();await sleep(300)"), first = (await clean(), await look()); await shot('full-1-before');
    await area(...box(0.44, 0.33, 0.56, 0.4)); await ed("g('uniform').click();await until(()=>!g('inspect').hidden);set('anyColor','#d84b6b')"); await done('填顏色'); await clean(); const colored = await look(); changed(first, colored, '填顏色'); await shot('full-2-color');
    // Inside what was filled nothing of the lavender top is left: no thin lines where the pieces of her picture meet.
    const left = await ed("await tick();const v=g('view'),c=document.createElement('canvas');c.width=v.width;c.height=v.height;const x=c.getContext('2d');x.drawImage(v,0,0);const p=x.getImageData(Math.round(v.width*.45),Math.round(v.height*.34),Math.round(v.width*.1),Math.round(v.height*.05)).data;let n=0;for(let i=0;i<p.length;i+=4)if(p[i+2]>p[i]*.75)n++;return n*4/p.length"); console.log(`      old color left in the filled part: ${(left * 100).toFixed(2)} %`); assert.ok(left < 0.01, `old color left in ${(left * 100).toFixed(2)} % of the filled part`);
    await area(...box(0.43, 0.47, 0.57, 0.55)); await give('photoFile', 'photo.png'); await ed("await until(()=>!g('photoBox').hidden);await sleep(300);g('project').click();await until(()=>!g('projectControls').hidden);set('pScale',140);set('pAngle',45)"); await shot('full-3-photo-trial'); await done('貼照片'); await clean(); const pasted = await look(); changed(colored, pasted, '貼照片'); await shot('full-4-photo');
    await area(...box(0.46, 0.31, 0.54, 0.35)); await ed("g('smooth').click();await until(()=>!g('inspect').hidden)"); await done('抹勻顏色'); await clean(); const smooth = await look(); changed(pasted, smooth, '抹勻顏色', 0.0001); await shot('full-5-smooth');
    await tab('parts'); const part = await ed("const rows=[...g('list').children],i=Math.max(1,rows.findIndex(r=>/hair|頭髮/i.test(r.innerText)));rows[i].querySelector('button').click();set('dY','0.05','change');return [i,rows[i].innerText.trim(),g('dY').value]"); await clean(); const moved = await look(); changed(smooth, moved, '移動', 0.0003); await shot('full-6-moved'); console.log(`      moved: ${part[1]}`);
    let undone = 0; while (!await ed("return g('undo').disabled")) { await ed("g('undo').click();await tick()"); undone++; } await clean(); same(await look(), first, `all ${undone} steps undone`); for (let i = 0; i < undone; i++) await ed("g('redo').click();await tick()"); await clean(); same(await look(), moved, 'all done again');
    const data = await savedBy("g('export').click()", '.glb'), made = glbJson(data), original = glbJson(await readFile(resolve('public/models/luna-v2.glb'))); await writeFile(file('edited.glb'), data); for (const k of ['meshes', 'nodes', 'skins', 'materials']) assert.equal(made[k].length, original[k].length, k); console.log(`      undone and done again: ${undone} steps; saved: ${(data.length / 1e6).toFixed(2)} MB`);
    dialogs.length = 0; await ed("g('file').textContent=''"); await give('choose', 'edited.glb'); assert.ok(await ed("return await until(()=>g('file').textContent==='edited.glb',60000)"), `the saved one does not open: ${await ed('return toast()')}`); await ed('await sleep(1500)'); await clean(); const again = await look(); same(again, moved, 'opened again', 0.01); changed(first, again, 'the edit is in the file'); await shot('full-7-opened-again');
    await area(...box(0.47, 0.42, 0.53, 0.45)); await ed("g('uniform').click();await until(()=>!g('inspect').hidden);set('anyColor','#2f6fde')"); await done('edited on'); await clean(); changed(again, await look(), 'edited on', 0.0005); await shot('full-8-edited-on');
    await ed("g('app-wear').click()"); assert.ok(await page("return await until(()=>!document.querySelector('#look-editor'),90000)"), 'not put on'); assert.ok(await note('穿上改好的造型了')); await page('await sleep(2000)'); await shot('full-9-worn');
    await page('setTimeout(()=>location.reload(),50)'); await sleep(3000); await load(); assert.equal(await choice('原來的造型'), true, 'still on after a reload'); await page('await sleep(1500)'); await shot('full-10-after-reload'); await press('原來的造型'); assert.equal(await choice('改好的造型'), true, 'taken off'); await page('await sleep(2500)'); await shot('full-11-original');
  }],
  ['English: every word of the editor is English, and fits', async () => {
    await page("localStorage.setItem('yoga2.language','en');setTimeout(()=>location.reload(),50)"); await sleep(3000); await load(); await openEditor('Edit look'); const bad = [];
    for (const [width, height] of [[844, 390], PORTRAIT]) { await size(width, height); await sleep(400); for (const name of ['look', 'edit', 'parts', 'files']) { await tab(name); for (const b of await ed(LAYOUT)) bad.push(`${width}×${height} ${name}: ${b}`); } await shot(`english-${width}x${height}`); }
    bad.push(...await ed("const o=new Set,walk=d.createTreeWalker(d.body,4);while(walk.nextNode()){const n=walk.currentNode,p=n.parentElement;if(/[\\u3400-\\u9fff]/.test(n.data)&&!p.closest('script,style,#start,#tabs,#panel,#file,footer,#drop,#toast'))o.add(n.data.trim())}return [...o]")); assert.deepEqual(bad, []);
  }],
];

const results = []; let inEditor = false;
try {
  await send('Page.enable'); await send('Runtime.enable'); await send('Page.addScriptToEvaluateOnNewDocument', { source: SILENT_PAGE + (app ? `;if(window===top)window.__yoga2App=${JSON.stringify(app)};` : '') }); await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: saved });
  await size(...PORTRAIT); await send('Page.navigate', { url: site }); await sleep(1500); await load(); await openEditor(); inEditor = true; await shot('opened');
  for (const [name, check] of CHECKS) {
    if (only && !name.includes(only)) continue; const begin = Date.now(), before = thrown.length; let error = null;
    try { if (!/^(wear|leave|full|English)/.test(name)) { await size(...PORTRAIT); await calm(); } await check(); assert.deepEqual(thrown.slice(before), [], 'the page threw'); } catch (e) { error = e.message; }
    results.push({ name, passed: !error, error, seconds: (Date.now() - begin) / 1000 }); await shot(`${String(results.length).padStart(2, '0')}-${name.split(':')[0]}`).catch(() => {}); console.log(`${error ? 'FAIL' : 'pass'}  ${name}${error ? `\n      ${error.split('\n').slice(0, 12).join('\n      ')}` : ''}`);
  }
} catch (error) { results.push({ name: inEditor ? 'the run' : 'the app, the Cosplay hall and the editor open', passed: false, error: error.message }); console.log(`FAIL  ${error.message}`); await shot('stopped').catch(() => {}); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {}); }
const failed = results.filter(r => !r.passed); await writeFile(join(out, 'result.json'), JSON.stringify({ passed: !failed.length, results }, null, 2));
console.log(`look editor: ${results.length - failed.length} of ${results.length} passed (pictures in test-results/look-editor/)`); process.exit(failed.length || !results.length ? 1 : 0);
