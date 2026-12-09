// Runs dist/loop-qa.html in headless Chrome. One case:
//   node scripts/run-loop-qa.mjs [--coach a.glb] [--student b.glb] [--model lite|full|heavy] [--yaw 15] [--dist 1] [--camh .25] [--w 480 --h 640] [--out dir]
// All cases: node scripts/run-loop-qa.mjs --cases tests/loop-qa/cases.json [--only name,name] [--out test-results/loop-qa]
// Run after `npm run build`, `node scripts/prepare-loop-qa.mjs` and, for full/heavy, `node scripts/prepare-pose-models.mjs`.
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile, access } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { extname, join, resolve } from 'node:path';
const argv = process.argv.slice(2), arg = (name, fallback) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : fallback; };
const chromePath = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.json': 'application/json' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const exists = path => access(path).then(() => true, () => false);
const mean = list => list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length * 10) / 10 : null;

function resolveAvatar(value) {
  if (!value?.startsWith('local:')) return value;
  return process.env[`YOGA_LOOP_${value.slice(6)}`] || null;
}

async function runCase(c, out) {
  const coach = resolveAvatar(c.coach), student = resolveAvatar(c.student) || coach;
  if (c.coach && !coach) return { skipped: `set YOGA_LOOP_${c.coach.slice(6)} to the GLB path` };
  const model = c.model && c.model !== 'lite' ? resolve(`.cache/pose-models/pose_landmarker_${c.model}.task`) : null;
  if (model && !await exists(model)) return { skipped: 'run node scripts/prepare-pose-models.mjs' };
  const server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = path === '/qa-coach.glb' ? coach : path === '/qa-student.glb' ? student : path === '/qa-pose.task' ? model : join('dist', path);
    try { const data = await readFile(resolve(file)); res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }); res.end(data); }
    catch { res.writeHead(404); res.end(); }
  }).listen(0, '127.0.0.1');
  await new Promise(r => server.once('listening', r));
  const query = new URLSearchParams();
  if (coach) query.set('coach', './qa-coach.glb'); if (student) query.set('student', './qa-student.glb'); if (model) query.set('model', './qa-pose.task');
  for (const key of ['course', 'yaw', 'dist', 'camh', 'w', 'h', 'step', 'speed', 'fps']) if (c[key] !== undefined) query.set(key, String(c[key]));
  const debug = 9400 + Math.floor(Math.random() * 400);
  const chrome = spawn(chromePath, ['--headless=new', `--user-data-dir=${resolve(out)}/.chrome`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader', `--remote-debugging-port=${debug}`, 'about:blank'], { stdio: 'ignore' });
  try {
    let tabs = []; for (let i = 0; i < 80 && !tabs.length; i++) { try { tabs = (await (await fetch(`http://127.0.0.1:${debug}/json`)).json()).filter(t => t.type === 'page'); } catch { /* starting */ } await sleep(250); }
    const ws = new WebSocket(tabs[0].webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
    let id = 0; const waiting = new Map();
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } if (m.method === 'Runtime.exceptionThrown') console.error(`  page error (${c.name}):`, m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text); };
    const send = (method, params = {}) => new Promise(r => { const i = ++id; waiting.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    const value = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.result?.value;
    await send('Runtime.enable'); await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/loop-qa.html?${query}` });
    let state = ''; for (let i = 0; i < 2400 && state !== 'done'; i++) { await sleep(500); state = await value("document.getElementById('status')?.textContent") || ''; }
    const result = await value('window.__loop'); ws.close();
    if (!result) throw new Error(`did not finish; last status: ${state}`);
    await mkdir(out, { recursive: true });
    if (!c.private) for (const shot of result.shots) await writeFile(join(out, `${shot.name}.png`), Buffer.from(shot.url.split(',')[1], 'base64'));
    result.shots = c.private ? [] : result.shots.map(s => s.name); result.case = c;
    await writeFile(join(out, 'result.json'), JSON.stringify(result, null, 1));
    return { result };
  } finally { chrome.kill(); server.close(); }
}

const lessonsOf = result => [...new Set(result.samples.map(r => r.lesson))];
function summarize(result) {
  const rows = result.samples, s = {};
  for (const lesson of lessonsOf(result)) {
    const held = rows.filter(r => r.lesson === lesson && !r.phase.endsWith('transition'));
    s[lesson] = { held: held.length, matched: held.filter(r => r.status === 'matched').length, hints: [...new Set(held.flatMap(r => r.hints))], unknown: held.filter(r => r.status === 'unknown').map(r => r.code) };
  }
  const values = key => rows.flatMap(r => Object.entries(r[key] || {}));
  const pick = (key, names) => mean(values(key).filter(([k]) => names.includes(k)).map(([, v]) => v));
  s.lostFrames = rows.filter(r => r.people !== 1).length; s.frames = rows.length;
  s.pointErr = mean(values('pointErrPct').map(([, v]) => v));
  s.pointWorst = Object.entries(Object.groupBy(values('pointErrPct'), ([k]) => k)).map(([k, v]) => [k, mean(v.map(([, x]) => x))]).sort((a, b) => b[1] - a[1])[0];
  s.armErr = pick('boneErrDeg', ['LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm']);
  s.legErr = pick('boneErrDeg', ['LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg']);
  s.spineErr = pick('boneErrDeg', ['Spine']);
  return s;
}

const NAMES = { 0: 'nose', 11: 'L shoulder', 12: 'R shoulder', 13: 'L elbow', 14: 'R elbow', 15: 'L wrist', 16: 'R wrist', 23: 'L hip', 24: 'R hip', 25: 'L knee', 26: 'R knee', 27: 'L ankle', 28: 'R ankle', 29: 'L heel', 30: 'R heel', 31: 'L toe', 32: 'R toe' };
const casesFile = arg('--cases');
const cases = casesFile ? JSON.parse(await readFile(casesFile, 'utf8')).cases : [{ name: 'single', coach: arg('--coach'), student: arg('--student'), model: arg('--model'), yaw: arg('--yaw'), dist: arg('--dist'), camh: arg('--camh'), w: arg('--w'), h: arg('--h'), speed: arg('--speed'), fps: arg('--fps'), course: arg('--course') }];
const only = arg('--only')?.split(','), root = arg('--out', 'test-results/loop-qa'), lines = [];
for (const c of cases) {
  if (only && !only.includes(c.name)) continue;
  for (const key of Object.keys(c)) if (c[key] === undefined) delete c[key];
  const started = Date.now(); process.stdout.write(`${c.name} … `);
  const { result, skipped } = await runCase(c, casesFile ? join(root, c.name) : root);
  if (skipped) { console.log(`skipped (${skipped})`); lines.push(`| ${c.name} | ${c.group || ''} | skipped: ${skipped} |||||||`); continue; }
  const s = summarize(result), lessons = lessonsOf(result), held = lessons.map(l => `${s[l].matched}/${s[l].held}`).join(' · ');
  const hints = lessons.map(l => s[l].hints.length ? `${l}: ${s[l].hints.join(', ')}` : '').filter(Boolean).join('; ') || '—';
  console.log(`${Math.round((Date.now() - started) / 1000)} s · held matched ${held} · hints ${hints} · points ${s.pointErr}% · arms ${s.armErr}° · legs ${s.legErr}°`);
  lines.push(`| ${c.name} | ${c.group || ''} | ${held} | ${hints} | ${s.lostFrames}/${s.frames} | ${s.pointErr}% (worst ${NAMES[s.pointWorst?.[0]] || s.pointWorst?.[0]} ${s.pointWorst?.[1]}%) | ${s.armErr}° | ${s.legErr}° | ${s.spineErr}° |`);
}
const table = ['| case | group | held poses matched (each lesson in order) | hints on the coach | frames without one person | avatar point vs MediaPipe (% of height) | student arms vs coach | student legs vs coach | student spine vs coach |', '|---|---|---|---|---|---|---|---|---|', ...lines].join('\n');
if (casesFile) { await mkdir(root, { recursive: true }); await writeFile(join(root, 'SUMMARY.md'), table + '\n'); }
console.log('\n' + table);
