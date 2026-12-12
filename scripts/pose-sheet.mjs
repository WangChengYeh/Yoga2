// Pose sheet: Luna in every lesson pose, for a person to review (the person,
// 2026-12-12: 「Luna 要擺出各種瑜伽姿勢都要漂亮，avatar 之前有一張姿勢圖做review」).
// Each pose at the middle of its hold, from the front, the front-left and the
// side, and a close look at the chest and armpits (from behind when bent forward).
// tests/pose-stretch.test.js measures the same poses for tears.
//   npm run build && npm run test:pose-sheet   (CHROMIUM_BIN to pick Chrome)
// Writes test-results/pose-sheet/poses.png (one row per pose, read top to bottom) and twins.png
// (each show's second person, a recoloured copy), and fails when the recolouring is wrong.
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { spawn, execFileSync } from 'node:child_process';
import { extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';

// Try a new second person's colours without touching the code (the person, 2026-12-12: 「一套script 不同的顏色上其他人」):
//   npm run twin -- --top '#ff8800' --legs '#222222' [--hair '#f0d080'] [--skin 0.9,0.8,0.7]
// draws only that person (standing and star, four sides) to test-results/pose-sheet/twin-try.png and runs
// the same strict check. Good colours then go into TWINS in src/show-kit/twin.js.
const arg = name => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : undefined; };
const hex = (name, v) => { if (v === undefined) return undefined; assert.match(v, /^#?[0-9a-f]{6}$/i, `--${name} wants a colour like #ff8800`); return parseInt(v.replace('#', ''), 16); };
const skinArg = arg('skin'), TRY = ['top', 'legs', 'hair', 'skin'].some(k => arg(k) !== undefined) ? Object.fromEntries(Object.entries({
  top: hex('top', arg('top')), legs: hex('legs', arg('legs')), hair: hex('hair', arg('hair')),
  skin: skinArg === undefined ? undefined : skinArg.split(',').map(Number) }).filter(([, v]) => v !== undefined)) : null;
if (TRY?.skin) assert.ok(TRY.skin.length === 3 && TRY.skin.every(x => x >= 0 && x <= 1.5), '--skin wants three factors like 0.9,0.8,0.7');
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
import { dressTwin, paintTexel, twinRegions, TWINS } from './show-kit/twin.js${V}';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
${(await readFile('tests/helpers/pose-frames.js', 'utf8')).replace('export function', 'function')}
const W = 300, H = 420;
const { renderer, scene, coachStage, camera } = createPracticeScene({});
renderer.setPixelRatio(1); renderer.setSize(W, H);
const model = await loadCoachModel('./models/luna-v2.glb'); coachStage.add(model);
const pose = prepareStandingCoach(model);
const TRY = ${JSON.stringify(TRY)};
const list = TRY ? [] : poseFrames(ALL_LESSONS);
const views = [['正面', [0, .05, 1], 1], ['左前 45°', [.7, .05, .7], 1], ['側面', [1, .05, 0], 1], ['胸口、腋下', [0, .02, 1], 2.6]];
const sheet = document.createElement('canvas'); sheet.width = W * views.length; sheet.height = Math.max(1, (H + 34) * list.length);
const g = sheet.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, sheet.width, sheet.height);
list.forEach((f, row) => {
  pose(f.time, f.id); model.updateMatrixWorld(true);
  const chest = new THREE.Vector3(); model.getObjectByName('Spine2')?.getWorldPosition(chest);
  const box = new THREE.Box3().setFromObject(model, true), c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  const top = row * (H + 34); g.fillStyle = '#123'; g.font = '20px sans-serif'; g.fillText(f.name + '　' + f.id + '　' + f.time + ' 秒', 8, top + 24);
  // Bent forward, a close look at the chest shows only hair: look from behind instead.
  const upright = new THREE.Vector3(0, 1, 0).applyQuaternion(model.getObjectByName('Spine2').getWorldQuaternion(new THREE.Quaternion())).y > .6;
  const shown = upright ? views : [...views.slice(0, 3), ['背面', [0, .05, -1], 1]];
  shown.forEach(([label, d, zoom], col) => {
    const focus = zoom > 1 ? new THREE.Vector3(0, chest.y, 0) : c;
    const dist = Math.max(size.x, size.y) * 1.9 / zoom, dir = new THREE.Vector3(...d).normalize();
    camera.aspect = W / H; camera.near = .02; camera.updateProjectionMatrix();
    camera.position.copy(focus).addScaledVector(dir, dist); camera.lookAt(focus); renderer.render(scene, camera);
    g.drawImage(renderer.domElement, col * W, top + 34); g.fillStyle = '#555'; g.font = '15px sans-serif'; g.fillText(label, col * W + 8, top + 34 + H - 10);
  });
});
// The second person of a show (a recoloured copy): check every texel of the texture the way the
// shader paints it, against what the texel plainly is: grey/black cloth (low saturation) on the
// top or the shorts, warm saturated skin, dark saturated hair on the head.
let skinned; model.traverse(o => { if (o.isSkinnedMesh) skinned = o; });
const img = skinned.material.map.image, S = img.width, cv = document.createElement('canvas'); cv.width = cv.height = S;
const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0); const px = cx.getImageData(0, 0, S, S).data;
const uv = skinned.geometry.attributes.uv, idx = skinned.geometry.index, region = twinRegions(skinned);
const n = { cloth: 0, missed: 0, skin: 0, skinPainted: 0, topDark: 0, topDarkPainted: 0, legsGrey: 0, legsGreyPainted: 0, hair: 0, hairMissed: 0, face: 0, faceHair: 0 };
const done = new Uint8Array(S * S), mark = new Uint8Array(S * S); // 1 skin, 2 hair, 4 grey on the shorts part, 8 face, 16 painted, 32 dark cloth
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
    const out = paintTexel(r, g, bl, reg), cloth = out.top + out.legs;
    const body = reg[0] >= .5 || reg[1] >= .5, head = reg[2] >= .5;
    if (body && sat < .18 && hi < .8) { n.cloth++; if (cloth < .5) n.missed++; if (hi < .3) mark[y * S + x] |= 32;
      if (reg[0] >= .5 && hi < .35) { n.topDark++; if (out.top > .5) n.topDarkPainted++; }
      if (reg[0] < .5 && hi >= .35) mark[y * S + x] |= 4 | (out.legs > .5 ? 16 : 0); }
    if (sat > .28 && warmHue && hi > .3) { mark[y * S + x] |= 1; if (!head) { n.skin++; if (cloth > .1) n.skinPainted++; } }
    if (head && sat > .5 && hi < .35 && warmHue) { mark[y * S + x] |= 2; n.hair++; if (out.hair < .5) n.hairMissed++; }
    if (head && sat > .28 && sat < .45 && hi > .55 && warmHue) mark[y * S + x] |= 8 | (out.hair > .1 ? 16 : 0);
  }
}
// Where cloth meets skin and hair meets face the texels are blends (the black shorts' hem slivers are
// grey, the hairline is half hair); a texel within 3 of the other kind is an edge, not judged.
const near = (x0, y0, bit) => { for (let y = Math.max(0, y0 - 3); y <= Math.min(S - 1, y0 + 3); y++) for (let x = Math.max(0, x0 - 3); x <= Math.min(S - 1, x0 + 3); x++) if (mark[y * S + x] & bit) return true; return false; };
for (let i = 0; i < S * S; i++) {
  const m = mark[i]; if (!(m & 12)) continue; const x = i % S, y = (i - x) / S;
  if (m & 4 && !near(x, y, 1 | 32)) { n.legsGrey++; if (m & 16) n.legsGreyPainted++; }
  if (m & 8 && !near(x, y, 2)) { n.face++; if (m & 16) n.faceHair++; }
}
// Each second person in a standing pose and arms out, as she is in her show.
coachStage.remove(model);
const twinFrames = [['y1-mountain', 11], ['star', 10]];
const people = TRY ? [['試色 ' + Object.entries(TRY).map(([k, v]) => k + ' ' + (Array.isArray(v) ? v.join(',') : '#' + v.toString(16).padStart(6, '0'))).join('、'), 'try']] : [['沙灘隊友', 'beach'], ['NOVA', 'nova'], ['摔角對手', 'foe']];
if (TRY) TWINS.try = TRY;
const twinViews = [['正面', [0, .05, 1], 1], ['背面', [0, .05, -1], 1], ['側面', [1, .05, 0], 1], ['胸口、腋下', [0, .02, 1], 2.6]];
const extra = document.createElement('canvas'); extra.width = sheet.width; extra.height = (H + 34) * people.length * twinFrames.length;
const e = extra.getContext('2d'); e.fillStyle = '#fff'; e.fillRect(0, 0, extra.width, extra.height);
let row = 0;
for (const [label, key] of people) {
  const twin = cloneSkinned(model); dressTwin(THREE, twin, TWINS[key]); coachStage.add(twin);
  const tpose = prepareStandingCoach(twin);
  for (const [id, time] of twinFrames) {
    tpose(time, id); twin.updateMatrixWorld(true);
    const chest = new THREE.Vector3(); twin.getObjectByName('Spine2')?.getWorldPosition(chest);
    const box = new THREE.Box3().setFromObject(twin, true), c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const top = row * (H + 34); e.fillStyle = '#123'; e.font = '20px sans-serif'; e.fillText(label + '　' + ALL_LESSONS[id].name + '　' + id, 8, top + 24);
    twinViews.forEach(([vl, dv, zoom], col) => {
      const focus = zoom > 1 ? new THREE.Vector3(0, chest.y, 0) : c, dist = Math.max(size.x, size.y) * 1.9 / zoom, dir = new THREE.Vector3(...dv).normalize();
      camera.aspect = W / H; camera.near = .02; camera.updateProjectionMatrix();
      camera.position.copy(focus).addScaledVector(dir, dist); camera.lookAt(focus); renderer.render(scene, camera);
      e.drawImage(renderer.domElement, col * W, top + 34); e.fillStyle = '#555'; e.font = '15px sans-serif'; e.fillText(vl, col * W + 8, top + 34 + H - 10);
    });
    row++;
  }
  coachStage.remove(twin);
}
window.result = { poses: list.length, png: sheet.toDataURL('image/png'), twins: extra.toDataURL('image/png'), check: n };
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
if (!TRY) await writeFile(join(out, 'poses.png'), Buffer.from(result.png.split(',')[1], 'base64'));
await writeFile(join(out, TRY ? 'twin-try.png' : 'twins.png'), Buffer.from(result.twins.split(',')[1], 'base64'));
console.log(TRY ? `try ${JSON.stringify(TRY)}: ${join(out, 'twin-try.png')}` : `pose sheet — ${result.poses} poses: ${join(out, 'poses.png')}; second people: ${join(out, 'twins.png')}`);
// The second person's clothes, strictly (the person, 2026-12-12: 第二人的衣服換色要嚴格驗證).
const k = result.check, share = (a, b) => (b ? a / b : 0), pct = x => (100 * x).toFixed(3) + '%';
const checks = [
  ['cloth left unrecoloured', share(k.missed, k.cloth), .005, k.cloth],
  ['skin recoloured as cloth', share(k.skinPainted, k.skin), .0005, k.skin],
  // Away from the hems, black is the shorts and grey the top: share of all cloth painted the other part's colour.
  ['black shorts cloth painted the top colour', share(k.topDarkPainted, k.cloth), .0005, k.cloth],
  ['grey top cloth painted the shorts colour', share(k.legsGreyPainted, k.cloth), .0005, k.cloth],
  ['hair left unrecoloured', share(k.hairMissed, k.hair), .02, k.hair],
  ['face recoloured as hair', share(k.faceHair, k.face), .001, k.face],
];
for (const [what, got, limit, of] of checks) console.log(`  ${got <= limit ? 'ok  ' : 'FAIL'} ${what}: ${pct(got)} of ${of} texels (limit ${pct(limit)})`);
assert.ok(k.cloth > 100000 && k.skin > 100000 && k.hair > 10000 && k.face > 10000, 'the check found too few texels to judge: ' + JSON.stringify(k));
assert.deepEqual(checks.filter(([, got, limit]) => got > limit).map(([w]) => w), [], 'second person clothes');
