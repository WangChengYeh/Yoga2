// Draws coaches standing as the app stands them, their arms hanging a little back (ARM_HANG in src/coach/lesson/rig.js): the one tool for a
// standing picture, for ChatGPT's candidates and for ours (docs/GLB_CHANGE.md), so two pictures differ only by the GLB. It turns no bone itself.
//   node scripts/coach/stand.mjs <file.glb> [<another.glb> ...] <folder> [--plain]     (needs npm ci, not a build; CHROMIUM_BIN to pick Chrome)
// front.png, angle.png (45 degrees), side.png (her right), left.png, back.png: 900 x 1860, 1000 pixels a metre, no perspective, one folder a file when there are
// several; sheet.png: all of them, a row a file, named with the start of its SHA-256.
// Every side view carries the lines she is checked by (--plain: without them): red, straight up from the ankles; blue, the edge of her back from
// the armpit to the waist; and beside them how far she leans forward (the line from the ankles to the shoulders) and how far each arm's rear edge
// is before the back's (-: behind it) just above the elbow. Outside LIMITS it says so and ends with 1; the pictures are drawn all the same.
import { createServer } from 'node:http'; import { spawn } from 'node:child_process'; import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'; import { basename, extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os'; import { fileURLToPath } from 'node:url';
import { closeWithTool } from '../close-with-tool.mjs'; import { drawWith, findChrome } from '../chrome.mjs';
const root = fileURLToPath(new URL('../../', import.meta.url)), plain = process.argv.includes('--plain'), args = process.argv.slice(2).filter(f => f !== '--plain').map(f => resolve(f)), out = args.pop(), stop = text => { console.error(text); process.exit(1); };
if (!args.length || args.some(f => !f.endsWith('.glb')) || out.endsWith('.glb')) stop('usage: node scripts/coach/stand.mjs <file.glb> [<another.glb> ...] <folder> [--plain]');
// Lean: women standing 2.5 ± 1.3 degrees, men 2.6 ± 1.1 (docs/POSE_REVIEW.md 「站姿的重心」); the upper end is the person's own choice, 3. Arm, in millimetres:
// flush with the back, as the person asked; on side photos of women it is 0 to 30 before it.
// It is written down and not judged for 阿中 and 阿橘, whose backs are other ones.
const LIMITS = { lean: [1, 3], arm: [-10, 10] }, judged = args.map(f => !/^(man|orange)\.glb$/.test(basename(f)));
const chrome = findChrome(); if (!chrome) stop('No Chrome found: set CHROMIUM_BIN');
const glbs = await Promise.all(args.map(f => readFile(f))), names = args.map((f, i) => `${basename(f, '.glb')}  ${createHash('sha256').update(glbs[i]).digest('hex').slice(0, 8)}`);
const PAGE = `<!doctype html><meta charset="utf-8"><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">
import * as THREE from 'three';
const V = (await (await fetch('/src/app.js')).text()).match(/rig\\.js(\\?v=[^'"]*)/)?.[1] || '', load = p => import(p + V);
try {
  const { loadCoachModel } = await load('/src/devices/display/scene.js'), { STAGE_LIGHTS } = await load('/src/devices/display/lighting.js'), { prepareStandingCoach } = await load('/src/coach/lesson/rig.js'), { ALL_LESSONS } = await load('/src/coach/lesson/course.js'), { inspectHumanoidRig } = await load('/src/coach/lesson/humanoid-rig.js');
  const W = 900, H = 1860, names = ${JSON.stringify(names)}, renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.setSize(W, H);
  renderer.toneMapping = THREE[STAGE_LIGHTS.toneMapping]; renderer.toneMappingExposure = STAGE_LIGHTS.exposure;
  const camera = new THREE.OrthographicCamera(-.45, .45, .93, -.93, .1, 20), LIMITS = ${JSON.stringify(LIMITS)}, within = (v, [a, b]) => v >= a && v <= b, sheet = document.createElement('canvas'), g = sheet.getContext('2d'), all = [], measured = [];
  sheet.width = W * 2.5; sheet.height = (H / 2 + 40) * names.length; g.fillStyle = '#fff'; g.fillRect(0, 0, sheet.width, sheet.height);
  for (let i = 0; i < names.length; i++) {
    const scene = new THREE.Scene(), model = await loadCoachModel('/__' + i + '.glb'), shots = {}; scene.background = new THREE.Color(0xe3e4e2); scene.add(model);
    prepareStandingCoach(model)(0, 'reach', ALL_LESSONS.reach.motion(0)); scene.updateMatrixWorld(true);
    const bones = inspectHumanoidRig(model).bones, at = n => bones.get(n).getWorldPosition(new THREE.Vector3()), mid = n => at('Left' + n).add(at('Right' + n)).multiplyScalar(.5);
    // The rear edge of a part, seen from the side, row by row: 'trunk', without the arms, the head and 阿橘's tail (further behind the ankles than any back), or one arm.
    const sort = new Map(), under = (root, part) => root?.traverse(b => { sort.set(b, part); }); under(bones.get('Neck') || bones.get('Head'), 'head'); for (const s of ['Left', 'Right']) under(bones.get(s + 'Arm'), s);
    const tail = mid('Foot').z - .15, rows = [], v = new THREE.Vector3(), top = mid('Arm').y - .06, elbow = mid('ForeArm').y + .02; for (let y = top; y > elbow - .06; y -= .005) rows.push(y); const elbowRow = rows.findIndex(y => y <= elbow), rear = { trunk: rows.map(() => Infinity), Left: rows.map(() => Infinity), Right: rows.map(() => Infinity) };
    model.traverse(o => { if (!o.isSkinnedMesh || !o.visible) return; const { position, skinIndex, skinWeight } = o.geometry.attributes, ix = o.geometry.index, P = [], S = [];
      for (let i = 0; i < position.count; i++) { P.push(o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld).toArray()); const w = {}; for (let c = 0; c < 4; c++) { const part = sort.get(o.skeleton.bones[skinIndex.getComponent(i, c)]) || 'trunk'; w[part] = (w[part] || 0) + skinWeight.getComponent(i, c); } S.push(w); }
      for (let t = 0, n = ix ? ix.count : position.count; t < n; t += 3) { const q = [0, 1, 2].map(k => ix ? ix.getX(t + k) : t + k), most = part => Math.max(...q.map(i => S[i][part] || 0)), sum = part => q.reduce((a, i) => a + (S[i][part] || 0), 0) / 3;
        const part = ['Left', 'Right'].find(p => sum(p) > .45) || (most('Left') + most('Right') < .3 && most('head') < .3 && q.every(i => P[i][2] > tail) ? 'trunk' : null); if (!part) continue; const ys = q.map(i => P[i][1]), lo = Math.min(...ys), hi = Math.max(...ys);
        for (let r = Math.max(0, Math.ceil((top - hi) / .005)); r < rows.length && rows[r] >= lo; r++) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const A = P[q[a]], B = P[q[b]]; if ((A[1] < rows[r]) !== (B[1] < rows[r])) rear[part][r] = Math.min(rear[part][r], A[2] + (B[2] - A[2]) * (rows[r] - A[1]) / (B[1] - A[1])); } } });
    const ankle = mid('Foot'), shoulder = mid('Arm'), lean = Math.atan2(shoulder.z - ankle.z, shoulder.y - ankle.y) * 180 / Math.PI, arm = ['Right', 'Left'].map(s => (rear[s][elbowRow] - rear.trunk[elbowRow]) * 1000);
    const wrong = [...within(lean, LIMITS.lean) ? [] : ['lean'], ...!${JSON.stringify(judged)}[i] || arm.every(a => within(a, LIMITS.arm)) ? [] : ['arm']]; measured.push({ lean, arm, wrong });
    const checks = (cx, way /* 1: her right side, she looks to the right; -1: her left */) => { const x = z => 450 + way * z * 1000, y = h => (.88 + .93 - h) * 1000, line = (pts, colour, width) => { cx.strokeStyle = colour; cx.lineWidth = width; cx.beginPath(); pts.forEach(([z, h], i) => cx[i ? 'lineTo' : 'moveTo'](x(z), y(h))); cx.stroke(); };
      line([[ankle.z, 0], [ankle.z, 1.72]], '#c82828', 2); line(rows.map((h, r) => [rear.trunk[r], h]).filter(([z]) => Number.isFinite(z)), '#146edc', 3);
      const cm = a => (a / 10).toFixed(1); cx.font = '600 30px sans-serif'; cx.textAlign = way > 0 ? 'left' : 'right'; [['前傾 ' + lean.toFixed(1) + '°', 'lean', '#c82828', .62], ['手臂離後背', 'arm', '#146edc', 1.22], ['右 ' + cm(arm[0]) + '　左 ' + cm(arm[1]) + ' 公分', 'arm', '#146edc', 1.18]].forEach(([text, k, colour, h]) => { cx.fillStyle = colour; cx.fillText(text + (wrong.includes(k) && !text.startsWith('手') ? '　超出' : ''), 450 + way * 160, y(h)); }); };
    g.fillStyle = '#123'; g.font = '600 26px sans-serif'; g.fillText(names[i], 12, i * (H / 2 + 40) + 29);
    for (const [k, [name, deg]] of Object.entries({ front: 0, angle: 45, side: 90, left: 270, back: 180 }).entries()) {
      const a = deg * Math.PI / 180; camera.position.set(-5 * Math.sin(a), .88, 5 * Math.cos(a)); camera.lookAt(0, .88, 0); renderer.render(scene, camera);
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const cx = cv.getContext('2d'); cx.drawImage(renderer.domElement, 0, 0); if (deg % 180 === 90 && !${plain}) checks(cx, deg === 90 ? 1 : -1);
      shots[name] = cv.toDataURL('image/png'); g.drawImage(cv, k * W / 2, i * (H / 2 + 40) + 40, W / 2, H / 2);
    }
    all.push(shots);
  }
  window.result = { all, measured, sheet: sheet.toDataURL('image/png') };
} catch (error) { window.result = { error: String(error?.stack || error) }; }</script>`;
const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm' };
const server = createServer(async (q, r) => {
  const path = decodeURIComponent(new URL(q.url, 'http://x').pathname), own = path.match(/^\/__(\d+)\.glb$/);
  try { const data = path === '/' ? PAGE : own ? glbs[own[1]] : await readFile(join(root, path.replace(/\.\./g, ''))); r.writeHead(200, { 'content-type': path === '/' ? 'text/html' : types[extname(path)] || 'application/octet-stream' }); r.end(data); } catch { r.writeHead(404); r.end(); }
}); await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const profile = await mkdtemp(join(tmpdir(), 'yoga2-stand-')), sleep = ms => new Promise(ok => setTimeout(ok, ms));
const browser = closeWithTool(spawn(chrome, ['--headless=new', '--mute-audio', `--user-data-dir=${profile}`, '--remote-debugging-port=0', '--no-first-run', '--no-sandbox', '--disable-dev-shm-usage', ...drawWith(), `http://127.0.0.1:${server.address().port}/`], { stdio: 'ignore' }));
let got = null;
try {
  let target; for (let i = 0; i < 60 && !target; i++) { await sleep(500); try { const port = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'); } catch { /* starting */ } }
  if (!target) throw new Error('Chrome did not start');
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; }); ws.onmessage = e => { got = JSON.parse(e.data).result?.result?.value ?? got; };
  for (let i = 0; i < 600 && !got; i++) { ws.send(JSON.stringify({ id: i + 1, method: 'Runtime.evaluate', params: { expression: 'window.result', returnByValue: true } })); await sleep(500); }
  ws.close(); if (!got || got.error) throw new Error(got?.error || 'no picture');
  const save = async (file, url) => writeFile(file, Buffer.from(url.split(',')[1], 'base64'));
  for (const [i, shots] of got.all.entries()) {
    const folder = args.length > 1 ? join(out, `${i + 1}-${basename(args[i], '.glb')}`) : out; await mkdir(folder, { recursive: true });
    for (const [name, url] of Object.entries(shots)) await save(join(folder, `${name}.png`), url);
const { lean, arm, wrong } = got.measured[i];
    console.log(`${wrong.length ? 'FAIL' : 'ok  '} ${names[i]}: leans forward ${lean.toFixed(1)} degrees (${LIMITS.lean.join(' to ')}); rear edge of the arms ${arm.map(a => a.toFixed(0)).join(' / ')} mm before the back (right / left, ${judged[i] ? LIMITS.arm.join(' to ') : 'not judged'}): ${folder}`); if (wrong.length) process.exitCode = 1;
  }
  await save(join(out, 'sheet.png'), got.sheet); console.log(join(out, 'sheet.png'));
} catch (error) { console.error(error.message); process.exitCode = 1; }
finally { browser.kill(); server.close(); await sleep(300); await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }).catch(() => {}); }
process.exit(process.exitCode);
