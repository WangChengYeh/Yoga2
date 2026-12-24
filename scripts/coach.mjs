// A coach of one's own (coaches/README.md):
//   npm run coach -- <id>           makes coaches/<id>.json into test-results/coach/<id>/<id>.glb, checks it, draws it
//   npm run coach -- <file.glb>     checks and draws a GLB made elsewhere
// The checks are the app's own (what 「換教練」 does with a chosen file), then every lesson's pose. Look at sheet.jpg;
// confirm.jpg is for the person.
import { closeWithTool } from './close-with-tool.mjs';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { basename, extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { findChrome } from './chrome.mjs';
import { findBlender, PACK } from './coach/tools.mjs';
import { checkRecipe } from './coach/recipe.mjs';
import { CONFIRM, CONFIRM_SIZE } from './coach/confirm.mjs';
import { inspectGLBBytes } from '../src/coach/model/glb-file.js';

const root = fileURLToPath(new URL('../', import.meta.url)), arg = process.argv[2], stop = text => { console.error(text); process.exit(1); };
const args = process.argv.slice(3);
if (!arg || (args.length && (args.length !== 2 || args[0] !== '--review-dir' || !args[1] || !arg.endsWith('.glb')))) stop('usage: npm run coach -- <id>   or   npm run coach -- <file.glb> [--review-dir <directory>]');
let person = false; let bad = 0; const say = (ok, text) => { if (!ok) bad++; console.log(`${ok ? '  ok   ' : '  FAIL '}${text}`); };
const own = !arg.endsWith('.glb'), id = own ? arg : basename(arg, '.glb').replace(/[^\w-]+/g, '-'), out = args.length ? resolve(process.env.INIT_CWD || '.', args[1]) : join(root, 'test-results/coach', id), glb = own ? join(out, `${id}.glb`) : resolve(process.env.INIT_CWD || '.', arg);
if (own) {
  const file = join(root, 'coaches', `${id}.json`); if (!existsSync(file)) stop(`No coaches/${id}.json: npm run new-coach -- ${id} <name> makes one.`);
  let recipe; try { recipe = JSON.parse(await readFile(file, 'utf8')); } catch (error) { stop(`coaches/${id}.json is not right JSON: ${error.message}`); }
  const wrong = checkRecipe(recipe, PACK); if (wrong.length) { for (const w of wrong) say(false, w); process.exit(1); }
  person = !recipe.animal; // a person made here: the shoulders are held to 45 degrees (Luna: 30); an animal's thick arms are not
  const blender = findBlender(); if (!blender || (!recipe.animal && !existsSync(join(PACK, 'hair')))) stop(`Something is not installed yet: sh scripts/ready.sh ${recipe.animal ? 'animal' : 'coach'}`);
  await rm(out, { recursive: true, force: true }); await mkdir(out, { recursive: true });
  const r = spawnSync(blender, ['-b', '--factory-startup', '--python-exit-code', '1', '--python', join(root, `scripts/coach/${recipe.animal ? 'make_animal' : 'make_coach'}.py`), '--', file, ...(recipe.animal ? [] : [PACK]), glb], { encoding: 'utf8', maxBuffer: 1 << 28 });
  await writeFile(join(out, 'blender.log'), `${r.stdout}\n${r.stderr}`);
  if (!/COACH_OK/.test(r.stdout || '')) stop(`  FAIL making it: ${(`${r.stdout}${r.stderr}`.match(/COACH_FAIL (.*)/) || `${r.stderr}${r.stdout}`.match(/^\w*Error: .*$/m) || ['', 'see ' + join(out, 'blender.log')]).at(-1)}`);
  say(true, `made: test-results/coach/${id}/${id}.glb`);
} else { if (!existsSync(glb)) stop(`No such file: ${glb}`); /* nothing is deleted: the file may be in there */ await mkdir(out, { recursive: true }); }
const bytes = await readFile(glb); let file;
try { file = inspectGLBBytes(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)); say(true, `the file: ${(bytes.length / 1e6).toFixed(1)} MB, ${file.triangles} triangles, ${(file.json.images || []).length} pictures inside`); }
catch (error) { say(false, `the app does not take this file: ${error.message}`); console.log('\n1 to fix. The rules: docs/GLB_IMPORT.md'); process.exit(1); }
if (file.triangles > 120000) console.log(`  note ${file.triangles} triangles is much for an older phone; 30000 to 60000 is enough`);

const PAGE = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#fff"><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">
import * as THREE from 'three';
const V = (await (await fetch('/src/app.js')).text()).match(/coach-glb\\.js(\\?v=[^'"]*)/)?.[1] || '';
const load = p => import(p + V), { createPracticeScene, fitCoachModel } = await load('/src/devices/display/scene.js'), { loadUploadedAvatar } = await load('/src/coach/model/glb-avatar.js'), { prepareStandingCoach } = await load('/src/coach/lesson/rig.js'), { ALL_LESSONS } = await load('/src/coach/lesson/course.js');
${(await readFile(join(root, 'tests/helpers/pose-frames.js'), 'utf8')).replace('export function', 'function')}
const CONFIRM = ${JSON.stringify(CONFIRM)}, CONFIRM_SIZE = ${JSON.stringify(CONFIRM_SIZE)};
const found = [], done = r => { window.result = { found, ...r }; };
try {
  const model = fitCoachModel(await loadUploadedAvatar({ schema: 3, glb: await (await fetch('/__coach.glb')).blob(), name: 'coach.glb' }));
  const W = 300, H = 420, { renderer, scene, coachStage, camera } = createPracticeScene({}); renderer.setPixelRatio(1); renderer.setSize(W, H); coachStage.add(model);
  const { createClothes } = await load('/src/coach/model/clothes.js'); let wearError;
  const clothes = createClothes({ storage: { getItem: () => null }, onFailure: (...args) => { wearError = args.at(-1)?.error || new Error('clothing failed'); } });
  const pose = prepareStandingCoach(model); await clothes.arrive(model); if (wearError) throw wearError;
  const bone = n => model.getObjectByName(n).getWorldPosition(new THREE.Vector3());
  pose(0); model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model, true), tall = box.max.y - box.min.y; found.push([tall > 1.5 && tall < 2.1, 'stands ' + tall.toFixed(2) + ' m tall in the app']);
  found.push([bone('LeftToeBase').z > bone('LeftFoot').z && bone('LeftArm').x > bone('RightArm').x, 'faces you, left is left']);
  // Mesh edges drawn out in a pose. A wide sleeve stretches 25 cm under a raised arm and looks right; a point left
  // behind by its bone goes further. (Luna is held to 6 cm: tests/pose-stretch.test.js.)
  const parts = []; model.traverse(o => { if (!o.isSkinnedMesh) return; const ix = o.geometry.index, n = o.geometry.attributes.position.count, set = new Set(); for (let t = 0; t < (ix ? ix.count : n); t += 3) for (let k = 0; k < 3; k++) { const at = q => ix ? ix.getX(q) : q, a = at(t + k), b = at(t + (k + 1) % 3); set.add(a < b ? a * n + b : b * n + a); } parts.push({ o, n, edges: [...set] }); });
  const points = () => parts.map(({ o, n }) => { const p = new Float32Array(n * 3), v = new THREE.Vector3(); for (let i = 0; i < n; i++) { o.getVertexPosition(i, v); v.applyMatrix4(o.matrixWorld); v.toArray(p, i * 3); } return p; });
  const far = (p, a, b) => Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]), rest = points(), torn = [];
  const frames = poseFrames(ALL_LESSONS);
  for (const f of frames) { pose(f.time, f.id); model.updateMatrixWorld(true); const now = points(); let most = 0, where = ''; parts.forEach(({ o, n, edges }, i) => { for (const e of edges) { const a = Math.floor(e / n), b = e % n, d = far(now[i], a, b) - far(rest[i], a, b); if (d > most) { most = d; where = o.material?.name || o.name; } } }); if (most > .4) torn.push(f.name + ' ' + (most * 100).toFixed(0) + ' cm (' + where + ')'); }
  found.push([!torn.length, torn.length ? 'skin or cloth is drawn out: ' + [...new Set(torn)].slice(0, 6).join(', ') : 'no torn skin or cloth in ' + frames.length + ' lesson poses']);
  // Round shoulders with the arms up (issue 822: the male coach's upper arm met his shoulder in a corner). How sharply the
  // skin or cloth round the shoulder folds outward there: the corner between two triangles side by side, in a lifted arm against the hanging one.
  const folds = parts.map(({ o }) => { const ix = o.geometry.index, at = o.geometry.attributes.position, count = ix ? ix.count : at.count, same = new Map(), id = i => { const k = [at.getX(i), at.getY(i), at.getZ(i)].map(v => Math.round(v * 1e5)).join(); if (!same.has(k)) same.set(k, i); return same.get(k); }, by = new Map(), out = [];
    for (let t = 0; t < count; t += 3) { const q = [0, 1, 2].map(k => id(ix ? ix.getX(t + k) : t + k)); for (let k = 0; k < 3; k++) { const a = q[k], b = q[(k + 1) % 3], c = q[(k + 2) % 3], e = a < b ? a + '_' + b : b + '_' + a; if (by.has(e)) out.push([...by.get(e), c]); else by.set(e, [a, b, c]); } } return out; });
  const corner = (p, [a, b, c, d]) => { const P = i => new THREE.Vector3(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]), A = P(a), B = P(b), n1 = B.clone().sub(A).cross(P(c).sub(A)).normalize(), n2 = P(d).sub(A).cross(B.clone().sub(A)).normalize(); return n1.angleTo(n2) * 180 / Math.PI; };
  const sharp = [];
  for (const side of ['Left', 'Right']) { pose(0); model.updateMatrixWorld(true); const c = bone(side + 'Arm'), near = parts.map((_, i) => folds[i].filter(([a]) => Math.hypot(rest[i][a * 3] - c.x, rest[i][a * 3 + 1] - c.y, rest[i][a * 3 + 2] - c.z) < .13)), before = near.map((l, i) => l.map(q => corner(rest[i], q)));
    for (const f of frames.filter(f => /reach|side|warrior-1|up/.test(f.id))) { pose(f.time, f.id); model.updateMatrixWorld(true); if (bone(side + 'Hand').y < bone('Head').y) continue; const now = points(); near.forEach((l, i) => { const r = l.map((q, k) => corner(now[i], q) - before[i][k]).sort((x, y) => y - x); if (r.length > 40) sharp.push({ f: f.id, side, part: parts[i].o.material?.name || parts[i].o.name, top: r.slice(0, 12).reduce((x, y) => x + y, 0) / 12 }); }); } }
  sharp.sort((a, b) => b.top - a.top); if (sharp[0]) found.push([!${person} || sharp[0].top < 45, 'arms up, the shoulder folds ' + sharp.slice(0, 3).map(s => s.top.toFixed(0) + ' degrees (' + s.part + ', ' + s.f + ')').join(', ')]);
  // The sheet.
  const pick = ids => ids.map(i => frames.find(f => f.id === i)).filter(Boolean), poses = pick(['reach', 'side', 'open', 'y1-squat', 'y1-fold', 'y1-twist', 'y1-warrior-1', 'y1-warrior-2']);
  const tiles = [], rad = d => d * Math.PI / 180, look = (name, at, size, deg) => tiles.push({ name, shoot: () => { const c = at(); camera.fov = 25; camera.aspect = W / H; camera.near = .02; camera.updateProjectionMatrix(); const d = size / 2 / Math.tan(rad(12.5)); camera.position.set(c.x + d * Math.sin(rad(deg)), c.y + size * .04, c.z + d * Math.cos(rad(deg))); camera.lookAt(c); renderer.render(scene, camera); } });
  const stand = { time: 0, id: undefined }, set = f => { pose(f.time, f.id); model.updateMatrixWorld(true); }, middle = () => new THREE.Box3().setFromObject(model, true).getCenter(new THREE.Vector3());
  // A head bigger than a person's (an animal's, with its ears): the close-ups take in all of it, not its whiskers.
  pose(0); model.updateMatrixWorld(true); const headBox = new THREE.Box3(); model.traverse(o => { if (!o.isSkinnedMesh || /whisker/i.test(o.material?.name)) return; const k = o.skeleton.bones.findIndex(b => b.name.endsWith('Head')), { position, skinIndex, skinWeight } = o.geometry.attributes, at = new THREE.Vector3(); for (let i = 0; i < position.count; i++) for (let c = 0; c < 4; c++) if (skinIndex.getComponent(i, c) === k && skinWeight.getComponent(i, c) > .6) headBox.expandByPoint(o.getVertexPosition(i, at).applyMatrix4(o.matrixWorld)); });
  const headTall = headBox.isEmpty() ? 0 : headBox.max.y - headBox.min.y, big = headTall > .36, headSize = big ? headTall * 1.35 : .42, headAt = up => big ? headBox.getCenter(new THREE.Vector3()) : bone('Head').add(new THREE.Vector3(0, up, 0));
  const jobs = []; for (const [n, d] of [['臉 正面', 0], ['臉 45 度', 45], ['臉 側面', 90], ['臉 背面', 180]]) { look(n, () => headAt(.07), headSize * 1.24, d); jobs.push(stand); } for (const [n, d] of [['全身 正面', 0], ['全身 45 度', 45], ['全身 側面', 90], ['全身 背面', 180]]) { look(n, middle, 2.05, d); jobs.push(stand); }
  for (const f of poses) { look(f.name, middle, 2.5, 25); jobs.push(f); }
  const up = poses.find(f => f.id === 'reach') || frames.find(f => f.id === 'reach'); for (const [n, d] of [['舉手時的肩膀 正面', 0], ['45 度', 45], ['側面', 90], ['背面', 180]]) { look(n, () => bone('Neck').add(new THREE.Vector3(0, .06, 0)), .78, d); jobs.push(up); }
  const cv = document.createElement('canvas'), cols = 4, rows = Math.ceil(tiles.length / cols); cv.width = W * cols; cv.height = (H + 28) * rows; const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
  tiles.forEach((t, i) => { set(jobs[i]); t.shoot(); const x = i % cols * W, y = Math.floor(i / cols) * (H + 28); g.fillStyle = '#e8eee8'; g.fillRect(x + 2, y + 28, W - 4, H - 2); g.drawImage(renderer.domElement, x, y + 28); g.fillStyle = '#123'; g.font = '600 17px sans-serif'; g.fillText(t.name, x + 8, y + 20); });
  // The views in scripts/coach/confirm.mjs, big enough for a phone held upright.
  const confirmation = document.createElement('canvas'); confirmation.width = CONFIRM_SIZE[0]; confirmation.height = CONFIRM_SIZE[1]; const ctx = confirmation.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, confirmation.width, confirmation.height); set(stand);
  for (const v of CONFIRM) {
    const [x, y, w, h] = v.box, at = v.of === 'head' ? headAt(.06) : middle(), d = (v.of === 'head' ? headSize : v.metres) / 2 / Math.tan(rad(12.5)); renderer.setSize(w, h - 44);
    camera.fov = 25; camera.aspect = w / (h - 44); camera.updateProjectionMatrix(); camera.position.set(at.x + d * Math.sin(rad(v.deg)), at.y, at.z + d * Math.cos(rad(v.deg))); camera.lookAt(at); renderer.render(scene, camera);
    ctx.fillStyle = '#e8eee8'; ctx.fillRect(x + 3, y + 44, w - 6, h - 47); ctx.drawImage(renderer.domElement, x, y + 44); ctx.fillStyle = '#123'; ctx.font = '600 28px sans-serif'; ctx.fillText(v.name, x + 14, y + 32);
  }
  done({ sheet: cv.toDataURL('image/jpeg', .88), confirm: confirmation.toDataURL('image/jpeg', .9) });
} catch (error) { done({ error: String(error?.message || error) }); }
</script>`;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.wasm': 'application/wasm' };
const server = createServer(async (q, r) => {
  const path = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (path === '/__coach.html') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(PAGE); }
  if (path.includes('..')) { r.writeHead(400); return r.end(); }
  try { const data = path === '/__coach.glb' ? bytes : await readFile(join(root, path)); r.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }); r.end(data); } catch { r.writeHead(404); r.end(); }
}); await new Promise(ok => server.listen(0, '127.0.0.1', ok)); const port = server.address().port; // free ones, here and for Chrome: two coaches made at once drew each other
const chrome = findChrome(); if (!chrome) stop('No Chrome found: sh scripts/ready.sh coach');
const profile = await mkdtemp(join(tmpdir(), 'yoga2-coach-')), drawing = process.platform === 'darwin' ? ['--use-angle=metal'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = spawn(chrome, ['--headless=new', '--mute-audio', `--user-data-dir=${profile}`, `--remote-debugging-port=0`, '--no-first-run', '--no-sandbox', '--disable-dev-shm-usage', ...drawing, 'about:blank'], { stdio: 'ignore' }), sleep = ms => new Promise(ok => setTimeout(ok, ms));
closeWithTool(browser);
try {
  let target; for (let i = 0; i < 60 && !target; i++) { await sleep(500); try { const debugPort = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; target = (await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json()).find(t => t.type === 'page'); } catch { /* starting */ } }
  if (!target) throw new Error('Chrome did not start');
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', no, { once: true }); });
  let n = 0, thrown = null; const waiting = new Map(); ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id) waiting.get(m.id)?.(m); else if (m.method === 'Runtime.exceptionThrown') thrown = m.params.exceptionDetails?.exception?.description || 'the page threw'; });
  const send = (method, params = {}) => new Promise(ok => { const k = ++n; waiting.set(k, ok); ws.send(JSON.stringify({ id: k, method, params })); });
  await send('Runtime.enable'); await send('Page.enable'); await send('Page.navigate', { url: `http://127.0.0.1:${port}/__coach.html` });
  let result; for (let i = 0; i < 600 && !result && !thrown; i++) { await sleep(500); result = (await send('Runtime.evaluate', { expression: 'window.result', returnByValue: true })).result?.result?.value; }
  ws.close(); if (!result) throw new Error(thrown || 'it took too long');
  for (const [ok, text] of result.found) say(ok, text); if (result.error) say(false, `the app does not take it: ${result.error}`);
  for (const [name, what] of [['sheet', 'pictures to check it yourself'], ['confirm', CONFIRM.length + ' views for the person']]) if (result[name]) { await writeFile(join(out, `${name}.jpg`), Buffer.from(result[name].split(',')[1], 'base64')); say(true, `${what}: ${join(out, name + '.jpg')}`); }
} catch (error) { say(false, `pictures: ${error.message}`); }
finally { browser.kill(); server.close(); await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 300 }).catch(() => {}); }
console.log(bad ? `\n${bad} to fix.` : '\nAll good. Look at sheet.jpg yourself, then show the person confirm.jpg and ask.'); process.exit(bad ? 1 : 0);
