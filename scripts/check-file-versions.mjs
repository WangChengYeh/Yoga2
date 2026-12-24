// Release check: every file the page fetches from its own site carries this release's version. Opens the site as it is on
// GitHub Pages (the repository's root) in a fresh headless Chrome, goes through the yoga hall, the town and one level's
// show, and fails with the list of files that have no version or another one, each with the code that asked for it.
//   node scripts/check-file-versions.mjs      (CHROMIUM_BIN to pick Chrome; about a minute)
// scripts/release.sh runs it before the version's pull request and before publishing.
import { closeWithTool } from './close-with-tool.mjs';
import { createServer } from 'node:http';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { findChrome, freePort } from './chrome.mjs';
import { SILENT_PAGE } from './silent-page.mjs';
import { extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { looseFiles } from '../tests/helpers/file-versions.js';

// The page's port is the system's pick (listen 0): a random one in 48200–48299 lies in Linux's range for outgoing
// connections, and on GitHub one was already in use (EADDRINUSE, interface 1.6 of test:building-api, b9fff9158).
const root = resolve('.'), debugPort = await freePort();
let port = 0, origin = '';
const version = JSON.parse(await readFile(join(root, 'version.json'), 'utf8')).version;
const chrome = findChrome();
if (!chrome) { console.error('Set CHROMIUM_BIN to an installed Chromium/Chrome executable.'); process.exit(2); }
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.png': 'image/png', '.mp3': 'audio/mpeg' };
const server = createServer(async (q, r) => {
  let path = decodeURIComponent(new URL(q.url, origin).pathname); if (path.endsWith('/')) path += 'index.html';
  if (path.includes('..')) { r.writeHead(400); return r.end(); }
  try { const data = await readFile(join(root, path)); r.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }); r.end(data); } catch { r.writeHead(404); r.end(); }
}).listen(0, '127.0.0.1');
await new Promise((ok, no) => { server.once('listening', ok); server.once('error', no); });
port = server.address().port; origin = `http://127.0.0.1:${port}`;
const profile = await mkdtemp(join(tmpdir(), 'yoga2-file-versions-'));
const drawing = process.platform === 'darwin' ? ['--use-angle=metal'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = spawn(chrome, ['--headless=new', `--user-data-dir=${profile}`, `--remote-debugging-port=${debugPort}`, '--no-first-run', '--no-sandbox', '--disable-dev-shm-usage', ...drawing,
  '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--window-size=500,900', 'about:blank'], { stdio: 'ignore' });
closeWithTool(browser);
const sleep = ms => new Promise(ok => setTimeout(ok, ms)), requests = []; let went, code = 1;
try {
  let target; for (let i = 0; i < 60 && !target; i++) { await sleep(500); try { target = (await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json()).find(t => t.type === 'page'); } catch { /* starting */ } }
  if (!target) throw new Error('Chrome did not start');
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', no, { once: true }); });
  let id = 0; const waiting = new Map();
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id) waiting.get(m.id)?.(m); else if (m.method === 'Network.requestWillBeSent') requests.push({ url: m.params.request.url, initiator: m.params.initiator }); });
  const send = (method, params = {}) => new Promise(ok => { const n = ++id; waiting.set(n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
  // Debugger on: Chrome then follows a request back through the awaits to the code that began it.
  await send('Network.enable'); await send('Page.enable'); await send('Runtime.enable'); await send('Debugger.enable'); await send('Debugger.setAsyncCallStackDepth', { maxDepth: 16 });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: SILENT_PAGE }); await send('Page.navigate', { url: `${origin}/` });
  const r = await send('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression: `(async () => {
    const until = async (f, ms) => { const t = performance.now(); while (!f() && performance.now() - t < ms) await new Promise(ok => setTimeout(ok, 200)); return Boolean(f()); }, T = () => window.__yoga2Tools, L = () => window.__yoga2Levels;
    const hall = await until(() => T() && L() && document.getElementById('loading')?.hidden, 90000); if (!hall) return { hall };
    T().call('set_play_mode', { on: true }); const town = await until(() => L().state.phase === 'map', 30000); await new Promise(ok => setTimeout(ok, 4000));
    T().call('go_level', { number: 5 }); const show = await until(() => L().drivesCoach(), 120000); await new Promise(ok => setTimeout(ok, 2000)); return { hall, town, show }; })()` });
  went = r.result?.result?.value || { error: r.result?.exceptionDetails?.exception?.description || r.error?.message }; ws.close();
  const loose = looseFiles(requests, origin, version), own = new Set(requests.map(q => q.url).filter(u => u.startsWith(origin))).size;
  for (const f of loose) console.log(`  FAIL ${f.file}: version ${f.version}, asked for by ${f.by}`);
  const all = went.hall && went.town && went.show;
  if (!all) console.log(`  FAIL the check did not get through the hall, the town and a show: ${JSON.stringify(went)}`);
  code = loose.length || !all ? 1 : 0;
  console.log(`file versions (v${version}) — ${code ? 'FAILED' : 'passed'}: ${own} files of the site, ${loose.length} without this release's version`);
} catch (error) { console.error(`file versions — FAILED: ${error.message}`); }
finally { browser.kill(); server.close(); await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 300 }).catch(() => {}); }
process.exit(code);
