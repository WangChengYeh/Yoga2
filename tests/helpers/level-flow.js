// The levels' flow (play-levels.js) run for real in the unit tests: the town and its walking (play-mode.js), the stage camera and
// the flow, with nothing drawn, a page without elements, and venues that are only what the test gives them. One copy for all.
import * as THREE from 'three';
import { setupPlayMode } from '../../src/coach/roam/play-mode.js';
import { createAim, createStageCamera } from '../../src/devices/stage-camera/index.js';
import { setupLevels } from '../../src/flow/play-levels.js';
import { readFileSync } from 'node:fs';
// The very lists the flow reads (its imports carry ?v=, and node takes that for another file).
const { VENUES, SHOWS } = await import(`../../src/flow/town-registry.js?v=${JSON.parse(readFileSync(new URL('../../version.json', import.meta.url))).version}`);

// Ten times as fast as the clock (a unit test file has 5 s, #1606): what the flow waits for and what it reads off the clock alike.
const FAST = 10, real = { wait: globalThis.setTimeout, now: performance.now.bind(performance) };
/** ms of the flow's own time. */
export const settle = (ms = 0) => new Promise(done => real.wait(done, ms / FAST));
/**
 * venue(id): what VENUES[id]() answers for the levels gone into ({ default: { build } }); the shows are the coach's own dance.
 * → { flow, play, scene, camera, course: what was asked of it, frames(n, dt), until(ok, ms), end() }
 */
export function levelFlow({ venue = () => ({ default: { build: async () => ({ group: new THREE.Group(), dispose() {} }) } }), ...options } = {}) {
  const document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {}, documentElement: { dataset: {} }, defaultView: { innerWidth: 390, innerHeight: 844, navigator: {} } };
  const camera = new THREE.PerspectiveCamera(12, .46, .1, 40); camera.position.set(0, 1.4, 9);
  const controls = createAim(camera), stageCamera = createStageCamera({ camera, controls }), scene = new THREE.Scene(), coachStage = new THREE.Group(); scene.add(coachStage);
  const asked = []; let flow = null, playing = false;
  const play = setupPlayMode({ document, scene, coachStage, camera, controls, stageCamera, onChange: on => { flow?.playModeChanged(on); } });
  stageCamera.walls = () => Infinity; // the houses' map for the camera takes a second to draw, and the camera's walls have tests of their own
  const course = { use: c => asked.push(`use ${c.id}`), leave: () => { asked.push('leave'); playing = false; }, start: () => { asked.push('start'); playing = true; }, resume() {}, playing: () => playing, complete: () => false };
  const kept = { venues: { ...VENUES }, shows: { ...SHOWS } };
  for (const id of Object.keys(VENUES)) VENUES[id] = async () => venue(id);
  for (const id of Object.keys(SHOWS)) SHOWS[id] = async () => ({ default: { id, seconds: 30, dance: 'happy' } });
  const fetch = globalThis.fetch, now = performance.now; performance.now = () => real.now() * FAST; globalThis.setTimeout = (f, ms = 0, ...a) => real.wait(f, ms / FAST, ...a);
  globalThis.fetch = async () => new Response(JSON.stringify({ files: [] }), { headers: { 'content-type': 'application/json' } }); // no level has a file to wait for
  globalThis.requestAnimationFrame ??= f => setTimeout(() => f(performance.now()), 16);
  const picture = { draw() {}, compile: () => null, prepare() {}, canvas: null, getViewport: v => v, getScissor: v => v, getScissorTest: () => false, setViewport() {}, setScissor() {}, setScissorTest() {} };
  flow = setupLevels({ document, scene, camera, controls, stageCamera, picture, playMode: play, course, storage: null, ...options });
  const step = dt => { play.update(dt); flow.update(); };
  return { flow, play, scene, camera, coachStage, stageCamera, asked, step,
    until: async (ok, ms = 8000) => { for (const end = performance.now() + ms; !ok() && performance.now() < end;) { step(.05); await settle(20); } return Boolean(ok()); },
    end() { globalThis.fetch = fetch; performance.now = now; globalThis.setTimeout = real.wait; Object.assign(VENUES, kept.venues); Object.assign(SHOWS, kept.shows); } };
}
