// issue 2657: what an AI that is let in was told wrong, six small things.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { createRemoteCommands } from '../src/flow/remote-commands.js';
import { createRemoteHttp } from '../src/flow/remote-http.js';
import { FORGOTTEN, SETTINGS } from '../src/flow/remote-menu.js';
import { createSoundOut } from '../src/devices/sound-out/index.js';
import { mediaWishStore, SOUND_KEY } from '../src/devices/platform/media-wish.js';
import { createShowPlayer, playedAt } from '../src/coach/show/player.js';
import { createStageCamera } from '../src/devices/stage-camera/index.js';
import { captureRest } from '../src/coach/show/show-rig.js';
import { harness, ask } from './helpers/voice-panel.js';
import { setupDefaultMedia } from '../src/flow/default-media.js';

test('issue 2657: a setting that is not remembered is not said to be; one that is says nothing more', async () => {
  const c = createRemoteCommands({ ready: () => true, settings: { all: () => [], set: (name, value) => ({ ok: true, value }) } }), set = name => c.call('set_setting', { name, value: 'on' });
  assert.deepEqual(FORGOTTEN.map(n => SETTINGS[n][0]).sort(), ['auto-frame', 'camera-debug', 'coach-skeleton-toggle', 'guidance-toggle', 'quality', 'task-window', 'voice-output']);
  for (const name of FORGOTTEN) assert.match((await set(name)).text, /不會記住/, name); assert.doesNotMatch((await set('body_marks')).text, /記住/);
  assert.match(c.list().find(t => t.name === 'set_setting').description, /remembered/);
});

test('issue 2657: REST: several steps, one of them a picture: each result and what went wrong come back, the picture beside them; a picture alone is a picture', async () => {
  const c = createRemoteCommands({ ready: () => true, levels: () => null, picture: async () => ({ mime: 'image/jpeg', base64: 'AAAA' }) }), http = createRemoteHttp({ commands: c }), post = (name, args = {}) => http.handle({ method: 'POST', path: `/tools/${name}`, body: JSON.stringify(args) });
  const r = await post('do_steps', { steps: [{ name: 'screenshot' }, { name: 'list_levels' }] }), said = JSON.parse(r.body); assert.equal(r.status, 200); assert.match(r.type, /json/);
  assert.deepEqual(said.data.steps.map(s => s.ok), [true, false]); assert.match(said.data.steps[1].error, /小鎮/); assert.match(said.text, /第 2 步停下來/); assert.deepEqual(said.image, { mime: 'image/jpeg', base64: 'AAAA' });
  const alone = await post('screenshot'); assert.equal(alone.type, 'image/jpeg'); assert.equal(alone.body, 'AAAA');
});

test('issue 2657: seek past the end of the lesson is refused and the lesson stays where it is', async () => {
  const done = [], c = createRemoteCommands({ ready: () => true, inLesson: () => true, menu: { close() {} }, state: () => ({ lesson: { duration: 412.5 } }), lesson: { dispatch: a => done.push(a.time) } }), seek = seconds => c.call('seek', { seconds });
  const no = await seek(36000); assert.equal(no.ok, false); assert.equal(no.why, 'arguments'); assert.match(no.error, /412 秒/); assert.deepEqual(done, []); assert.equal((await seek(30)).ok, true); assert.deepEqual(done, [30]);
});

test('issue 2657: only her voice or only the music off: the sound button shows it at once, and one press gives both back', () => {
  const kept = {}, store = mediaWishStore(() => ({ getItem: k => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } }), SOUND_KEY), button = { addEventListener(t, f) { this.click = f; }, setAttribute(k, v) { this[k] = v; } }, document = { hidden: false, addEventListener() {}, getElementById: id => (id === 'sound-toggle' ? button : { addEventListener() {}, setAttribute() {} }) };
  const quiet = () => ({ setMuted() {}, audioContext: null }), out = createSoundOut({ window: {}, makeMusic: quiet, makeCheer: quiet });
  const media = setupDefaultMedia({ document, setInterval: () => null, camera: { mediaStatus: {} }, voice: { mediaStatus: {} }, soundWanted: () => out.heard('coach') || out.heard('music'), soundLacks: () => out.lacks });
  out.wish({ document, button, store, setInterval: null, onChange: () => media.refresh() }); assert.equal(button.dataset.look, 'on');
  for (const [part, words] of [['music', /音樂關著/], ['coach', /教練關著/]]) {
    out.turn(part, false); assert.equal(button.dataset.look, 'part', part); assert.match(button.textContent, words); assert.match(button['aria-label'], words); assert.equal(button['aria-pressed'], 'mixed');
    button.click(); assert.equal(out.heard('coach') && out.heard('music'), true, part); assert.equal(button.dataset.look, 'on'); assert.equal(store.value, true);
  }
  button.click(); assert.equal(button.dataset.look, 'off'); assert.match(readFileSync(new URL('../src/style.css', import.meta.url), 'utf8'), /#sound-toggle\[data-look=part\]::after\{content:/);
});

test('issue 2657: a show played in parts: the seconds to a line are the show\'s, and a line in a part left out is not told', async t => {
  assert.equal(playedAt(null, 57), 57); assert.equal(playedAt([[0, 4], [10, 20]], 12), 6); assert.equal(playedAt([[0, 4], [10, 20]], 7), null); assert.equal(playedAt([[0, 4], [10, 20]], 9), 4, 'said as the part begins'); assert.equal(playedAt([[0, 4]], 5), null);
  let clock = 1000; t.mock.method(performance, 'now', () => clock); globalThis.document ||= { documentElement: { dataset: {} }, getElementById: () => null };
  for (const id of ['athlete', 'house', 'fighter', 'yoga']) {
    const real = (await import(`../src/shows/${id}.js`)).default, at = s => { for (const [a, b] of real.cuts) { if (s < b - a) return a + s; s -= b - a; } return real.cuts.at(-1)[1] - 1e-3; };
    const root = new THREE.Group(), stage = new THREE.Group(), scene = new THREE.Scene(); stage.add(root); scene.add(stage); for (const name of ['Hips', 'Head', 'Neck', 'LeftUpLeg', 'RightUpLeg', 'LeftFoot', 'RightFoot', 'LeftHand', 'RightHand']) { const b = new THREE.Bone(); b.name = name; root.add(b); }
    const controls = { target: new THREE.Vector3(), update() {} }, camera = new THREE.PerspectiveCamera(40, .5, .1, 50), slots = new Proxy({ covers: () => 0, cardBeside: () => 0 }, { get: (o, k) => o[k] || { set() {}, hide() {}, show() {}, node: () => null } }), said = [], begun = clock;
    const show = { id, seconds: real.seconds, says: real.says, cuts: real.cuts, build: async () => ({ frame: s => ({ camera: { pos: [0, 1, 4], look: [0, 1, 0], fov: 40 }, caption: '', banner: '', venue: { t: at(s) } }), dispose() {} }) };
    const player = createShowPlayer({ document: globalThis.document, scene, camera, controls, slots, picture: { canvas: { clientWidth: 390, clientHeight: 844 }, prepare: async () => {}, drawOnePixel() {} }, stageCamera: createStageCamera({ camera, controls }), getCoach: () => ({ model: root, stage, rest: captureRest(root) }), show: () => show, venue: () => ({ group: new THREE.Group(), mat: { x: 0, z: 0 } }), sayInTurn: text => said.push([text, (clock - begun) / 1000]) });
    assert.equal(await player.start(() => true), true); player.frame(); const told = [...said.map(([text]) => ({ in_seconds: 0, text })), ...player.coming];
    for (let s = 0; s < real.seconds - .05; s += .04) { clock += 40; player.frame(); }
    assert.deepEqual(told.map(l => l.text), said.map(([text]) => text), `${id}: what was told is what she said`); told.forEach((l, i) => assert.ok(Math.abs(l.in_seconds - said[i][1]) < .2, `${id}, ${l.text}: told ${l.in_seconds}, said at ${said[i][1]}`));
  }
});

test('issue 2657: asked in the middle of a lesson, the app\'s own AI reads that the lesson is going on, not that it stands still; stopped by the person, that it does', async () => {
  for (const going of [true, false]) {
    const states = [], h = harness(() => ({ phase: 'ready', ready: true, disable() {}, cancelReply() {}, ask: async (text, state) => { states.push([state.playing, state.time]); return '是玉山。'; } }));
    try {
      h.state.time = 30; if (going) h.dispatch({ type: 'play' }); ask(h, '台灣最高的山是哪一座'); for (let i = 0; i < 20; i++) await null;
      assert.equal(h.state.playing, false, 'it waits while she answers'); assert.deepEqual(states, [[going, 30]]);
    } finally { h.close(); }
  }
});
