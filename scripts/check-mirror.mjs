// Issue 1603: the camera picture is a mirror, checked in a real browser with the app's own style.css (the unit test only read
// the CSS's text: the mirror changed three times, in 0.19.90, 0.19.108 and 0.19.111, and one of them a rule elsewhere undid).
// A video fed with a red dot on the camera's left, and the skeleton canvas with a blue dot at the same point, in the camera
// box as the app shows it (.camera-source.camera-debug-visible). Turned round once, by CSS, both must appear on the right
// of the box, on the same side: what the person does to their right shows on the right of the screen, the skeleton with it.
//   npm run build && node scripts/check-mirror.mjs   (CHROMIUM_BIN to pick Chrome)
// Writes test-results/mirror/box.png and result.json.
import { closeWithTool } from './close-with-tool.mjs';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { inflateSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { findChrome, freePort } from './chrome.mjs';

const css = resolve('dist/style.css'), out = resolve('test-results/mirror');
const port = await freePort(), debugPort = await freePort();
const chrome = findChrome(); assert.ok(chrome, 'Set CHROMIUM_BIN to an installed Chromium/Chrome executable.');
const page = `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/style.css"></head>
<body style="margin:0"><main class="studio" style="position:relative;width:900px;height:1000px">
<div class="camera-source camera-debug-visible" id="box"><video id="video" muted playsinline autoplay></video><canvas id="skeleton" width="240" height="320"></canvas></div></main>
<script>
  // What the camera sees: a red dot on its left (x = 20 % of the picture), as a live stream into the video.
  const seen = document.createElement('canvas'); seen.width = 240; seen.height = 320; const s = seen.getContext('2d');
  const paint = () => { s.fillStyle = '#fff'; s.fillRect(0, 0, 240, 320); s.fillStyle = '#f00'; s.beginPath(); s.arc(48, 120, 22, 0, 7); s.fill(); requestAnimationFrame(paint); }; paint();
  const video = document.getElementById('video'); video.srcObject = seen.captureStream(30); video.play();
  // The skeleton at the same point of the picture: a blue dot, lower down so they do not cover each other.
  const k = document.getElementById('skeleton').getContext('2d'); k.fillStyle = '#00f'; k.beginPath(); k.arc(48, 220, 22, 0, 7); k.fill();
</script></body></html>`;
const server = createServer(async (q, r) => {
  if (q.url.startsWith('/style.css')) { r.writeHead(200, { 'content-type': 'text/css' }); r.end(await readFile(css)); return; }
  r.writeHead(200, { 'content-type': 'text/html' }); r.end(page);
}).listen(port, '127.0.0.1');

const profile = await mkdtemp(join(tmpdir(), 'yoga2-mirror-'));
const browser = spawn(chrome, ['--headless=new', '--mute-audio', `--user-data-dir=${profile}`, `--remote-debugging-port=${debugPort}`, '--no-first-run', '--no-sandbox', '--disable-dev-shm-usage',
  '--autoplay-policy=no-user-gesture-required', '--window-size=900,1000', 'about:blank'], { stdio: 'ignore' });
closeWithTool(browser);
const sleep = ms => new Promise(r => setTimeout(r, ms));
let result;
try {
  let target; for (let i = 0; i < 60 && !target; i++) { await sleep(500); try { target = (await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json()).find(t => t.type === 'page'); } catch { /* starting */ } }
  assert.ok(target, 'Chrome did not start');
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((ok, fail) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', fail, { once: true }); });
  let id = 0; const waiting = new Map();
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id) waiting.get(m.id)?.(m); });
  const send = (method, params = {}) => new Promise(ok => { const n = ++id; waiting.set(n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
  const evaluate = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
  await send('Page.enable'); await send('Page.navigate', { url: `http://127.0.0.1:${port}/` });
  let playing = false; for (let i = 0; i < 40 && !playing; i++) { await sleep(250); playing = await evaluate("document.getElementById('video')?.readyState >= 2"); }
  await sleep(600);
  const box = await evaluate("(()=>{const r=document.getElementById('box').getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,video:getComputedStyle(document.getElementById('video')).transform,canvas:getComputedStyle(document.getElementById('skeleton')).transform};})()");
  assert.ok(box?.width > 20 && box.height > 20, `the camera box is not shown (${JSON.stringify(box)})`);
  const shot = Buffer.from((await send('Page.captureScreenshot', { format: 'png', clip: { x: box.x, y: box.y, width: box.width, height: box.height, scale: 1 } })).result.data, 'base64');
  await mkdir(out, { recursive: true }); await writeFile(join(out, 'box.png'), shot);
  const img = decodePNG(shot), red = centre(img, (r, g, b) => r > 180 && g < 90 && b < 90), blue = centre(img, (r, g, b) => b > 180 && r < 90 && g < 90);
  result = { playing, box, red, blue };
  ws.close();
} finally { browser.kill(); server.close(); await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }).catch(() => {}); }
await writeFile(join(out, 'result.json'), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result));
assert.equal(result.playing, true, 'the video never played');
assert.ok(result.red, 'the video\'s red dot is not on the screen');
assert.ok(result.blue, 'the skeleton\'s blue dot is not on the screen');
assert.ok(result.red.x > .5, `the camera's left must show on the right of the box (a mirror): red at ${result.red.x}`);
assert.ok(result.blue.x > .5, `the skeleton is turned with it: blue at ${result.blue.x}`);
assert.ok(Math.abs(result.red.x - result.blue.x) < .08, 'the picture and its skeleton at the same place across');
console.log('mirror — passed');

// Where the pixels that match are, across and down, as a share of the picture (null if none).
function centre({ width, height, rgba }, match) {
  let n = 0, sx = 0, sy = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const i = (y * width + x) * 4; if (match(rgba[i], rgba[i + 1], rgba[i + 2])) { n++; sx += x; sy += y; } }
  return n > 20 ? { x: Math.round(sx / n / width * 1000) / 1000, y: Math.round(sy / n / height * 1000) / 1000, pixels: n } : null;
}
// 8-bit RGB/RGBA PNG (what Chrome writes) to RGBA pixels.
function decodePNG(buf) {
  let pos = 8, width, height, type; const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos), kind = buf.toString('ascii', pos + 4, pos + 8), data = buf.subarray(pos + 8, pos + 8 + len); pos += 12 + len;
    if (kind === 'IHDR') { width = data.readUInt32BE(0); height = data.readUInt32BE(4); type = data[9]; assert.equal(data[8], 8, 'PNG bit depth'); }
    else if (kind === 'IDAT') idat.push(data); else if (kind === 'IEND') break;
  }
  const channels = type === 6 ? 4 : type === 2 ? 3 : 0; assert.ok(channels, `PNG color type ${type}`);
  const raw = inflateSync(Buffer.concat(idat)), stride = width * channels, rgba = new Uint8Array(width * height * 4); let prev = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), cur = new Uint8Array(stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? cur[x - channels] : 0, b = prev[x], c = x >= channels ? prev[x - channels] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      cur[x] = (line[x] + (f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : f === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? b : c) : 0)) & 255;
    }
    for (let x = 0; x < width; x++) { rgba.set(cur.subarray(x * channels, x * channels + 3), (y * width + x) * 4); rgba[(y * width + x) * 4 + 3] = 255; }
    prev = cur;
  }
  return { width, height, rgba };
}
