// Pose review: the three coaches (src/coach/model/coaches.js) in the middle of every hold of every lesson, from the phone's view, the front,
// front-left, side and back, with the joint angles measured from the coach's skeleton (the person,
// 2026-12-12: 「所有的姿勢，網路尋找相似的，不同方向要確認站姿正確，model 要拍照比對」).
// Each row also shows the lesson's reference checks (src/courses/references.js, the course pack's
// checks; src/coach/watch/pose-measure.js measures). docs/POSE_REVIEW.md compares each pose with its references.
//   npm run build && npm run test:pose-review   (ONLY=y1-squat,side for some lessons; COACH=luna,orange,man for some coaches; ZOOM=3 for bigger pictures; AT=1,2,3 for those seconds, the way into a pose, not only its hold (issue 2019); CHROMIUM_BIN to pick Chrome)
// Writes test-results/pose-sheet/all-<lesson>.png and all-measures.json for Luna, all-<lesson>-<coach>.png and
// all-measures-<coach>.json for the others: every picture is looked at (docs/RULES.md 「工作方式」 19).
import { closeWithTool } from './close-with-tool.mjs';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { drawWith, findChrome, freePort } from './chrome.mjs';
import { extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';

const root = resolve('dist'), out = resolve('test-results/pose-sheet'), port = await freePort(), debugPort = await freePort();
const chrome = findChrome();
assert.ok(chrome, 'Set CHROMIUM_BIN to an installed Chromium/Chrome executable.');

// The built files import each other with ?v=<version>: use the same, or the
// lessons would load twice.
const V = (await readFile(join(root, 'coach/lesson/rig.js'), 'utf8')).match(/course\.js(\?v=[^'"]*)/)?.[1] || '';
const PAGE = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#eef2ec">
<script type="importmap">{"imports":{"three":"./vendor/three/three.module.js","three/addons/":"./vendor/addons/"}}</script>
<script type="module">
import * as THREE from 'three';
import { createPracticeScene, loadCoachModel } from './devices/display/scene.js${V}';
import { prepareStandingCoach } from './coach/lesson/rig.js${V}';
import { turnPracticeMat } from './devices/display/stage.js${V}';
import { ALL_LESSONS } from './coach/lesson/course.js${V}';
${(await readFile('tests/helpers/pose-frames.js', 'utf8')).replace('export function', 'function')}
const W = 300, H = 420;
const { renderer, scene, coachStage, camera } = createPracticeScene({});
renderer.setPixelRatio(1); renderer.setSize(W, H);
const { COACHES } = await import('./coach/model/coaches.js${V}');
const C = await import('./coach/lesson/course.js${V}');

const K = ${Number(process.env.ZOOM) || 1}, W2 = 240 * K, H2 = 330 * K;
renderer.setSize(W2, H2);
const { measurePose, checksAt, MEASURES } = await import('./coach/watch/pose-measure.js${V}');
const only = ${JSON.stringify(process.env.ONLY || '')};
window.sheets = []; const who = ${JSON.stringify(process.env.COACH || '')};
const views = [['手機', null], ['正面', [0, .05, 1]], ['斜前', [1, .1, 1]], ['側面', [1, .05, 0]], ['背面', [0, .05, -1]]];
for (const coach of COACHES) {
if (who && !who.split(',').includes(coach.id)) continue;
const model = await loadCoachModel(coach.file ? './coaches/' + coach.file : './models/luna-v2.glb'); coachStage.add(model);
const stand = prepareStandingCoach(model), all = {}, suffix = coach.file ? '-' + coach.id : '';
for (const [id, l] of Object.entries(ALL_LESSONS)) {
  if (only && !only.split(',').includes(id)) continue;
  const times = (${JSON.stringify(process.env.AT || '')} ? ${JSON.stringify(process.env.AT || '')}.split(',').map(Number).filter(t => t <= l.duration) : l.checkAt).map(t => [t, l.holds.find(h => t >= h[0] && t <= h[1])?.[2] || String(t)]);
  const sheet = document.createElement('canvas'); sheet.width = W2 * views.length; sheet.height = (H2 + 52) * times.length;
  const g = sheet.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, sheet.width, sheet.height);
  times.forEach(([t, hold], row) => {
    stand(t, id); coachStage.rotation.y = 0; const m = measurePose(model);
    const checks = checksAt(l, t).map(c => { const v = m[c.measure], ok = (c.min === undefined || v >= c.min) && (c.max === undefined || v <= c.max); return { ...c, value: v, ok }; });
    all[hold] = { id, name: l.name, t, ...m, checks };
    const top = row * (H2 + 52);
    g.fillStyle = '#123'; g.font = '17px sans-serif'; g.fillText(coach.name + '　' + l.name + ' ' + t + ' 秒', 6, top + 20);
    g.font = '12px sans-serif'; const bad = checks.filter(c => !c.ok);
    g.fillStyle = bad.length ? '#b00' : '#060';
    g.fillText((bad.length ? '✗ ' + bad.map(c => c.say + '（' + c.measure + ' ' + c.value + '）').join('；') : '✓ 參考檢查都通過：' + checks.map(c => c.say).join('、')).slice(0, 150), 6, top + 42);
    turnPracticeMat(coachStage, C.matAcross(id), 9, l.side ? stand.matBack() : 0); scene.updateMatrixWorld(true); // the mat as the app lays it
    const box = new THREE.Box3().setFromObject(model, true), c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    views.forEach(([vl, d], col) => {
      coachStage.rotation.y = d ? 0 : C.coachTurn(C.motionAt(id, t)); scene.updateMatrixWorld(true);
      camera.aspect = W2 / H2; camera.near = .02; camera.fov = 35; camera.updateProjectionMatrix();
      const dir = new THREE.Vector3(...(d || [0, .05, 1])).normalize(); const middle = c.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), coachStage.rotation.y), long = size.z > size.y /* lying down: her whole length across the picture */;
      camera.position.copy(middle).addScaledVector(dir, Math.max(size.x, size.y, size.z) * (long ? 2.7 : 2)); camera.lookAt(middle);
      renderer.render(scene, camera);
      g.drawImage(renderer.domElement, col * W2, top + 52); g.fillStyle = '#555'; g.font = '14px sans-serif'; g.fillText(vl, col * W2 + 6, top + 52 + H2 - 8);
    });
    coachStage.rotation.y = 0;
  });
  sheets.push({ file: 'all-' + id + suffix + '.png', png: sheet.toDataURL('image/png') });
  await new Promise(r => setTimeout(r));   // so the script outside can take the sheet
}
sheets.push({ file: 'all-measures' + suffix + '.json', png: 'data:,' + btoa(unescape(encodeURIComponent(JSON.stringify(all, null, 1)))) });
coachStage.remove(model);
}
window.result = sheets.length;
</script>`;

const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.hdr': 'application/octet-stream' };
const server = createServer(async (q, r) => {
  let path = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (path === '/__poses.html') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(PAGE); }
  try { const data = await readFile(join(root, path)); r.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }); r.end(data); }
  catch { r.writeHead(404); r.end(); }
}).listen(port, '127.0.0.1');

const profile = await mkdtemp(join(tmpdir(), 'yoga2-pose-sheet-'));
const browser = spawn(chrome, ['--headless=new', '--mute-audio', '--js-flags=--stack-size=500', `--user-data-dir=${profile}`, `--remote-debugging-port=${debugPort}`, '--no-first-run', '--no-sandbox', '--disable-dev-shm-usage',
  ...drawWith(), '--window-size=900,900', 'about:blank'], { stdio: 'ignore' });
closeWithTool(browser);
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
  // Taken one by one, as they are drawn: three coaches' sheets are too much for one answer.
  await mkdir(out, { recursive: true }); let got = 0;
  for (let still = 0; still < 120 && !(result && got === result) && !errors.length;) {
    const sheet = await evaluate(`(()=>{const s=window.sheets?.[${got}];if(!s)return null;const r={file:s.file,png:s.png};s.png='';return r;})()`);
    if (!sheet) { result = await evaluate('window.result'); if (result && got === result) break; await sleep(1000); still++; continue; }
    await writeFile(join(out, sheet.file), Buffer.from(sheet.png.split(',')[1], 'base64')); got++; still = 0;
  }
  if (result && got !== result) result = undefined;
  ws.close();
} finally { browser.kill(); server.close(); await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }).catch(() => {}); }
assert.deepEqual(errors, [], 'the page threw');
assert.ok(result, 'the pose sheets were not drawn to the end');
console.log(`${result} files in ${out}`);
