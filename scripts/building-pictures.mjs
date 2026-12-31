// Pictures of one building as the app draws it, for whoever made it to look at (npm run building -- <id> runs this):
//   building.jpg   its outside: from in front, from the side, and from high up as the town map shows it
//   town.jpg       the town map with it
//   ask-N.jpg      a show that asks (show-kit/play.js): its questions and an ending, by its first choices; act-NAME.jpg: each act
//   show-SS.jpg    the show on an upright phone at those seconds (a picture in every part, and each jump)
//   lesson.jpg     the place in the yoga lesson after the show
//   sheet.jpg      all of them together: look at this one first
// PICTURE_SCALE=2 draws the phone's pictures twice as sharp.
// Exits 1 when the page throws or a picture cannot be taken. Needs Chrome (CHROMIUM_BIN to pick one).
import { closeWithTool } from './close-with-tool.mjs';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { findChrome, freePort } from './chrome.mjs';
import { SILENT_PAGE } from './silent-page.mjs';
import { extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { LEVELS, SHOWS } from '../src/levels/index.js';
import { CHAPTERS } from '../src/levels/chapters.js';
import { levelOrder } from '../src/coach/roam/level-layout.js';

const id = process.argv[2], asked = (process.argv[3] || '').split(',').filter(Boolean).map(Number), level = levelOrder(LEVELS, CHAPTERS).find(l => l.show === id || l.venue === id || l.id === id);
if (!level) { console.error(`No level shows ${id}`); process.exit(1); }
const show = level.show ? (await SHOWS[level.show]()).default : {}, // show: null: straight to the lesson
   out = resolve('test-results/building', id); await rm(out, { recursive: true, force: true }); await mkdir(out, { recursive: true });
const parts = show.story?.parts || [], keys = show.story?.keys || [];
const times = !level.show || show.play ? [] : asked.length ? asked : show.previewTimes?.length ? [...show.previewTimes] : show.interactive ? [] : [...new Set([...(parts.length ? parts.map((p, i) => +(((parts[i + 1]?.from ?? 30) - p.from) * .45 + p.from).toFixed(1)) : [2, 7, 12, 17, 22, 27]), ...keys.flatMap((k, i) => k.jump ? [+((keys[i - 1].t + k.t) / 2).toFixed(2)] : []).slice(0, 2)])].sort((a, b) => a - b);
let sheet = '';
const BUILDING = `<!doctype html><meta charset="utf-8"><body style="margin:0"><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">
import * as THREE from 'three'; import { buildingFor } from '/src/flow/level-buildings.js';
const W = 420, H = 420, r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(W * 3, H); r.shadowMap.enabled = true; document.body.append(r.domElement);
const s = new THREE.Scene(); s.background = new THREE.Color(0xcfe6ee); s.add(new THREE.HemisphereLight(0xffffff, 0x9aa58a, 1.6)); const sun = new THREE.DirectionalLight(0xfff3df, 2.2); sun.position.set(5, 9, 7); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 }); sun.shadow.mapSize.set(2048, 2048); s.add(sun);
const g = new THREE.Mesh(new THREE.PlaneGeometry(30, 30).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xb9dd96 })); g.receiveShadow = true; s.add(g); const path = new THREE.Mesh(new THREE.PlaneGeometry(30, 3.6).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe8b48a })); path.position.set(0, .01, 4.6); path.receiveShadow = true; s.add(path);
const look = buildingFor('${level.venue}', (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .85, ...o })); s.add(look.group); const c = new THREE.PerspectiveCamera(35, 1, .1, 100); r.setScissorTest(true);
[[0, 2.6, 10.5], [7.2, 4.2, 8], [0, 12, 8.5]].forEach((p, i) => { c.position.set(...p); c.lookAt(0, 1.7, 0); r.setViewport(i * W, 0, W, H); r.setScissor(i * W, 0, W, H); r.render(s, c); }); window.done = true;
</script>`;
// The page's port is the system's pick (listen 0): a random one in 48200–48299 lies in Linux's range for outgoing
// connections, and on GitHub one was already in use (EADDRINUSE, interface 1.6 of test:building-api, b9fff9158).
const root = resolve('.'), debugPort = await freePort();
let port = 0, origin = '';
const chrome = findChrome();
if (!chrome) { console.error('Set CHROMIUM_BIN to an installed Chromium/Chrome executable.'); process.exit(2); }
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.png': 'image/png', '.mp3': 'audio/mpeg' };
const server = createServer(async (q, r) => {
  let path = decodeURIComponent(new URL(q.url, origin).pathname); if (path.endsWith('/')) path += 'index.html';
  if (path === '/__building.html') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(BUILDING); }
  if (path === '/__sheet.html') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(sheet); }
  if (path.startsWith('/__shot/')) { try { const d = await readFile(join(out, path.slice(8))); r.writeHead(200, { 'content-type': 'image/jpeg' }); return r.end(d); } catch { r.writeHead(404); return r.end(); } }
  if (path.includes('..')) { r.writeHead(400); return r.end(); }
  try { const data = await readFile(join(root, path)); r.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }); r.end(data); } catch { r.writeHead(404); r.end(); }
}).listen(0, '127.0.0.1');
await new Promise((ok, no) => { server.once('listening', ok); server.once('error', no); });
port = server.address().port; origin = `http://127.0.0.1:${port}`;
const profile = await mkdtemp(join(tmpdir(), 'yoga2-building-'));
const drawing = process.platform === 'darwin' ? ['--use-angle=metal'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = spawn(chrome, ['--headless=new', `--user-data-dir=${profile}`, `--remote-debugging-port=${debugPort}`, '--no-first-run', '--no-sandbox', '--disable-dev-shm-usage', ...drawing,
  '--mute-audio', '--js-flags=--stack-size=500', '--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--window-size=500,900', 'about:blank'], { stdio: 'ignore' });
closeWithTool(browser);
const sleep = ms => new Promise(ok => setTimeout(ok, ms)), errors = []; let code = 1;
try {
  let target; for (let i = 0; i < 60 && !target; i++) { await sleep(500); try { target = (await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json()).find(t => t.type === 'page'); } catch { /* starting */ } }
  if (!target) throw new Error('Chrome did not start');
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', no, { once: true }); });
  let n = 0; const waiting = new Map();
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id) waiting.get(m.id)?.(m); else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.exception?.description?.split('\n').slice(0, 2).join(' ') || m.params.exceptionDetails?.text); });
  const send = (method, params = {}) => new Promise(ok => { const k = ++n; waiting.set(k, ok); ws.send(JSON.stringify({ id: k, method, params })); });
  const run = async (body, timeout = 180000) => { const r = await send('Runtime.evaluate', { expression: `(async () => { const until = async (f, ms) => { const t = performance.now(); while (!f() && performance.now() - t < ms) await new Promise(ok => setTimeout(ok, 100)); return Boolean(f()); }, wait = ms => new Promise(ok => setTimeout(ok, ms)), L = window.__yoga2Levels, T = window.__yoga2Tools; ${body} })()`, awaitPromise: true, returnByValue: true, timeout }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'the page threw'); return r.result?.result?.value; };
  const size = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: width < 600 ? Number(process.env.PICTURE_SCALE) || 1 : 1, mobile: width < 600 });
  // A busy machine's Chrome may refuse a picture while it still lays the page out, and give it a moment later.
  const snap = async name => { let r; for (let i = 0; i < 5 && !r?.result?.data; i++) { if (i) await sleep(1000 * i); r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 }); } if (!r.result?.data) throw new Error(`no picture: ${name}: ${r.error?.message || 'Chrome gave an empty one'}`); await writeFile(join(out, `${name}.jpg`), Buffer.from(r.result.data, 'base64')); };
  await send('Page.enable'); await send('Runtime.enable');
  await size(1260, 420); await send('Page.addScriptToEvaluateOnNewDocument', { source: SILENT_PAGE }); await send('Page.navigate', { url: `${origin}/__building.html` }); if (!await run('return until(() => window.done, 20000)')) throw new Error(`the building is not drawn: ${errors[0] || 'no error told'}`); await snap('building');
  await size(428, 800); await send('Page.navigate', { url: `${origin}/` }); await sleep(1500);
  if (!await run("return until(() => window.__yoga2Tools && window.__yoga2Levels && document.getElementById('loading')?.hidden, 90000)")) throw new Error('the app did not start');
  await run("T.call('set_play_mode', { on: true }); await until(() => L.state.phase === 'map', 30000); T.call('camera', { action: 'overview' }); await wait(2500);"); await snap('town');
  if (!await run(`T.call('go_level', { number: ${level.number} }); return until(() => ${level.show ? 'L.drivesCoach()' : "L.state.phase === 'lesson'"}, 150000);`, 200000)) throw new Error(`the ${level.show ? 'show' : 'lesson'} does not begin: ${errors[0] || 'no error told'}`);
  // A show that asks: its questions on the way of the first choice each time, to an ending; then every act.
  const asks = [], acts = show.play ? Object.entries(show.play.acts).filter(([a]) => a !== 'rest') : [];
  if (show.play) {
    for (let i = 1; i <= show.play.rounds.length + 1; i++) {
      const v = await run("await until(() => L.game?.view && !L.game.view.acting, 20000); await wait(800); return L.game.view;"); if (!v) throw new Error('it does not ask'); const name = `ask-${String(i).padStart(2, '0')}`; await snap(name); asks.push([name, v.ended ? `結局：${v.title}` : v.ask]); if (v.ended) break;
      await run("const o = L.game.view.options.filter(o => !o.lacks), c = o.find(o => !o.lesson); if (c) { L.game.choose(c.index); for (let i = 0; i < 4 && L.game.view.acting; i++) { await wait(250); L.game.hurry(); } }"); if (!v.options.some(o => !o.lacks && !o.lesson)) break;
    }
    await run("document.getElementById('show-choices').style.visibility = 'hidden'"); // the acts without the question over them
    let k = 1; for (const [a, { seconds }] of acts) { const t = 100 * k++; await run(`L.holdShow(${t}); await wait(150); L.stage.act('${a}'); await wait(250); L.holdShow(${t + seconds * .45}); await wait(600);`); await snap(`act-${a}`); }
    await run("document.getElementById('show-choices').style.visibility = ''");
  }
  for (const t of times) { await run(`L.holdShow(${t}); await wait(700);`); await snap(`show-${String(t).padStart(4, '0')}`); }
  await run((level.show ? "L.holdShow(null); L.dispatch({ type: 'skip' });" : '') + " await until(() => L.state.phase === 'lesson', 20000); await wait(3500);"); await snap('lesson');
  // The sheet: the outside on top, then the town, the show in order, the lesson.
  const tiles = [['town', '小鎮地圖'], ...asks, ...acts.map(([a, { caption }]) => [`act-${a}`, caption || a]), ...times.map(t => [`show-${String(t).padStart(4, '0')}`, `${t} 秒　${parts.reduce((p, q) => (t >= q.from ? q : p), parts[0])?.caption || ''}`]), ['lesson', level.show ? '表演後的瑜伽課' : '瑜伽課']], cols = 4, rows = Math.ceil(tiles.length / cols);
  sheet = `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#fff;font:600 15px sans-serif}img{display:block}div{display:grid;grid-template-columns:repeat(${cols},315px);gap:0}figure{margin:0;padding:6px}figcaption{padding:4px 2px;height:20px;overflow:hidden}figure img{width:303px;height:566px;object-fit:cover;object-position:top}</style><img src="/__shot/building.jpg" width=1260><div>${tiles.map(([f, w]) => `<figure><figcaption>${w}</figcaption><img src="/__shot/${f}.jpg"></figure>`).join('')}</div>`;
  await size(1260, 420 + rows * 606); await send('Page.navigate', { url: `${origin}/__sheet.html` });
  if (!await run("return until(() => location.pathname === '/__sheet.html' && document.readyState === 'complete' && [...document.images].every(i => i.naturalWidth), 60000)")) throw new Error('the sheet did not load its pictures'); await snap('sheet'); ws.close();
  for (const e of [...new Set(errors)].slice(0, 5)) console.log(`  FAIL the page: ${e}`);
  code = errors.length ? 1 : 0; console.log(`${code ? '  FAIL ' : '  ok   '}${times.length + asks.length + acts.length + 3} pictures in test-results/building/${id}/ : look at sheet.jpg first`);
} catch (error) { console.log(`  FAIL pictures: ${error.message}`); }
finally { browser.kill(); server.close(); await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 300 }).catch(() => {}); }
process.exit(code);
