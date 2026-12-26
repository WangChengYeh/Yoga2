// The levels' flow (play-levels.js) run for real in the unit tests: the town and its walking (play-mode.js), the stage camera and
// the flow, with nothing drawn, a page without elements, and venues that are only what the test gives them. One copy for all.
import * as THREE from 'three';
import { setupPlayMode } from '../../src/coach/roam/play-mode.js';
import { createAim, createStageCamera } from '../../src/devices/stage-camera/index.js';
import { setupLevels } from '../../src/flow/play-levels.js';
import { captureRest } from '../../src/coach/show/show-rig.js';
import { readFileSync } from 'node:fs';
// The very lists the flow reads (its imports carry ?v=, and node takes that for another file).
const { VENUES, SHOWS } = await import(`../../src/flow/town-registry.js?v=${JSON.parse(readFileSync(new URL('../../version.json', import.meta.url))).version}`);

// The flow's own clock: what it waits for (setTimeout) and what it reads (performance.now) alike. It goes on only while a test waits
// on it (settle, until), from one thing due to the next, with everything that follows from each done first: a busy machine changes nothing
// (「中間變暗的 0.25 秒」 pressed 120 ms in is pressed 120 ms in), and nobody waits for real.
const real = { wait: globalThis.setTimeout, clear: globalThis.clearTimeout, now: performance.now }, turn = () => new Promise(done => setImmediate(done));
let clock = 1e6, order = 0, waiting = 0, going = false; const due = new Map();
const later = (f, ms = 0, ...a) => { const id = { unref: () => id, ref: () => id, hasRef: () => true }; due.set(id, { at: clock + Math.max(1, Number(ms) || 0), n: order++, run: () => f(...a) }); return id; };
const run = async () => {
  if (going) return; going = true;
  try {
    for (await turn(), await turn(); waiting && due.size; await turn(), await turn()) {
      const [id, next] = [...due].reduce((a, b) => (b[1].at < a[1].at || (b[1].at === a[1].at && b[1].n < a[1].n) ? b : a));
      due.delete(id); clock = Math.max(clock, next.at); next.run();
    }
  } finally { going = false; }
};
/** ms of the flow's own time. */
export const settle = (ms = 0) => new Promise(done => { waiting++; later(() => { waiting--; done(); }, ms); void run(); });
/**
 * venue(id), show(id): what VENUES[id]() and SHOWS[id]() answer for the levels gone into ({ default: … }); no show given, it is the coach's own dance.
 * → { flow, play, scene, camera, course: what was asked of it, frames(n, dt), until(ok, ms), end() }
 */
export function levelFlow({ show = id => ({ default: { id, seconds: 30, dance: 'happy' } }), venue = () => ({ default: { build: async () => ({ group: new THREE.Group(), dispose() {} }) } }), ...options } = {}) {
  const document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {}, documentElement: { dataset: {} }, defaultView: { innerWidth: 390, innerHeight: 844, navigator: {} } };
  const camera = new THREE.PerspectiveCamera(12, .46, .1, 40); camera.position.set(0, 1.4, 9);
  const controls = createAim(camera), stageCamera = createStageCamera({ camera, controls }), scene = new THREE.Scene(), coachStage = new THREE.Group(); scene.add(coachStage);
  const asked = []; let flow = null, playing = false;
  const play = setupPlayMode({ document, scene, coachStage, camera, controls, stageCamera, onChange: on => { flow?.playModeChanged(on); }, say: text => options.say?.(text) });
  stageCamera.walls = () => Infinity; // the houses' map for the camera takes a second to draw, and the camera's walls have tests of their own
  const course = { use: c => asked.push(`use ${c.id}`), leave: () => { asked.push('leave'); playing = false; }, start: () => { asked.push('start'); playing = true; }, resume() {}, playing: () => playing, complete: () => false };
  const kept = { venues: { ...VENUES }, shows: { ...SHOWS } };
  for (const id of Object.keys(VENUES)) VENUES[id] = async () => venue(id);
  for (const id of Object.keys(SHOWS)) SHOWS[id] = async () => show(id);
  const fetch = globalThis.fetch; performance.now = () => clock; globalThis.setTimeout = later; globalThis.clearTimeout = id => { if (!due.delete(id)) real.clear(id); };
  globalThis.fetch = async () => new Response(JSON.stringify({ files: [] }), { headers: { 'content-type': 'application/json' } }); // no level has a file to wait for
  globalThis.requestAnimationFrame ??= f => setTimeout(() => f(performance.now()), 16);
  const picture = { draw() {}, compile: () => null, prepare() {}, canvas: null, getViewport: v => v, getScissor: v => v, getScissorTest: () => false, setViewport() {}, setScissor() {}, setScissorTest() {} };
  if (options.holding) course.holding = options.holding;
  flow = setupLevels({ document, scene, camera, controls, stageCamera, picture, playMode: play, course, storage: null, ...options });
  const step = dt => { if (flow.drivesCoach()) flow.frame(); else play.update(dt); flow.update(); }; // as app.js animate()
  return { flow, play, scene, camera, coachStage, stageCamera, asked, step,
    until: async (ok, ms = 8000) => { for (const end = performance.now() + ms; !ok() && performance.now() < end;) { step(.05); await settle(20); } return Boolean(ok()); },
    end() { globalThis.fetch = fetch; performance.now = real.now; globalThis.setTimeout = real.wait; globalThis.clearTimeout = real.clear; due.clear(); waiting = 0; Object.assign(VENUES, kept.venues); Object.assign(SHOWS, kept.shows); } };
}

// A coach of bones only, and a show she stands through, facing `turned` from the front.
export function her() {
  const model = new THREE.Group(), stage = new THREE.Group(); stage.add(model);
  const bone = (name, parent, x, y) => { const b = new THREE.Bone(); b.name = name; b.position.set(x, y, 0); (parent || model).add(b); return b; };
  const hips = bone('Hips', null, 0, 1); bone('Head', bone('Neck', bone('Spine', hips, 0, .3), 0, .2), 0, .1); bone('LeftUpLeg', hips, .1, 0); bone('RightUpLeg', hips, -.1, 0);
  return { model, stage, rest: captureRest(model) };
}
export const standing = (more = {}, turned = 0) => id => ({ default: { id, seconds: 4, ...more, build: async ({ rig }) => ({ frame: () => { rig.stage.rotation.y = turned; rig.stage.updateMatrixWorld(true); return { camera: { pos: [0, 1.5, 6], look: [0, 1, 0], fov: 40 }, caption: '', banner: '' }; }, dispose() {} }) } });
export const wall = { group: new THREE.Group(), dispose() {} }, front = { pos: new THREE.Vector3(0, .9, 11), target: new THREE.Vector3(0, .9, 0), fov: 12 };
/** Into that level, up to its show playing. */
export const showOn = async (t, id = 'robots') => { t.play.setMode(true); t.flow.dispatch({ type: 'go', id }); if (!await t.until(() => t.flow.drivesCoach())) throw new Error('the show is not on'); };
