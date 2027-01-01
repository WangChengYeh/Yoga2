import { readFileSync, existsSync } from 'node:fs';
import * as THREE from 'three';
import { loadCharacter } from './character.js';
import { page } from './looks.js';
import { captureRest } from '../../src/coach/show/show-rig.js';
import { createShowPlayer } from '../../src/coach/show/player.js';
import { prepareStandingCoach } from '../../src/coach/lesson/rig.js';
import { createStageCamera } from '../../src/devices/stage-camera/index.js';
import { inShot } from '../../scripts/screen-pictures/judge.mjs';

// What stands before her in a show, without a browser: the App's own player (its camera with it), the real place and coach, and the page's own look (scripts/screen-pictures/in-page.js) judged
// by the one judge. So a shot that `--in-the-way` finds in the full test is measured here in a second, in every PR.
// sightOf(coach's file) → look(level's show, 'upright' | 'side', seconds) → { faults, eye, her }.
export const SIZES = { upright: 390 / 844, side: 926 / 428 };
const pool = new URL('../../public/shows/', import.meta.url);
/** The places' scanned things are read from the repository; no pictures (nothing here is drawn). */
async function withPage(what) {
  const was = { document: globalThis.document, fetch: globalThis.fetch, wait: globalThis.setTimeout, now: performance.now };
  const doc = page(); doc.documentElement.dataset.showsUrl = 'http://here/'; doc.createElementNS = () => { throw new Error('no pictures'); }; doc.getElementById = () => null; doc.addEventListener = doc.removeEventListener = () => {};
  globalThis.document = doc; globalThis.window ??= globalThis;
  globalThis.setTimeout = (f, ms, ...more) => { const t = was.wait(f, ms, ...more); if (ms >= 1000) t.unref(); return t; }; // the longest the player waits for a show's music: nobody waits for it here
  globalThis.fetch = async (r) => { const url = new URL(r.url || r, 'http://here/'), file = new URL(`.${url.pathname}`, pool); return url.host === 'here' && /\.(gltf|glb|bin)$/.test(url.pathname) && existsSync(file) ? { status: 200, ok: true, headers: new Headers(), arrayBuffer: async () => { const b = readFileSync(file); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); }, json: async () => JSON.parse(readFileSync(file)), text: async () => readFileSync(file, 'utf8') } : new Response(null, { status: 404 }); };
  try { return await what(); } finally { performance.now = was.now; globalThis.setTimeout = was.wait; globalThis.document = was.document; globalThis.fetch = was.fetch; if (!was.document) delete globalThis.document; }
}
/** A card that draws nothing: what a place bakes at its start (its sky's light) is asked of it and not looked at. */
const card = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : card), apply: () => card, construct: () => card, set: () => true });
const places = new Map();
export async function sightOf(path, show) {
  return withPage(async () => {
    const model = await loadCharacter(path), stage = new THREE.Group(), scene = new THREE.Scene(); stage.add(model); scene.add(stage); scene.updateMatrixWorld(true);
    const rest = captureRest(model); prepareStandingCoach(model);
    if (!places.has(show.venue)) places.set(show.venue, await (await import(`../../src/venues/${show.venue}.js`)).default.build({ THREE, quality: 'low', renderer: card }));
    const place = places.get(show.venue); place.group.position.set(-(place.mat?.x || 0), 0, -(place.mat?.z || 0)); scene.add(place.group);
    await import('../../scripts/screen-pictures/in-page.js'); window.__yoga2Coach = () => model;
    return async (size, seconds) => withPage(async () => {
      const camera = new THREE.PerspectiveCamera(40, SIZES[size], .1, 520), controls = { target: new THREE.Vector3(), update() {} }, stageCamera = createStageCamera({ camera, controls }); let clock = 1000; performance.now = () => clock;
      const player = createShowPlayer({ document: globalThis.document, scene, camera, controls, stageCamera, getCoach: () => ({ model, stage, rest }), show: () => ({ ...show, audio: undefined, says: [] }), venue: () => place, onRuntime() {}, changed() {}, sayInTurn() {} });
      await player.start(() => true); const out = [];
      for (const s of seconds) {
        clock = 1000 + s * 1000; player.frame(); const drawn = scene.onBeforeRender, looked = window.__pictures.look(); while (scene.onBeforeRender === drawn) await new Promise(r => setTimeout(r, 0)); scene.onBeforeRender(null, scene, camera, null); // as if it were drawn
        const look = await looked; out.push({ s, faults: inShot(look), eye: camera.position.toArray().map(v => +v.toFixed(2)), fov: camera.fov, her: look.her });
      }
      player.stop?.(); return out;
    });
  });
}
