// Runs dist/loop-qa.html in headless Chrome and writes test-results/loop-qa/.
// node scripts/run-loop-qa.mjs [--coach file.glb] [--student file.glb] [--out dir]
// A GLB outside dist is served at /qa-coach.glb and /qa-student.glb.
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { extname, join, resolve } from 'node:path';
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };
const coach = arg('--coach'), student = arg('--student', coach), out = arg('--out', 'test-results/loop-qa');
const chromePath = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = path === '/qa-coach.glb' ? coach : path === '/qa-student.glb' ? student : join('dist', path);
  try { const data = await readFile(resolve(file)); res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }); res.end(data); }
  catch { res.writeHead(404); res.end(); }
}).listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));
const port = server.address().port, debug = 9400 + Math.floor(Math.random() * 400);
const query = new URLSearchParams(); if (coach) query.set('coach', './qa-coach.glb'); if (student) query.set('student', './qa-student.glb');
const chrome = spawn(chromePath, ['--headless=new', `--user-data-dir=${resolve(out)}/.chrome`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader', `--remote-debugging-port=${debug}`, 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let tabs = []; for (let i = 0; i < 60 && !tabs.length; i++) { try { tabs = (await (await fetch(`http://127.0.0.1:${debug}/json`)).json()).filter(t => t.type === 'page'); } catch { /* starting */ } await sleep(250); }
const ws = new WebSocket(tabs[0].webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const waiting = new Map();
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } if (m.method === 'Runtime.exceptionThrown') console.error('page error:', m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text); };
const send = (method, params = {}) => new Promise(r => { const i = ++id; waiting.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const value = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.result?.value;
await send('Runtime.enable'); await send('Page.navigate', { url: `http://127.0.0.1:${port}/loop-qa.html?${query}` });
let state = ''; for (let i = 0; i < 1200 && state !== 'done'; i++) { await sleep(500); state = await value("document.getElementById('status')?.textContent") || ''; }
const result = await value('window.__loop'); ws.close(); chrome.kill(); server.close();
if (!result) { console.error('loop QA did not finish; last status:', state); process.exit(1); }
await mkdir(out, { recursive: true });
for (const shot of result.shots) await writeFile(join(out, `${shot.name}.png`), Buffer.from(shot.url.split(',')[1], 'base64'));
result.shots = result.shots.map(s => s.name); await writeFile(join(out, 'result.json'), JSON.stringify(result, null, 1));
const mean = list => list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length * 10) / 10 : null;
for (const lesson of ['reach', 'side', 'open']) {
  const rows = result.samples.filter(s => s.lesson === lesson), held = rows.filter(s => s.phase !== 'transition' && !s.phase.endsWith('transition'));
  const count = code => rows.filter(s => s.status === code).length;
  const hints = {}; for (const s of rows) for (const h of s.hints) hints[h] = (hints[h] || 0) + 1;
  const bones = {}; for (const s of rows) for (const [k, v] of Object.entries(s.boneErrDeg || {})) (bones[k] ||= []).push(v);
  const points = {}; for (const s of rows) for (const [k, v] of Object.entries(s.pointErrPct || {})) (points[k] ||= []).push(v);
  console.log(`\n${lesson}: ${rows.length} samples · matched ${count('matched')} · correction ${count('correction')} · transition ${count('transition')} · unknown ${count('unknown')} (held phases: ${held.length})`);
  if (Object.keys(hints).length) console.log('  hints:', JSON.stringify(hints));
  console.log('  student vs coach bone angle, mean °:', JSON.stringify(Object.fromEntries(Object.entries(bones).map(([k, v]) => [k, mean(v)]))));
  console.log('  avatar point vs MediaPipe point, mean % of height:', JSON.stringify(Object.fromEntries(Object.entries(points).map(([k, v]) => [k, mean(v)]))));
}
console.log(`\nwrote ${out}/result.json and ${result.shots.length} pictures`);
