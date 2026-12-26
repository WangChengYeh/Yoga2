// The example building of each interface version (tests/fixtures/building-api/<version>/), put on the map of a copy of
// this app and measured: where she is, the camera, the words, every shape of the place and of the building.
//   node tests/helpers/building-api.js --in-app   walks into each in the real app (npm run test:building-api; needs Chrome)
//   node tests/helpers/building-api.js 1.1     writes the measures of a NEW version, once; it never writes over any
import { cp, mkdtemp, readFile, writeFile, mkdir, symlink, rm } from 'node:fs/promises';
import { existsSync, realpathSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { createShowRig, captureRest } from '../../src/coach/show/show-rig.js';
import { loadCharacter } from './character.js';
import { musicOf } from '../../scripts/building-sound.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url)), ID = 'api-example', DIRS = { level: 'levels', building: 'buildings', venue: 'venues', show: 'shows' };
export const fixture = version => join(root, 'tests/fixtures/building-api', version);

/** A copy of the app to build in: run(script, ...args) runs one of its commands. done() removes it. */
export async function townCopy() {
  const dir = await mkdtemp(join(tmpdir(), 'yoga2-api-')), done = () => rm(dir, { recursive: true, force: true });
  try {
    for (const part of ['src', 'scripts', 'templates', 'tests', 'docs', 'public', 'packs', 'package.json', 'index.html', 'README.md', 'LICENSE', 'LICENSE-LUNA.md', 'THIRD_PARTY_ASSETS.md'])
      await cp(join(root, part), join(dir, part), { recursive: true });
    await symlink(realpathSync(join(root, 'node_modules')), join(dir, 'node_modules'), 'junction');
    // The page's three.js, MediaPipe and html2canvas are served from vendor/ (0.19.133, #1693): without it app.js
    // could not load, the page started again by itself (issue 839), and every interface said 「the app did not start」.
    await symlink(realpathSync(join(root, 'vendor')), join(dir, 'vendor'), 'junction');
    // Without NODE_TEST_CONTEXT: with it, a test run started inside a test skips every file and still says it passed.
    const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
    const run = (...args) => { const r = spawnSync(process.execPath, args, { cwd: dir, encoding: 'utf8', env }); return { ok: r.status === 0, text: `${r.stdout}${r.stderr}` }; };
    return { dir, run, done };
  } catch (error) { await done(); throw error; }
}
/** That copy with the example on its map, made the way a person's AI makes one. */
export async function townWithExample(version) {
  const { dir, run, done } = await townCopy();
  try {
    const made = run('scripts/new-building.mjs', ID, '介面範例'); if (!made.ok) throw new Error(`npm run new-building: ${made.text}`);
    for (const [file, folder] of Object.entries(DIRS)) await cp(join(fixture(version), `${file}.js`), join(dir, 'src', folder, `${ID}.js`));
    // Its sound: another show's, marked as made from this music, so that the test needs no ffmpeg.
    const { default: show } = await import(pathToFileURL(join(dir, 'src/shows', `${ID}.js`)).href), bytes = await readFile(join(root, 'public/shows/beach/audio.mp3'));
    const key = createHash('sha256').update(JSON.stringify(musicOf(show))).update(await readFile(join(dir, 'scripts/building-sound.mjs'))).digest('hex').slice(0, 16);
    await mkdir(join(dir, 'public/shows', ID), { recursive: true }); await writeFile(join(dir, 'public/shows', ID, 'audio.mp3'), bytes);
    await writeFile(join(dir, 'public/shows', ID, 'manifest.json'), JSON.stringify({ id: ID, kind: 'show', bundled: true, bytes: bytes.length, smallBytes: bytes.length, files: [{ file: `${ID}/audio.mp3`, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), music: key }] }));
    const packed = run('scripts/pack-bundles.mjs'); if (!packed.ok) throw new Error(`pack-bundles: ${packed.text}`);
    return { dir, run, done, load: async folder => (await import(pathToFileURL(join(dir, 'src', folder, `${ID}.js`)).href)).default };
  } catch (error) { await done(); throw error; }
}

const round = n => Math.round(n * 1000) / 1000 || 0, list = v => [v.x, v.y, v.z].map(round);
// Every shape under an object, in order: what it is, its box in the room, its colour.
function shapes(object) {
  const out = []; object.updateMatrixWorld(true);
  object.traverse(o => {
    if (o.isLight) return out.push([o.type, ...list(o.position), o.color.getHex(), round(o.intensity)]);
    if (!o.isMesh) return; const b = new THREE.Box3().setFromObject(o);
    out.push([o.isInstancedMesh ? `many ${o.count}` : 'shape', ...list(b.min), ...list(b.max), o.material.color?.getHex() ?? 0]);
  });
  return out;
}
export async function measure({ load }) {
  const out = {}, had = globalThis.document, drawn = [];
  const paint = (color, options) => new THREE.MeshStandardMaterial({ color, ...options }), look = (await load('buildings'))(paint), { group, ...rest } = look;
  out.building = { ...Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, round(v)])), shapes: shapes(group) };
  // A board's words are drawn on a canvas; here one that only notes what is written on it.
  // Any drawing (1.9 texture(): lines, curves); what a call gives back takes any call too (1.9 spray(): a gradient's addColorStop).
  const any = new Proxy(() => any, { get: () => any, set: () => true });
  if (!had) globalThis.document = { createElement: () => ({ getContext: () => new Proxy({}, { get: (o, k) => (k === 'fillText' ? t => drawn.push(t) : k === 'measureText' ? () => ({ width: 1 }) : () => any), set: () => true }) }) };
  try {
    const venue = await load('venues'); out.venue = {};
    for (const quality of ['normal', 'low']) {
      const v = await venue.build({ THREE, quality }), at0 = shapes(v.group); v.update({ t: 2 }); const at2 = shapes(v.group); v.update({ idle: 2 }); const idle2 = shapes(v.group); v.update({ t: 2, has: () => true, meter: () => 9 }); const had2 = shapes(v.group);
      out.venue[quality] = { sky: v.sky, fog: [v.fog.near, v.fog.far], mat: v.mat, shapes: at0, moved: at2.filter((s, i) => String(s) !== String(at0[i])), idleSame: String(idle2) === String(at2), changed: had2.filter((s, i) => String(s) !== String(at2[i])) }; v.dispose();
    }
    out.venue.words = [...new Set(drawn)];
  } finally { if (!had) delete globalThis.document; }
  const show = await load('shows'), model = await loadCharacter(join(root, 'public/models/luna-v2.glb')), world = new THREE.Group(), stage = new THREE.Group(); stage.add(model); world.add(stage);
  const rig = createShowRig({ model, stage, rest: captureRest(model) }); rig.begin(); const player = await show.build({ THREE, rig }), v = new THREE.Vector3();
  out.show = { id: show.id, venue: show.venue, name: show.name, seconds: show.seconds, assets: show.assets, says: show.says, frames: {} };
  // A show that asks: each act after the other, and what is asked. The clock goes on; `at` is where the act is.
  // A live show (1.6): its game played by the controller as the app would, every step written down; its frames over half a minute.
  if (show.live) { const kept = {}, storage = { getItem: k => kept[k] ?? null, setItem: (k, v) => { kept[k] = String(v); } }, game = show.live.create({ seed: 7, tour: false, lesson: () => {}, storage }), seen = [];
    const snap = () => { const v = game.view(); seen.push({ phase: game.phase, taught: game.taught, ended: game.ended, endedFor: game.endedFor, ask: v.ask || null, options: (v.options || []).map(o => o.text), meters: (v.meters || []).map(m => [m.id, m.value]) }); };
    snap(); game.drag(40, 400); snap(); game.choose(3); game.backFromLesson(); snap(); for (const dir of [-1, 0, 1]) { game.key(dir); snap(); } game.hurry(); snap(); out.show.live = { steps: seen, kept }; }
  const marks = show.live ? Array.from({ length: 61 }, (_, i) => ({ name: String(i / 2), s: i / 2 })) : show.interactive ? Object.entries(show.play.acts).flatMap(([n, a], i) => Array.from({ length: Math.ceil(a.seconds * 2) }, (_, j) => ({ name: `${n} ${j / 2}`, s: i * 100 + j / 2, start: j ? null : n }))) : Array.from({ length: 61 }, (_, i) => ({ name: String(i / 2), s: i / 2 }));
  if (show.interactive && !show.live) { out.show.play = JSON.parse(JSON.stringify({ meters: show.play.meters, rounds: show.play.rounds, endings: show.play.endings })); player.know({ has: ['done'], meters: { one: 4 } }); }
  for (const { name, s, start } of marks) {
    if (start) player.act(start);
    const f = player.frame(s, 428 / 800); world.updateMatrixWorld(true);
    out.show.frames[name] = { caption: f.caption, banner: f.banner, camera: [...f.camera.pos, ...f.camera.look].map(round), fov: round(f.camera.fov), her: ['Hips', 'Head', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot'].map(b => list(rig.where(b, v))), things: world.children.filter(c => c !== stage).flatMap(c => c.children.filter(m => m.isMesh).map(m => list(m.getWorldPosition(v)))) };
  }
  player.dispose(); rig.end(); out.show.left = world.children.length - 1;
  return out;
}

/** What is not as it was, in words: [where, before, now]. near: how far a number may be from the one written down. */
export function differences(was, is, near, path = '') {
  if (typeof was === 'number' && typeof is === 'number') return Math.abs(was - is) <= near ? [] : [[path, was, is]];
  if (was && is && typeof was === 'object' && typeof is === 'object') {
    if (Array.isArray(was) && was.length !== is.length) return [[`${path} (how many)`, was.length, is.length]];
    return Object.keys(was).flatMap(k => differences(was[k], is[k], near, path ? `${path}.${k}` : k));
  }
  return was === is ? [] : [[path, was, is]];
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  if (process.argv[2] === '--in-app') {
    let bad = 0; for (const version of Object.keys(JSON.parse(await readFile(join(root, 'templates/building/api.json'), 'utf8')).versions)) {
      const town = await townWithExample(version);
      try { const r = town.run('scripts/building-pictures.mjs', ID); console.log(`interface ${version}\n${r.text}`); if (!r.ok) bad++; await cp(join(town.dir, 'test-results/building', ID), join(root, 'test-results/building-api', version), { recursive: true }).catch(() => {}); } finally { await town.done(); }
    }
    process.exit(bad ? 1 : 0);
  }
  const version = process.argv[2], file = join(fixture(version || ''), 'measured.json');
  if (!/^\d+\.\d+$/.test(version || '') || !existsSync(fixture(version))) { console.error('usage: node tests/helpers/building-api.js <version>, with its four files in tests/fixtures/building-api/<version>/'); process.exit(1); }
  if (existsSync(file)) { console.error(`${file} is there already: what was promised is not written over.`); process.exit(1); }
  const town = await townWithExample(version); try { await writeFile(file, JSON.stringify(JSON.parse(JSON.stringify(await measure(town)))).replace(/("\d+(?:\.5)?":\{)/g, '\n$1') + '\n'); console.log(`Wrote ${file}`); } finally { await town.done(); }
}
