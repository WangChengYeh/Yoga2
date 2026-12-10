// Coach render check: the built site (dist/) in a fresh headless Chrome, as a first
// visit. Passes when the 3D scene becomes ready, the coach is drawn (enough coach
// pixels in the upper part of the stage, where only the coach can be), and no
// removed asset such as the old student model is requested.
// A fresh profile each run: a coach GLB saved by an earlier visit would replace Luna.
//   npm run build && node scripts/check-coach-render.mjs   (CHROMIUM_BIN to pick Chrome)
// Writes test-results/coach-render/coach.png and result.json.
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { spawn, execFileSync } from 'node:child_process';
import { extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { inflateSync } from 'node:zlib';
import assert from 'node:assert/strict';

const root = resolve('dist'), out = resolve('test-results/coach-render'), port = 47990 + Math.floor(Math.random() * 8), debugPort = 9460 + Math.floor(Math.random() * 30);
let chrome = process.env.CHROMIUM_BIN;
if (!chrome) for (const c of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) try { chrome = execFileSync('which', [c], { encoding: 'utf8' }).trim(); break; } catch { /* next */ }
if (!chrome && process.platform === 'darwin') chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
assert.ok(chrome, 'Set CHROMIUM_BIN to an installed Chromium/Chrome executable.');

const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.css': 'text/css', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.png': 'image/png' };
const requested = [];
const server = createServer(async (q, r) => {
  let path = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (path.endsWith('/')) path += 'index.html'; requested.push(path);
  try { const data = await readFile(join(root, path)); r.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }); r.end(data); }
  catch { r.writeHead(404); r.end(); }
}).listen(port, '127.0.0.1');

const profile = await mkdtemp(join(tmpdir(), 'yoga2-coach-render-'));
const browser = spawn(chrome, ['--headless=new', `--user-data-dir=${profile}`, `--remote-debugging-port=${debugPort}`, '--no-first-run', '--no-sandbox', '--disable-dev-shm-usage',
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=900,1400', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let result;
try {
  let target; for (let i = 0; i < 60 && !target; i++) { await sleep(500); try { target = (await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json()).find(t => t.type === 'page'); } catch { /* starting */ } }
  assert.ok(target, 'Chrome did not start');
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((ok, fail) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', fail, { once: true }); });
  let id = 0; const waiting = new Map(), errors = [];
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id) waiting.get(m.id)?.(m); if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text); });
  const send = (method, params = {}) => new Promise(ok => { const n = ++id; waiting.set(n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
  const evaluate = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.result?.value;
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/` });
  let ready = false; for (let i = 0; i < 90 && !ready; i++) { await sleep(1000); ready = await evaluate("document.getElementById('loading')?.hidden===true"); }
  await sleep(2500);
  const page = await evaluate("({error:document.getElementById('loading-error')?.textContent||null,cue:document.getElementById('phase-cue')?.textContent||'',version:document.getElementById('app-version')?.textContent||''})");
  const shot = Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64');
  await mkdir(out, { recursive: true }); await writeFile(join(out, 'coach.png'), shot);
  const coverage = coachCoverage(decodePNG(shot));
  result = { ready, coverage: Math.round(coverage * 1000) / 1000, page, errors, requested: [...new Set(requested)].filter(p => /\.(glb|task|tflite|litertlm)$/.test(p)) };
  ws.close();
} finally { browser.kill(); server.close(); await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }).catch(() => {}); }
await writeFile(join(out, 'result.json'), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result));
assert.equal(result.ready, true, 'the 3D scene never became ready');
assert.deepEqual(result.errors, [], 'the page threw');
assert.ok(result.requested.includes('/models/luna-v1.glb'), 'Luna was not loaded');
assert.ok(!result.requested.some(p => /student/.test(p)), 'a student model was requested');
assert.ok(result.coverage > 0.06, `too few coach pixels (${result.coverage}): the coach is not drawn`);
console.log('coach render — passed');

// Share of pixels in the upper 60 % of the middle half of the screen that are clearly
// not the pale stage background or the white arch: there, only the coach can be.
function coachCoverage({ width, height, rgba }) {
  let hit = 0, all = 0;
  for (let y = Math.floor(height * .05); y < height * .6; y += 2) for (let x = Math.floor(width * .25); x < width * .75; x += 2) {
    const i = (y * width + x) * 4, r = rgba[i], g = rgba[i + 1], b = rgba[i + 2]; all++;
    if (Math.max(Math.abs(r - 230), Math.abs(g - 238), Math.abs(b - 229)) > 45) hit++;
  }
  return hit / all;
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
  const raw = inflateSync(Buffer.concat(idat)), stride = width * channels, px = Buffer.alloc(height * stride), rgba = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), row = px.subarray(y * stride, (y + 1) * stride), up = y ? px.subarray((y - 1) * stride, y * stride) : null;
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? row[x - channels] : 0, b = up ? up[x] : 0, c = up && x >= channels ? up[x - channels] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      row[x] = (line[x] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter]) & 255;
    }
  }
  for (let i = 0, j = 0; i < width * height; i++, j += channels) { rgba[i * 4] = px[j]; rgba[i * 4 + 1] = px[j + 1]; rgba[i * 4 + 2] = px[j + 2]; rgba[i * 4 + 3] = channels === 4 ? px[j + 3] : 255; }
  return { width, height, rgba };
}
