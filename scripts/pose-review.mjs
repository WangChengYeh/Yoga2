// Pose review: Luna in the middle of every hold of every lesson, from the phone's view, the front,
// front-left, side and back, with the joint angles measured from her skeleton (the person,
// 2026-12-12: 「所有的姿勢，網路尋找相似的，不同方向要確認站姿正確，model 要拍照比對」).
// docs/POSE_REVIEW.md compares each pose with published alignment cues.
//   npm run build && npm run test:pose-review   (ONLY=y1-squat,side for some lessons; CHROMIUM_BIN to pick Chrome)
// Writes test-results/pose-sheet/all-<lesson>.png and all-measures.json.
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { spawn, execFileSync } from 'node:child_process';
import { extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';

const root = resolve('dist'), out = resolve('test-results/pose-sheet'), port = 48010 + Math.floor(Math.random() * 8), debugPort = 9500 + Math.floor(Math.random() * 30);
let chrome = process.env.CHROMIUM_BIN;
if (!chrome) for (const c of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) try { chrome = execFileSync('which', [c], { encoding: 'utf8' }).trim(); break; } catch { /* next */ }
if (!chrome && process.platform === 'darwin') chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
assert.ok(chrome, 'Set CHROMIUM_BIN to an installed Chromium/Chrome executable.');

// The built files import each other with ?v=<version>: use the same, or the
// lessons would load twice.
const V = (await readFile(join(root, 'rig.js'), 'utf8')).match(/course\.js(\?v=[^'"]*)/)?.[1] || '';
const PAGE = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#eef2ec">
<script type="importmap">{"imports":{"three":"./vendor/three/three.module.js","three/addons/":"./vendor/addons/"}}</script>
<script type="module">
import * as THREE from 'three';
import { createPracticeScene, loadCoachModel } from './practice-scene.js${V}';
import { prepareStandingCoach } from './rig.js${V}';
import { ALL_LESSONS } from './course.js${V}';
${(await readFile('tests/helpers/pose-frames.js', 'utf8')).replace('export function', 'function')}
const W = 300, H = 420;
const { renderer, scene, coachStage, camera } = createPracticeScene({});
renderer.setPixelRatio(1); renderer.setSize(W, H);
const model = await loadCoachModel('./models/luna-v2.glb'); coachStage.add(model);
const stand = prepareStandingCoach(model);
const C = await import('./course.js${V}');

const W2 = 240, H2 = 330;
renderer.setSize(W2, H2);
const B = n => model.getObjectByName(n);
const P = n => B(n).getWorldPosition(new THREE.Vector3());
const deg = r => Math.round(r * 57.2958);
const angle = (u, v) => deg(u.angleTo(v));
stand(0, 'reach'); model.updateMatrixWorld(true);
const restFoot = Math.min(P('LeftFoot').y, P('RightFoot').y);
function measure() {
  model.updateMatrixWorld(true);
  const m = {};
  const knee = s => 180 - angle(P(s + 'UpLeg').sub(P(s + 'Leg')), P(s + 'Foot').sub(P(s + 'Leg')));
  m.knee = knee('Left') + '/' + knee('Right');
  const trunk = P('Neck').sub(P('Hips'));
  m.trunkFwd = deg(Math.atan2(trunk.z, trunk.y)); m.trunkSide = deg(Math.atan2(trunk.x, Math.hypot(trunk.y, trunk.z)));
  const hip = s => angle(trunk, P(s + 'Leg').sub(P(s + 'UpLeg')).negate());
  m.hip = (180 - hip('Left')) + '/' + (180 - hip('Right'));
  const down = new THREE.Vector3(0, -1, 0);
  const ua = s => P(s + 'ForeArm').sub(P(s + 'Arm'));
  m.arm = angle(ua('Left'), down) + '/' + angle(ua('Right'), down);
  const fa = s => P(s + 'Hand').sub(P(s + 'ForeArm'));
  m.elbow = (180 - angle(ua('Left').negate(), fa('Left'))) + '/' + (180 - angle(ua('Right').negate(), fa('Right')));
  m.armGap = angle(ua('Left'), ua('Right'));
  const sh = Math.abs(P('LeftArm').x - P('RightArm').x);
  m.feet = (Math.hypot(P('LeftFoot').x - P('RightFoot').x, P('LeftFoot').z - P('RightFoot').z) / sh).toFixed(1);
  const kt = s => Math.round((P(s + 'Leg').z - P(s + 'ToeBase').z) * 100);
  m.kneeToe = kt('Left') + '/' + kt('Right');
  const kx = s => Math.round((P(s + 'Leg').x - P(s + 'Foot').x) * 100);
  m.kneeIn = kx('Left') + '/' + kx('Right');
  const lift = s => Math.round((P(s + 'Foot').y - restFoot) * 100);
  m.heel = lift('Left') + '/' + lift('Right');
  const yaw = (a, b) => { const v = P(a).sub(P(b)); return deg(Math.atan2(-v.z, v.x)); };
  m.pelvisYaw = yaw('LeftUpLeg', 'RightUpLeg'); m.chestYaw = yaw('LeftArm', 'RightArm');
  const hd = P('Head').sub(P('Neck')); m.headFwd = deg(Math.atan2(hd.z, hd.y)) - m.trunkFwd; m.headSide = deg(Math.atan2(hd.x, Math.hypot(hd.y, hd.z))) - m.trunkSide;
  return m;
}
const only = ${JSON.stringify(process.env.ONLY || '')};
const sheets = [], all = {};
const views = [['手機', null], ['正面', [0, .05, 1]], ['斜前', [1, .1, 1]], ['側面', [1, .05, 0]], ['背面', [0, .05, -1]]];
for (const [id, l] of Object.entries(ALL_LESSONS)) {
  if (only && !only.split(',').includes(id)) continue;
  const times = l.holds.map(h => [(h[0] + h[1]) / 2, h[2]]);
  const sheet = document.createElement('canvas'); sheet.width = W2 * views.length; sheet.height = (H2 + 52) * times.length;
  const g = sheet.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, sheet.width, sheet.height);
  times.forEach(([t, hold], row) => {
    stand(t, id); coachStage.rotation.y = 0; const m = measure(); all[hold] = { id, name: l.name, t, ...m };
    const top = row * (H2 + 52);
    g.fillStyle = '#123'; g.font = '17px sans-serif'; g.fillText(l.name + ' ' + t + ' 秒', 6, top + 20);
    g.font = '12px sans-serif'; g.fillText('膝' + m.knee + ' 髖' + m.hip + ' 軀前' + m.trunkFwd + ' 軀側' + m.trunkSide + ' 臂' + m.arm + ' 肘' + m.elbow + ' 臂距' + m.armGap + ' 腳寬' + m.feet + '肩 膝過趾' + m.kneeToe + ' 膝內' + m.kneeIn + ' 跟' + m.heel + ' 骨盆' + m.pelvisYaw + ' 胸' + m.chestYaw, 6, top + 42);
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model, true), c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    views.forEach(([vl, d], col) => {
      coachStage.rotation.y = d ? 0 : C.coachTurn(C.motionAt(id, t)); scene.updateMatrixWorld(true);
      camera.aspect = W2 / H2; camera.near = .02; camera.fov = 35; camera.updateProjectionMatrix();
      const dir = new THREE.Vector3(...(d || [0, .05, 1])).normalize(); camera.position.copy(c).addScaledVector(dir, Math.max(size.x, size.y, size.z) * 2); camera.lookAt(c);
      renderer.render(scene, camera);
      g.drawImage(renderer.domElement, col * W2, top + 52); g.fillStyle = '#555'; g.font = '14px sans-serif'; g.fillText(vl, col * W2 + 6, top + 52 + H2 - 8);
    });
    coachStage.rotation.y = 0;
  });
  sheets.push({ file: 'all-' + id + '.png', png: sheet.toDataURL('image/png') });
}
sheets.push({ file: 'all-measures.json', png: 'data:,' + btoa(unescape(encodeURIComponent(JSON.stringify(all, null, 1)))) });
window.result = { sheets };
</script>`;

const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.hdr': 'application/octet-stream' };
const server = createServer(async (q, r) => {
  let path = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (path === '/__poses.html') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(PAGE); }
  try { const data = await readFile(join(root, path)); r.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }); r.end(data); }
  catch { r.writeHead(404); r.end(); }
}).listen(port, '127.0.0.1');

const profile = await mkdtemp(join(tmpdir(), 'yoga2-pose-sheet-'));
const browser = spawn(chrome, ['--headless=new', `--user-data-dir=${profile}`, `--remote-debugging-port=${debugPort}`, '--no-first-run', '--no-sandbox', '--disable-dev-shm-usage',
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=900,900', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let result, errors = [];
try {
  let target; for (let i = 0; i < 60 && !target; i++) { await sleep(500); try { target = (await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json()).find(t => t.type === 'page'); } catch { /* starting */ } }
  assert.ok(target, 'Chrome did not start');
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((ok, fail) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', fail, { once: true }); });
  let id = 0; const waiting = new Map();
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id) waiting.get(m.id)?.(m); if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text); });
  const send = (method, params = {}) => new Promise(ok => { const n = ++id; waiting.set(n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
  const evaluate = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.result?.value;
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/__poses.html` });
  for (let i = 0; i < 240 && !result && !errors.length; i++) { await sleep(1000); result = await evaluate('window.result'); }
  ws.close();
} finally { browser.kill(); server.close(); await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }).catch(() => {}); }
assert.deepEqual(errors, [], 'the page threw');
assert.ok(result, 'the pose sheet was not drawn');
await mkdir(out, { recursive: true });
for (const { file, png } of result.sheets) await writeFile(join(out, file), Buffer.from(png.split(',')[1], 'base64'));
console.log('done');
