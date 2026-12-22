// 情境測試 (the person, 2026-12-20: 「我們沒有scenario test, 這個塔的目的就是要可以鳥看整個城市」): what a place is for, played as a
// person plays it in a phone-sized Chrome, and measured: not a line of the source, but what is on the screen. Each scenario goes
// step by step; at each step it takes a photo and counts what must be seen; a step passes when the count reaches what it needs.
//
//   node scripts/scenario.mjs [tower] [--url https://…] [--size 428x926]      one scenario, or all; local files unless --url
// Writes test-results/scenario/<name>/: result.json (every step, its numbers) and <step>.jpg. Exit code 1 when a step fails.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { findChrome } from './chrome.mjs';

const arg = (name, or = null) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? or : process.argv[i + 1]; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const [W, H] = arg('size', '428x926').split('x').map(Number);

// What the town's houses look like from where the camera is now: each house (a level's building, Yoga2Gate-*) that is shown,
// its roof's middle on the screen, not under a bar or panel of the page, and nothing solid (glass is not) between it and the lens.
const SEE_TOWN = `
  const v = new URL(document.querySelector('script[src*="app.js?v="]').src), THREE = await import('three'), sight = await import(new URL('./show-kit/sight.js' + v.search, v).href);
  let root = window.__yoga2Coach(); while (root.parent) root = root.parent; root.updateMatrixWorld(true);
  const s = window.__yoga2CameraSource(), cam = new THREE.PerspectiveCamera(); // the camera as it drew the last frame: its own matrices
  cam.matrixWorld.fromArray(s.lens.world); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); cam.projectionMatrix.fromArray(s.lens.projection); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.position.setFromMatrixPosition(cam.matrixWorld);
  const shown = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  const houses = []; root.traverse(o => { if (/^Yoga2Gate-/.test(o.name) && shown(o)) houses.push(o); });
  const solid = sight.solids(root).filter(m => { const t = [m.material].flat()[0]; return !(t?.transparent && t.opacity < .5); });
  const canvas = document.querySelector('canvas'), box = new THREE.Box3();
  const each = houses.map(h => {
    box.setFromObject(h); const top = box.getCenter(new THREE.Vector3()); top.y = box.max.y - .4; const q = top.clone().applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix);
    const on = Math.abs(q.x) <= 1 && Math.abs(q.y) <= 1 && q.z < 1, px = (q.x + 1) / 2 * innerWidth, py = (1 - q.y) / 2 * innerHeight;
    const over = on ? document.elementFromPoint(px, py) : null, free = over?.tagName === "CANVAS", clear = on && sight.lineIsClear(cam.position, top, solid, { short: .8, skip: h });
    return { name: h.name.replace('Yoga2Gate-', ''), on, free, clear, over: over && over.tagName !== "CANVAS" ? (over.id || over.className || over.tagName) : null, at: [Math.round(px), Math.round(py)] };
  });
  return { houses: each.length, seen: each.filter(e => e.on && e.free && e.clear).length, off: each.filter(e => !e.on).map(e => e.name), covered: each.filter(e => e.on && !e.free).map(e => e.name + ':' + e.over), hidden: each.filter(e => e.on && e.free && !e.clear).map(e => e.name), camera: s.camera.map(n => +n.toFixed(1)), eyes: s.eyes };
`;

// Which way the camera looks now, in degrees (az round the up axis, el up), and how far that is from the last time this was asked.
const LOOK = `
  const s = window.__yoga2CameraSource(), m = s.lens.world, f = [-m[8], -m[9], -m[10]], az = Math.atan2(f[0], f[2]) * 180 / Math.PI, el = Math.asin(f[1]) * 180 / Math.PI;
  const was = window.__scenarioLook; window.__scenarioLook = { az, el };
  return { az: +az.toFixed(1), el: +el.toFixed(1), turned: was ? +Math.abs(((az - was.az + 540) % 360) - 180).toFixed(1) : 0, tilted: was ? +Math.abs(el - was.el).toFixed(1) : 0 };
`;

// The scenarios: steps of what a person does, and at some of them what must be seen. need(r): the step passes.
const SCENARIOS = {
  // 瞭望鐵塔 (level 10): up the tower, the whole town under her (issues 918, 1232, 1299).
  tower: [
    { do: 'go_level', number: 10 },
    { wait: 'show' },
    // Asked of the person (2026-12-20): from 26 m up, a phone held upright is too narrow for the whole town; a taller tower, or a look
    // from behind her. Until then the count is written down, not passed or failed (waits: what it waits on).
    { then: 18000, look: 'deck', see: SEE_TOWN, need: r => r.houses > 10 && r.seen >= r.houses * .9, waits: '塔的高度／這一拍的視角，等人決定', say: '塔頂「整個城市都在眼底」：九成以上的房子看得到' },
    { look: 'deck-before', see: LOOK, say: '塔頂第一人稱：記下看的方向' },
    { swipe: [-160, 0], look: 'deck-turned', see: LOOK, need: r => r.turned > 15, say: '塔頂第一人稱：左右滑就轉身（#1298）' },
    { swipe: [0, -160], look: 'deck-tilted', see: LOOK, need: r => r.tilted > 8, say: '塔頂第一人稱：上下滑就抬頭低頭（#1298）' },
    { do: 'show_pause', then: 800, look: 'deck-paused', see: LOOK, say: '塔頂第一人稱：暫停' },
    { swipe: [160, 0], look: 'deck-paused-turned', see: LOOK, need: r => r.turned > 15, say: '塔頂第一人稱：暫停時也能轉身（#1298）' },
    { do: 'show_resume', then: 300 },
    { do: 'show_skip' },
    { wait: 'lesson', then: 5000, look: 'lesson', see: SEE_TOWN, say: '塔頂練習（預設是看清她的動作，只記下來）' }, // the lesson's own view is for her moves
    { zoom: 'out', look: 'lesson-far', see: SEE_TOWN, need: r => r.houses > 10 && r.seen === r.houses, say: '塔頂練習拉到最遠：每一棟房子都看得到' },
  ],
};

const names = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && !(all[i - 1] || '').startsWith('--'));
const run = names.length ? names : Object.keys(SCENARIOS);
for (const n of run) if (!SCENARIOS[n]) { console.error(`no scenario ${n}: ${Object.keys(SCENARIOS).join(', ')}`); process.exit(2); }

const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.webp': 'image/webp', '.task': 'application/octet-stream' };
const server = arg('url') ? null : createServer(async (q, r) => {
  let path = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (path.endsWith('/')) path += 'index.html';
  if (path.includes('..')) { r.writeHead(403); r.end(); return; }
  try { const body = await readFile(join(resolve('.'), path)); r.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }); r.end(body); } catch { r.writeHead(404); r.end(); }
});
if (server) await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const url = arg('url') || `http://127.0.0.1:${server.address().port}/`, chrome = findChrome(); if (!chrome) { console.error('Set CHROMIUM_BIN to an installed Chrome/Chromium.'); process.exit(2); }
let failed = false;
for (const name of run) {
  const out = resolve('test-results/scenario', name); await rm(out, { recursive: true, force: true }); await mkdir(out, { recursive: true });
  const profile = await mkdtemp(join(tmpdir(), 'yoga2-scenario-')), debug = 9500 + Math.floor(Math.random() * 200);
  const browser = spawn(chrome, ['--headless=new', `--user-data-dir=${profile}`, `--remote-debugging-port=${debug}`, `--window-size=${W},${H}`, '--no-first-run', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-angle=metal'], { stdio: 'ignore' });
  const result = { scenario: name, url, size: `${W}x${H}`, startedAt: new Date().toISOString(), steps: [] };
  try {
    let target; for (let i = 0; i < 60 && !target; i++) { await sleep(300); try { target = (await (await fetch(`http://127.0.0.1:${debug}/json`)).json()).find(t => t.type === 'page'); } catch { /* not up yet */ } }
    const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
    let id = 0; const waiting = new Map(); ws.onmessage = e => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m); waiting.delete(m.id); };
    const send = (method, params = {}) => new Promise(ok => { const n = ++id; waiting.set(n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
    const page = async code => { const r = await send('Runtime.evaluate', { expression: `(async () => { ${code} })()`, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'page error'); return r.result?.result?.value; };
    const photo = async file => { const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 75 }); await writeFile(join(out, `${file}.jpg`), Buffer.from(r.result.data, 'base64')); };
    const phase = () => page('return window.__yoga2Levels?.state?.phase');
    await send('Page.enable'); await send('Runtime.enable'); await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 2, mobile: true });
    await send('Page.navigate', { url });
    for (let i = 0; i < 240 && !(await page(`return Boolean(window.__yoga2Levels && document.getElementById('loading')?.hidden)`)); i++) await sleep(500);
    await sleep(1500); await page(`document.getElementById('play-mode')?.click()`); await sleep(3000);
    result.version = await page(`return document.querySelector('script[src*="app.js?v="]').src.split('v=')[1]`);
    for (const step of SCENARIOS[name]) {
      if (step.do) await page(`return window.__yoga2Levels.command({ name: ${JSON.stringify(step.do)}, arguments: ${JSON.stringify(step.number ? { number: step.number } : {})} })`);
      if (step.wait) { for (let i = 0; i < 600 && (await phase()) !== step.wait; i++) await sleep(300); if ((await phase()) !== step.wait) throw new Error(`never ${step.wait}`); }
      if (step.swipe) { const [dx, dy] = step.swipe, x = W / 2, y = H / 2; await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 }); for (let i = 1; i <= 10; i++) { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x + dx * i / 10, y: y + dy * i / 10, button: 'left', buttons: 1 }); await sleep(30); } await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x + dx, y: y + dy, button: 'left', buttons: 1, clickCount: 1 }); await sleep(600); }
      if (step.zoom) { for (let i = 0; i < 40; i++) { await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: W / 2, y: H / 2, deltaX: 0, deltaY: step.zoom === 'out' ? 400 : -400 }); await sleep(50); } await sleep(2500); }
      if (step.then) await sleep(step.then);
      if (!step.look) continue;
      await photo(step.look); const r = await page(step.see), passed = step.need ? step.need(r) : null, ok = step.waits && !passed ? null : passed;
      result.steps.push({ look: step.look, say: step.say, ok, ...(step.waits && !passed ? { waits: step.waits } : {}), ...r }); if (ok === false) failed = true;
      console.log(`${ok ? 'ok  ' : step.waits && !passed ? 'wait' : ok === null ? 'note' : 'FAIL'} ${name}/${step.look}: ${r.houses != null ? `${r.seen}/${r.houses} 看得到` : `轉 ${r.turned}° 仰 ${r.tilted}°`} — ${step.say}${step.waits && !passed ? `（${step.waits}）` : ''}${ok !== false || r.houses == null ? '' : `  (畫面外 ${r.off.length}, 被蓋住 ${r.covered.length}, 被擋住 ${r.hidden.length})`}`);
    }
  } catch (error) { failed = true; result.error = String(error?.message || error); console.log(`FAIL ${name}: ${result.error}`); }
  finally { browser.kill(); await rm(profile, { recursive: true, force: true }).catch(() => {}); }
  await writeFile(join(out, 'result.json'), JSON.stringify(result, null, 1)); console.log(out);
}
server?.close(); process.exit(failed ? 1 : 0);
