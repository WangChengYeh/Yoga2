// Pose sheet: Luna in every lesson pose, for Claude to look at before a pose change is merged (docs/RULES.md 19; the person,
// 2026-12-12: 「Luna 要擺出各種瑜伽姿勢都要漂亮，avatar 之前有一張姿勢圖做review」).
// Each pose at the middle of its hold, from the front, the front-left and the
// side, and a close look at the chest and armpits (from behind when bent forward).
// tests/pose-stretch.test.js measures the same poses for tears.
//   npm run build && npm run test:pose-sheet   (CHROMIUM_BIN to pick Chrome)
// Writes test-results/pose-sheet/poses.png (Luna, one row per pose, read top to bottom) and
// poses-beach.png, poses-nova.png, poses-foe.png (each show's second person, a recoloured copy, in
// the same poses), and fails when the recolouring is wrong.
import { closeWithTool } from './close-with-tool.mjs';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { drawWith, findChrome, freePort } from './chrome.mjs';
import { extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';

// Try a new second person's colours without touching the code (the person, 2026-12-12: 「一套script 不同的顏色上其他人」):
//   npm run twin -- --top '#ff8800' --legs '#222222' [--hair '#f0d080'] [--skin 0.9,0.8,0.7]
// draws only that person in every lesson pose to test-results/pose-sheet/twin-try.png and runs
// the same strict check. Good colours then go into TWINS in src/show-kit/twin.js.
const arg = name => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : undefined; };
const hex = (name, v) => { if (v === undefined) return undefined; assert.match(v, /^#?[0-9a-f]{6}$/i, `--${name} wants a colour like #ff8800`); return parseInt(v.replace('#', ''), 16); };
const skinArg = arg('skin'), TRY = ['top', 'legs', 'hair', 'skin'].some(k => arg(k) !== undefined) ? Object.fromEntries(Object.entries({
  top: hex('top', arg('top')), legs: hex('legs', arg('legs')), hair: hex('hair', arg('hair')),
  skin: skinArg === undefined ? undefined : skinArg.split(',').map(Number) }).filter(([, v]) => v !== undefined)) : null;
if (TRY?.skin) assert.ok(TRY.skin.length === 3 && TRY.skin.every(x => x >= 0 && x <= 1.5), '--skin wants three factors like 0.9,0.8,0.7');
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
import { ALL_LESSONS, matAcross } from './coach/lesson/course.js${V}';
import { turnPracticeMat } from './devices/display/stage.js${V}';
import { simulate } from './coach/body/simulator.js${V}';
import { dressTwin, paintTexel, twinRegions, TWINS } from './show-kit/twin.js${V}';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
${(await readFile('tests/helpers/pose-frames.js', 'utf8')).replace('export function', 'function')}
const W = 300, H = 420;
const { renderer, scene, coachStage, camera } = createPracticeScene({});
renderer.setPixelRatio(1); renderer.setSize(W, H);
const model = await loadCoachModel('./models/luna-v2.glb'); coachStage.add(model);
const pose = prepareStandingCoach(model);
const TRY = ${JSON.stringify(TRY)};
const ONLY = ${JSON.stringify(arg('only') ? arg('only').split(',') : null)};  // --only y1-tree,y1-triangle: just those lessons
// --at y1-cobra@32.5,y1-child@1: those moments instead (transitions too: 地心引力檢查, src/courses/README.md).
const AT = ${JSON.stringify(arg('at') ? arg('at').split(',') : null)};
const list = AT ? AT.map((a) => { const [id, time] = a.split('@'); return { id, time: +time, name: ALL_LESSONS[id].name }; }) : poseFrames(ALL_LESSONS).filter(f => !ONLY || ONLY.includes(f.id));
// --focus RightLeg: the last picture looks close at that joint instead of the chest (#1494 「膝蓋邊的弧度」).
const FOCUS = ${JSON.stringify(arg('focus') ?? null)};
// --sim 55: the body simulator (#1498) on every picture: what each part on the floor carries (kg) and the hardest-working muscles.
const SIM = ${JSON.stringify(arg('sim') ? +arg('sim') : null)};
const views = [['正面', [0, .05, 1], 1], ['左前 45°', [.7, .05, .7], 1], ['側面', [1, .05, 0], 1], FOCUS ? [FOCUS + ' 近看', [.5, .15, 1], 4] : ['胸口、腋下', [0, .02, 1], 2.6]];
// One sheet per person: every lesson pose, a row each.
function drawSheet(who, pose, label) {
  const sheet = document.createElement('canvas'); sheet.width = W * views.length; sheet.height = (H + 34) * list.length;
  const g = sheet.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, sheet.width, sheet.height);
  const bone = (n) => { let b; who.traverse((o) => { if (o.isBone && o.name.endsWith(n) && (!b || o.name.length < b.name.length)) b = o; }); return b; };
  const at = (n) => bone(n).getWorldPosition(new THREE.Vector3()).toArray();
  who.updateMatrixWorld(true); const floor = Math.min(at('LeftToeBase')[1], at('RightToeBase')[1]) - .02; // as the gravity check (#1496)
  list.forEach((f, row) => {
    pose(f.time, f.id); who.updateMatrixWorld(true); turnPracticeMat(coachStage, matAcross(f.id), 9, ALL_LESSONS[f.id].side ? pose.matBack() : 0); // the mat as the app lays it
    const sim = SIM ? simulate(at, { weightKg: SIM, floor }) : null;
    const chest = new THREE.Vector3(); who.getObjectByName('Spine2')?.getWorldPosition(chest);
    const box = new THREE.Box3().setFromObject(who, true), c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const top = row * (H + 34); g.fillStyle = '#123'; g.font = '20px sans-serif'; g.fillText((label ? label + '　' : '') + f.name + '　' + f.id + '　' + f.time + ' 秒', 8, top + 24);
    // Bent forward, a close look at the chest shows only hair: look from behind instead.
    const upright = new THREE.Vector3(0, 1, 0).applyQuaternion(who.getObjectByName('Spine2').getWorldQuaternion(new THREE.Quaternion())).y > .6;
    const shown = upright || FOCUS ? views : [...views.slice(0, 3), ['背面', [0, .05, -1], 1]];
    shown.forEach(([vl, d, zoom], col) => {
      const focus = zoom > 1 ? (FOCUS ? who.getObjectByName(FOCUS).getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(0, chest.y, 0)) : c;
      const dist = Math.max(size.x, size.y, size.z) * (size.z > size.y && zoom === 1 ? 2.8 : 1.9) / zoom /* lying down she is long in depth (floor poses, issue 1464) */, dir = new THREE.Vector3(...d).normalize();
      // Its own lens: the app's camera is a long one (ORBIT.fov 12°); the distance below is for 35°.
      camera.fov = 35; camera.aspect = W / H; camera.near = .02; camera.updateProjectionMatrix();
      camera.position.copy(focus).addScaledVector(dir, dist); camera.lookAt(focus); renderer.render(scene, camera);
      g.drawImage(renderer.domElement, col * W, top + 34); g.fillStyle = '#555'; g.font = '15px sans-serif'; g.fillText(vl, col * W + 8, top + 34 + H - 10);
      if (sim) for (const c of sim.contacts) {
        const p = new THREE.Vector3(...c.at).project(camera), x = col * W + (p.x + 1) / 2 * W, y = top + 34 + (1 - p.y) / 2 * H;
        if (p.z > 1 || x < col * W || x > (col + 1) * W) continue;
        g.beginPath(); g.arc(x, y, 4 + Math.sqrt(c.percent) * 1.6, 0, Math.PI * 2); g.fillStyle = 'rgba(230,60,40,.45)'; g.fill();
        g.fillStyle = '#a01e10'; g.font = 'bold 13px sans-serif'; g.fillText(c.kg.toFixed(0) + 'kg', x + 6, y - 6);
      }
    });
    if (sim) { g.fillStyle = '#123'; g.font = '16px sans-serif';
      g.fillText('體重 ' + SIM + ' kg　' + (sim.muscles.slice(0, 3).map((m) => m.joint + m.muscle + ' ' + m.percent.toFixed(0) + '%' + m.level).join('、') || '放鬆') + '　膝蓋受力 ' + ['左膝', '右膝'].map((n) => { const k = sim.joints.find((x) => x.joint === n); return n.slice(0, 1) + ' ' + k.kg.toFixed(0) + ' kg'; }).join('、'), W * 2 - 40, top + 24); }
  });
  return sheet.toDataURL('image/png');
}

// --phone 4.88,1.58,428,879,1.25 (issue 1544 「手臂粗細怪怪的」): the app's own camera from a debug bundle's autoFraming
// (distance, height y; fov 12°, looking level) on a phone stage of width × height CSS pixels drawn at that pixel ratio,
// shown at the phone's 3× as its screen does. phone.png: the first moment at that ratio, beside it drawn at 3.
const PHONE = ${JSON.stringify(arg('phone') ? arg('phone').split(',').map(Number) : null)};
function drawPhone(f) {
  const [dist, y, cw, ch, ratio] = PHONE, out = document.createElement('canvas'); out.width = cw * 3 * 2; out.height = ch * 3;
  pose(f.time, f.id); model.updateMatrixWorld(true);
  [ratio, 3].forEach((r, col) => {
    renderer.setPixelRatio(1); renderer.setSize(Math.round(cw * r), Math.round(ch * r));
    camera.fov = 12; camera.aspect = cw / ch; camera.near = .1; camera.updateProjectionMatrix();
    camera.position.set(0, y, dist); camera.lookAt(0, y, 0); renderer.render(scene, camera);
    const g = out.getContext('2d'); g.imageSmoothingEnabled = true; g.drawImage(renderer.domElement, col * cw * 3, 0, cw * 3, ch * 3);
    g.fillStyle = '#123'; g.font = '40px sans-serif'; g.fillText('pixel ratio ' + r, col * cw * 3 + 20, 60);
  });
  renderer.setPixelRatio(1); renderer.setSize(W, H);
  return out.toDataURL('image/png');
}
// Compare the real GLSL result to Luna with the same camera. A side close-up includes
// the bright sweep above the ear, where brown patches stand out in the blond hair.
function sideView(who) {
  who.updateMatrixWorld(true);
  const focus = who.getObjectByName('Head').getWorldPosition(new THREE.Vector3());
  focus.y += .082; focus.z -= .022;
  camera.fov = 16; camera.near = .05; camera.aspect = 1; camera.updateProjectionMatrix();
  camera.position.copy(focus).addScaledVector(new THREE.Vector3(.906, .03, .423), 1.33);
  camera.lookAt(focus); renderer.setSize(W, W); renderer.render(scene, camera);
  const cv = document.createElement('canvas'); cv.width = cv.height = W;
  const g = cv.getContext('2d'); g.drawImage(renderer.domElement, 0, 0);
  renderer.setSize(W, H);
  return g.getImageData(0, 0, W, W).data;
}
const sheets = TRY ? [] : [{ file: 'poses.png', png: drawSheet(model, pose, '') }];
if (PHONE) sheets.push({ file: 'phone.png', png: drawPhone(list[0]) });
// Scan each atlas once across every primitive using it. Head contains the scalp
// and face, LashesBrows carries the wisps. Body alone cannot verify a hair colour.
const n = { cloth: 0, missed: 0, skin: 0, skinPainted: 0, topDark: 0, topDarkPainted: 0, legsGrey: 0, legsGreyPainted: 0, hair: 0, hairMissed: 0, face: 0, faceHair: 0, neck: 0, neckHair: 0, strands: 0, strandsMissed: 0, rendered: 0, brown: 0 };
for (const material of ['Body', 'Head', 'LashesBrows']) {
  const meshes = []; model.traverse(o => { if (o.isSkinnedMesh && o.material.name === material) meshes.push(o); });
  if (!meshes.length) throw new Error('no mesh with the material ' + material);
  const img = meshes[0].material.map.image, S = img.width, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0); const px = cx.getImageData(0, 0, S, S).data;
  const done = new Uint8Array(S * S), mark = new Uint8Array(S * S); // 1 skin, 2 hair, 4 grey on the shorts part, 8 face, 16 painted, 32 dark cloth
  for (const skinned of meshes) {
    const uv = skinned.geometry.attributes.uv, idx = skinned.geometry.index, region = twinRegions(skinned);
    for (let t = 0; t < idx.count; t += 3) {
      const v = [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)], p = v.map(i => [uv.getX(i) * S, uv.getY(i) * S]);
      const x0 = Math.max(0, Math.floor(Math.min(p[0][0], p[1][0], p[2][0]))), x1 = Math.min(S - 1, Math.ceil(Math.max(p[0][0], p[1][0], p[2][0])));
      const y0 = Math.max(0, Math.floor(Math.min(p[0][1], p[1][1], p[2][1]))), y1 = Math.min(S - 1, Math.ceil(Math.max(p[0][1], p[1][1], p[2][1])));
      const d = (p[1][1] - p[2][1]) * (p[0][0] - p[2][0]) + (p[2][0] - p[1][0]) * (p[0][1] - p[2][1]); if (Math.abs(d) < 1e-9) continue;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const qx = x + .5, qy = y + .5;
        const a = ((p[1][1] - p[2][1]) * (qx - p[2][0]) + (p[2][0] - p[1][0]) * (qy - p[2][1])) / d, b = ((p[2][1] - p[0][1]) * (qx - p[2][0]) + (p[0][0] - p[2][0]) * (qy - p[2][1])) / d, c = 1 - a - b;
        if (a < 0 || b < 0 || c < 0 || done[y * S + x]) continue; done[y * S + x] = 1;
        const reg = [0, 1, 2].map(k => a * region[v[0] * 3 + k] + b * region[v[1] * 3 + k] + c * region[v[2] * 3 + k]);
        const o = (y * S + x) * 4, r = px[o] / 255, g = px[o + 1] / 255, bl = px[o + 2] / 255;
        const hi = Math.max(r, g, bl), lo = Math.min(r, g, bl), sat = hi > 0 ? (hi - lo) / hi : 0, warmHue = hi === r && g >= bl;
        const out = paintTexel(r, g, bl, reg, material, qy / S), cloth = out.top + out.legs;
        if (material === 'LashesBrows') {
          if (qy / S > .28 && px[o + 3] >= 128) { n.strands++; if (out.hair < .5) n.strandsMissed++; }
          continue;
        }
        const body = reg[0] >= .5 || reg[1] >= .5, head = material === 'Head' || reg[2] >= .5;
        // What the texel plainly is, by her clothes now (0.19.122: lavender top, charcoal shorts, dark brown hair; skin hue 0.05–0.07;
        // measured on luna-v2.glb, src/show-kit/twin.js LIMITS).
        const c0 = hi - lo; let hue = 0; if (c0 > 1e-4) { hue = hi === r ? (((g - bl) / c0) % 6 + 6) % 6 : hi === g ? (bl - r) / c0 + 2 : (r - g) / c0 + 4; hue /= 6; }
        const charcoal = hue > .64 && hue < .76 && sat > .06 && hi < .33, lavender = hue > .7 && hue < .8 && sat > .14 && sat < .28 && hi > .58;
        if (body && (charcoal || lavender)) { n.cloth++; if (cloth < .5) n.missed++; mark[y * S + x] |= 32;
          if (charcoal) { n.topDark++; if (out.top > .5) n.topDarkPainted++; }
          if (lavender && out.legs > .5) n.legsGreyPainted++; }
        if (sat > .28 && warmHue && hue > .03 && hue < .08 && hi > .3) { mark[y * S + x] |= 1; if (!head) { n.skin++; if (cloth > .1) n.skinPainted++; } }
        if (head && ((sat > .36 && hi < .35 && warmHue) || (material === 'Head' && hi < .45))) { mark[y * S + x] |= 2; n.hair++; if (out.hair < .5) n.hairMissed++; }
        if (head && sat > .28 && sat < .45 && hi > .55 && warmHue) mark[y * S + x] |= 8 | (out.hair > .1 ? 16 : 0);
      }
    }
  }
  // Where cloth meets skin and hair meets face the texels are blends (the black shorts' hem slivers are
  // grey, the hairline is half hair); a texel within 3 of the other kind is an edge, not judged.
  const near = (x0, y0, bit) => { for (let y = Math.max(0, y0 - 3); y <= Math.min(S - 1, y0 + 3); y++) for (let x = Math.max(0, x0 - 3); x <= Math.min(S - 1, x0 + 3); x++) if (mark[y * S + x] & bit) return true; return false; };
  for (let i = 0; i < S * S; i++) {
    const m = mark[i]; if (!(m & 12)) continue; const x = i % S, y = (i - x) / S;
    if (m & 4 && !near(x, y, 1 | 32)) { n.legsGrey++; if (m & 16) n.legsGreyPainted++; }
    // Keep the original Body sample separate so the larger Head atlas cannot dilute a neck failure.
    if (m & 8 && !near(x, y, 2)) {
      if (material === 'Body') { n.neck++; if (m & 16) n.neckHair++; }
      else { n.face++; if (m & 16) n.faceHair++; }
    }
  }
}
// Each second person of a show in every lesson pose too (the person, 2026-12-12: 「每個人的姿勢圖都給出來」).
// drawSheet leaves her on the final lesson frame. Start each double at rest.
pose(0); model.updateMatrixWorld(true); coachStage.remove(model);
const people = TRY ? [['試色 ' + Object.entries(TRY).map(([k, v]) => k + ' ' + (Array.isArray(v) ? v.join(',') : '#' + v.toString(16).padStart(6, '0'))).join('、'), 'try', 'twin-try.png']]
  : [['沙灘隊友', 'beach', 'poses-beach.png'], ['NOVA', 'nova', 'poses-nova.png'], ['摔角對手', 'foe', 'poses-foe.png']];
if (TRY) TWINS.try = TRY;
for (const [label, key, file] of people) {
  const twin = cloneSkinned(model); coachStage.add(twin);
  const original = key === 'foe' ? sideView(twin) : null;
  dressTwin(THREE, twin, TWINS[key]);
  if (key === 'foe') {
    const blond = sideView(twin);
    // Upper head only, excluding the eyes. The dark opaque pixels in the
    // original must turn gold, even where their source saturation is low.
    for (let i = 0; i < W * W * .40 * 4; i += 4) {
      if (original[i + 3] < 250 || Math.max(original[i], original[i + 1], original[i + 2]) > 140) continue;
      n.rendered++;
      if (blond[i + 3] < 250 || blond[i + 1] < 100 || blond[i + 1] - blond[i + 2] < 20) n.brown++;
    }
  }
  sheets.push({ file, png: drawSheet(twin, prepareStandingCoach(twin), label) });
  coachStage.remove(twin);
}
window.result = { poses: list.length, sheets, check: n };
</script>`;

const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.hdr': 'application/octet-stream' };
const server = createServer(async (q, r) => {
  let path = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (path === '/__poses.html') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(PAGE); }
  try { const data = await readFile(join(root, path)); r.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }); r.end(data); }
  catch { r.writeHead(404); r.end(); }
}).listen(port, '127.0.0.1');

const profile = await mkdtemp(join(tmpdir(), 'yoga2-pose-sheet-'));
const browser = spawn(chrome, ['--headless=new', '--mute-audio', `--user-data-dir=${profile}`, `--remote-debugging-port=${debugPort}`, '--no-first-run', '--no-sandbox', '--disable-dev-shm-usage',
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
  for (let i = 0; i < 240 && !result && !errors.length; i++) { await sleep(1000); result = await evaluate('window.result'); }
  ws.close();
} finally { browser.kill(); server.close(); await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }).catch(() => {}); }
assert.deepEqual(errors, [], 'the page threw');
assert.ok(result, 'the pose sheet was not drawn');
await mkdir(out, { recursive: true });
for (const { file, png } of result.sheets) await writeFile(join(out, file), Buffer.from(png.split(',')[1], 'base64'));
console.log(`pose sheets — ${result.poses} poses each: ${result.sheets.map(s => join(out, s.file)).join(', ')}`);
// The second person's clothes, strictly (the person, 2026-12-12: 第二人的衣服換色要嚴格驗證).
const k = result.check, share = (a, b) => (b ? a / b : Infinity), pct = x => (100 * x).toFixed(3) + '%';
const checks = [
  ['cloth left unrecoloured', share(k.missed, k.cloth), .005, k.cloth],
  ['skin recoloured as cloth', share(k.skinPainted, k.skin), .0005, k.skin],
  // Charcoal is the shorts and lavender the top: share of all cloth painted the other part's colour.
  ['charcoal shorts cloth painted the top colour', share(k.topDarkPainted, k.cloth), .0005, k.cloth],
  ['lavender top cloth painted the shorts colour', share(k.legsGreyPainted, k.cloth), .0005, k.cloth],
  ['hair left unrecoloured', share(k.hairMissed, k.hair), .02, k.hair],
  ['hair strands left unrecoloured', share(k.strandsMissed, k.strands), .02, k.strands],
  ...(TRY ? [] : [['foe hair not blond on screen', share(k.brown, k.rendered), .02, k.rendered, 'pixels']]),
  ['neck recoloured as hair', share(k.neckHair, k.neck), .001, k.neck],
  ['face recoloured as hair', share(k.faceHair, k.face), .001, k.face],
];
for (const [what, got, limit, of, unit = 'texels'] of checks) console.log(`  ${got <= limit ? 'ok  ' : 'FAIL'} ${what}: ${pct(got)} of ${of} ${unit} (limit ${pct(limit)})`);
assert.ok(k.cloth > 100000 && k.skin > 100000, 'the check found too few texels to judge: ' + JSON.stringify(k));
assert.ok(k.hair > 100000 && k.face > 100000 && k.strands > 1000, 'head or strands not sampled: ' + JSON.stringify(k));
if (!TRY) assert.ok(k.rendered > 5000, 'too little visible hair: ' + k.rendered);
assert.deepEqual(checks.filter(([, got, limit]) => got > limit).map(([w]) => w), [], 'second person clothes');
