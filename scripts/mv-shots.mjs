// Is anything before the coach in a shot of the unified Nightclub camera (issue #3040; docs/DANCE_MV.md)?
// Every shot of every song (all 8 vocal hits, both upright and wide, Party & MV modes) is drawn in Chrome from the real hall,
// coach, dance and camera, and what stands nearer to the camera than she does is counted; nothing is built or installed, it reads src/ and public/ as they are.
//   CHROMIUM_BIN=… node scripts/mv-shots.mjs [--coach luna,man,orange,da-fei-yu] [--turn 0,1.15,-1.15] [--zoom 0.25,0.5,1,2,4] [--mode mv] [--step .25] [--pages 4] [--out test-results/mv-shots]
//   --turn: radians the person has turned each shot by; --zoom: 「3D 相機遠近」; --step: seconds between two looks; --mode: mv or mv,party.
// Prints the shots with more than .3 % of the picture (or 1 % of her) covered, by what and when, draws the worst 12 into --out, and ends with 1 if there is one.
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import { closeWithTool } from './close-with-tool.mjs';
import { drawWith, findChrome, freePort } from './chrome.mjs';
import nightclub from '../src/shows/nightclub.js';

const arg = (name, or) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? or : process.argv[i + 1]; }, list = (name, or) => arg(name, or).split(',');
const root = resolve('.'), out = resolve(arg('out', 'test-results/mv-shots')), coaches = list('coach', 'luna'), turns = list('turn', '0').map(Number), zooms = list('zoom', '1').map(Number), modes = list('mode', 'mv'), step = Number(arg('step', '.25')), pages = Number(arg('pages', '4')), sample = arg('sample', '');
const songCount = nightclub.songs.length;
const html = await readFile('index.html', 'utf8'), V = `?v=${html.match(/early\.js\?v=([\d.]+)/)[1]}`, map = html.match(/<script type="importmap">.*?<\/script>/s)[0].replaceAll('"./vendor', '"/vendor');
const PAGE = `<!doctype html><meta charset="utf-8"><body style="margin:0">${map}<script type="module">
import * as THREE from 'three';
const from = p => import('/src/' + p + '${V}');
const { createPracticeScene, loadCoachModel } = await from('devices/display/scene.js'), { prepareStandingCoach } = await from('coach/lesson/rig.js'), { createShowRig, captureRest } = await from('coach/show/show-rig.js');
const { COACHES } = await from('coach/model/coaches.js'), { shotsOf } = await from('show-kit/mv-camera.js'), show = (await from('shows/nightclub.js')).default, place = (await from('venues/nightclub.js')).default;
const { renderer, scene, coachStage, camera, lights } = createPracticeScene({}); renderer.setPixelRatio(1); document.body.append(renderer.domElement);
for (const k of ['hemisphere', 'fill', 'rim', 'floor']) lights[k].visible = false; const mat = coachStage.getObjectByName('Yoga2PracticeMat'); if (mat) mat.visible = false;
const hall = await place.build({ THREE, renderer, quality: 'high' }), sky = new THREE.Color(hall.sky), box = new THREE.Box3(), v = new THREE.Vector3(); scene.add(hall.group);
const flat = o => o.isMesh && /Circle|Plane/.test(o.geometry?.type) && box.setFromObject(o).getSize(v).y < .01, floors = hall.group.children.filter(flat), things = hall.group.children.filter(o => !o.isLight && !flat(o));
const name = o => { let g = o; o.traverse(x => { if (x.geometry && g === o) g = x; }); if (g.isPoints) return 'confetti'; const c = box.setFromObject(o).getCenter(v); return (g.geometry?.type || o.type).replace('Geometry', '') + '@' + c.toArray().map(n => n.toFixed(1)); };
let model, rig, player, game, songs = [];
const ready = async (coach, mode) => {
  player?.dispose(); rig?.end(); if (model) coachStage.remove(model); const c = COACHES.find(c => c.id === coach);
  model = await loadCoachModel(c.file ? '/public/coaches/' + c.file : '/public/models/luna-v2.glb'); coachStage.add(model); scene.updateMatrixWorld(true); rig = createShowRig({ model, stage: coachStage, rest: captureRest(model) }); rig.begin(); const dance = prepareStandingCoach(model);
  const mv = mode !== 'party';
  game = show.live.create({ mv }); songs = []; const first = game.song; do { songs.push(game.song); game.choose(0); } while (game.song !== first); game = show.live.create({ mv }); player = await show.build({ THREE, rig, dance, who: () => coach });
};
const at = (i, t, aspect, turn, zoom) => { // as coach/show/player.js stands it
  const second = songs.slice(0, i).reduce((s, x) => s + x.duration, 0) + Math.min(t, songs[i].duration - .01); player.hold(second); player.frame(second, aspect); if (turn) game.drag(-turn / 2.4 * 100, 100);
  const f = player.frame(second, aspect); if (turn) game.forward(); hall.update(f.venue); const c = f.camera; camera.position.set(...c.pos); if (zoom !== 1 && !c.reach) { const eyes = rig.where('Head', new THREE.Vector3()); eyes.y += .08; camera.position.sub(eyes).multiplyScalar(zoom).add(eyes); }
  Object.assign(camera, { fov: c.fov, aspect, near: .05, far: 60, zoom: 1 }); camera.clearViewOffset(); camera.updateProjectionMatrix(); camera.lookAt(...c.look); hall.seen?.(camera.position); scene.updateMatrixWorld(true); camera.updateMatrixWorld(true);
  return Boolean(c.reach);
};
const low = new THREE.Plane(new THREE.Vector3(0, 1, 0), -.08), target = new THREE.WebGLRenderTarget(1, 1), none = new THREE.MeshBasicMaterial({ colorWrite: false }); let seen = new Uint8Array(0);
const filled = (w, h) => { if (seen.length !== w * h * 4) seen = new Uint8Array(w * h * 4); renderer.readRenderTargetPixels(target, 0, 0, w, h, seen); let n = 0; for (let k = 3; k < seen.length; k += 4) if (seen[k] > 40) n++; return n; };
const own = on => { for (const f of floors) f.visible = on; const s = scene.getObjectByName('Yoga2ShowThings'); if (s) s.visible = on; renderer.clippingPlanes = on ? [] : [low]; renderer.shadowMap.autoUpdate = on; if (!on) { scene.background = null; scene.fog = null; renderer.setRenderTarget(target); renderer.setClearColor(0, 0); } else renderer.setRenderTarget(null); };
/** How much of the picture is covered by what is nearer than she is (0 to 1); who: by what, and how much of her. */
const before = (w, h, who = false) => {
  target.setSize(w, h); own(false); const hips = rig.where('Hips', v), far = camera.far; coachStage.visible = false; camera.far = Math.max(.1, Math.hypot(camera.position.x - hips.x, camera.position.z - hips.z) - .4); camera.updateProjectionMatrix();
  const draw = () => { renderer.clear(); renderer.render(scene, camera); return filled(w, h); }, near = draw() / (w * h), by = []; let hid = 0;
  if (who) { const was = things.map(o => o.visible); for (const o of things) o.visible = false; things.forEach((o, i) => { if (!was[i]) return; o.visible = true; const n = draw() / (w * h); if (n > .0005) by.push([name(o), +n.toFixed(4)]); o.visible = false; }); things.forEach((o, i) => { o.visible = was[i]; }); by.sort((a, b) => b[1] - a[1]); }
  camera.far = far; camera.updateProjectionMatrix();
  if (who) { coachStage.visible = true; hall.group.visible = false; const all = draw(); hall.group.visible = true; coachStage.visible = false; scene.overrideMaterial = none; renderer.clear(); renderer.render(scene, camera); scene.overrideMaterial = null; renderer.autoClear = false; hall.group.visible = false; coachStage.visible = true; renderer.render(scene, camera); renderer.autoClear = true; hall.group.visible = true; hid = all ? 1 - filled(w, h) / all : 1; }
  coachStage.visible = true; own(true); return { near, by: by.slice(0, 4), hid };
};
window.look = async ({ coach, mode, i, upright, turns, zooms, step }) => {
  if (window.now !== coach + ':' + mode) { await ready(coach, mode); window.now = coach + ':' + mode; } const aspect = upright ? 390 / 844 : 844 / 390, [w, h] = upright ? [66, 144] : [144, 66], rows = [], song = songs[i]; if (!song) return null;
  shotsOf(song).forEach((s, n) => { for (const turn of turns) { let locked = null; for (const zoom of zooms) { if (locked) { rows.push({ ...locked, zoom }); continue; } let most = 0, t = s.from, allReached = true; for (let x = s.from + .01; x < s.to; x += step) { const reached = at(i, x, aspect, turn, zoom); if (!reached) allReached = false; const { near } = before(w, h); if (near > most) { most = near; t = x; } } const row = { coach, mode, song: song.id, n, shot: s.name, upright, turn, zoom, t: +t.toFixed(2), near: +most.toFixed(4), hid: 0, by: [], i }; if (most > .003) { at(i, t, aspect, turn, zoom); Object.assign(row, before(w, h, true)); } rows.push(row); if (allReached) locked = row; } } }); return rows;
};
window.picture = async r => { if (window.now !== r.coach + ':' + r.mode) { await ready(r.coach, r.mode); window.now = r.coach + ':' + r.mode; } const [w, h] = r.upright ? [390, 844] : [844, 390]; at(r.i, r.t, w / h, r.turn, r.zoom); renderer.setSize(w, h); scene.background = sky; renderer.setClearColor(0, 1); renderer.render(scene, camera); return renderer.domElement.toDataURL('image/jpeg', .88); };
window.ready = true;
</script>`;
const types = { '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.wasm': 'application/wasm' };
const server = createServer(async (q, r) => { const path = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (path === '/') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(PAGE); } try { const data = await readFile(join(root, path)); r.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }); r.end(data); } catch { r.writeHead(404); r.end(); } });
const port = await freePort(), debug = await freePort(), chrome = findChrome(); assert.ok(chrome, 'Set CHROMIUM_BIN to an installed Chromium/Chrome executable.'); server.listen(port, '127.0.0.1');
const profile = await mkdtemp(join(tmpdir(), 'yoga2-mv-shots-')), browser = closeWithTool(spawn(chrome, ['--headless=new', '--mute-audio', `--user-data-dir=${profile}`, `--remote-debugging-port=${debug}`, '--no-first-run', '--no-sandbox', '--disable-dev-shm-usage', ...drawWith(), 'about:blank'], { stdio: 'ignore' })), sleep = ms => new Promise(r => setTimeout(r, ms));
async function open() {
  let target; for (let i = 0; i < 60 && !target; i++) { await sleep(300); try { target = await (await fetch(`http://127.0.0.1:${debug}/json/new?${encodeURIComponent(`http://127.0.0.1:${port}/`)}`, { method: 'PUT' })).json(); } catch { /* starting */ } } assert.ok(target, 'Chrome did not start');
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', no, { once: true }); }); let id = 0; const waiting = new Map(); ws.addEventListener('message', e => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m); waiting.delete(m.id); });
  const run = async expression => { const n = ++id, m = await new Promise(ok => { waiting.set(n, ok); ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })); }); if (m.result?.exceptionDetails) throw new Error(m.result.exceptionDetails.exception?.description || m.result.exceptionDetails.text); return m.result?.result?.value; };
  for (let i = 0; i < 200; i++) { if (await run('Boolean(window.ready)')) return run; await sleep(300); } throw new Error('The page did not start');
}
let failed = false;
try {
  const jobs = coaches.flatMap(coach => modes.flatMap(mode => Array.from({ length: songCount }, (_, i) => i).flatMap(i => [true, false].map(upright => ({ coach, mode, i, upright, turns, zooms, step }))))), rows = [], runs = [];
  await Promise.all(Array.from({ length: pages }, async () => { const run = await open(); runs.push(run); for (let job; (job = jobs.shift());) rows.push(...(await run(`look(${JSON.stringify(job)})`) || [])); }));
  const bad = rows.filter(r => r.near > .003 || r.hid > .01).sort((a, b) => b.hid - a.hid || b.near - a.near); failed = bad.length > 0; await mkdir(out, { recursive: true }); await writeFile(join(out, 'shots.json'), JSON.stringify(rows, null, 1));
  for (const r of bad) console.log(`${r.song} ${r.t}s ${r.shot} ${r.mode} ${r.upright ? 'upright' : 'wide'} ${r.coach} turn ${r.turn} zoom ${r.zoom}: ${(100 * r.near).toFixed(1)} % of the picture, ${(100 * r.hid).toFixed(1)} % of her: ${r.by.map(b => b[0]).join(', ')}`);
  for (const [k, r] of bad.slice(0, 12).entries()) await writeFile(join(out, `${String(k + 1).padStart(2, '0')}-${r.song}-${r.t}s.jpg`), Buffer.from((await runs[0](`picture(${JSON.stringify(r)})`)).split(',')[1], 'base64'));
  if (sample) {
    // Optional --sample song:t:upright:coach[:mode] for before/after verification pictures
    for (const spec of sample.split(',')) {
      const [songId, ts, up, coach = 'luna', mode = 'mv'] = spec.split(':');
      const idx = nightclub.songs.findIndex(s => s.id === songId);
      if (idx >= 0) {
        const r = { i: idx, t: Number(ts), upright: up !== 'wide', coach, mode, turn: 0, zoom: 2 };
        await writeFile(join(out, `sample-${songId}-${ts}s-${up}-${coach}.jpg`), Buffer.from((await runs[0](`picture(${JSON.stringify(r)})`)).split(',')[1], 'base64'));
      }
    }
  }
  console.log(`${rows.length} shots looked at, ${bad.length} with something before her${bad.length ? `; the worst are drawn in ${out}` : ''}`); assert.ok(rows.length, 'no shot was looked at');
} finally { browser.kill(); server.close(); await sleep(300); await rm(profile, { recursive: true, force: true }).catch(() => {}); }
process.exit(failed ? 1 : 0);
