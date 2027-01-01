// The person's finger in the party and the MV mode (docs/PLAY_LEVELS.md 「手指左右拖可以轉鏡頭，下一個鏡位就還原」). Since #3056 the finger turned the stage camera itself, which knew neither the 77° the
// hall's camera keeps to nor its shots: the camera went round behind her, the DJ's booth before her, and stood there for every song after. Run in the player as the App does, both modes.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import nightclub from '../src/shows/nightclub.js';
import { ROUND_HER } from '../src/show-kit/mv-camera.js';
import { createShowPlayer } from '../src/coach/show/player.js';
import { captureRest } from '../src/coach/show/show-rig.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { createStageCamera } from '../src/devices/stage-camera/index.js';
import { loadCharacter } from './helpers/character.js';
import { page } from './helpers/looks.js';

const DEG = Math.PI / 180;
async function hall(t, mv) {
  const had = globalThis.document; globalThis.document = Object.assign(page(), { getElementById: () => null, addEventListener() {}, removeEventListener() {} }); t.after(() => { if (had) globalThis.document = had; else delete globalThis.document; });
  const wait = globalThis.setTimeout; t.mock.method(globalThis, 'setTimeout', (f, ms, ...more) => { const timer = wait(f, ms, ...more); if (ms >= 1000) timer.unref(); return timer; }); // the longest it waits for music
  let clock = 1000; t.mock.method(performance, 'now', () => clock);
  const model = await loadCharacter(), stage = new THREE.Group(), scene = new THREE.Scene(); stage.add(model); scene.add(stage); scene.updateMatrixWorld(true);
  const coach = { model, stage, rest: captureRest(model) }, pose = prepareStandingCoach(model), camera = new THREE.PerspectiveCamera(40, .46, .1, 60), controls = { target: new THREE.Vector3(), update() {} }, stageCamera = createStageCamera({ camera, controls });
  const player = createShowPlayer({ document, scene, camera, controls, stageCamera, getCoach: () => ({ ...coach, pose }), show: () => nightclub, venue: () => null, onRuntime() {}, changed() {}, sayInTurn() {} });
  const game = nightclub.live.create({ mv }); assert.equal(await player.start(() => true), true); player.frame();
  const head = new THREE.Vector3(); let bone = null; model.traverse(o => { if (o.isBone && /Head$/.test(o.name)) bone = o; });
  return { game, camera, person: stageCamera.person, go(ms) { for (let n = 0; n < ms; n += 150) { clock += Math.min(150, ms - n); player.frame(); } },
    /** How far round her the camera stands, radians from the hall's front. */
    get round() { bone.getWorldPosition(head); return Math.atan2(camera.position.x - head.x, camera.position.z - head.z); } };
}
for (const mv of [false, true]) test(`issue 3040: in the ${mv ? 'MV mode' : 'party'} a finger takes the camera to her side and no farther, whichever way the shot itself goes`, async (t) => {
  const h = await hall(t, mv); h.go(1000);
  for (const way of [1, -1]) {
    let most = 0;
    for (let i = 0; i < 60; i++) { h.person.touching = true; h.person.add({ turnDeg: way * 12 }); h.go(100); most = Math.max(most, Math.abs(h.round)); assert.ok(Math.abs(h.round) <= ROUND_HER + .02, `${(h.round / DEG).toFixed(0)}° round her`); }
    assert.ok(most > ROUND_HER - .05, 'it does go to her side'); assert.equal(Math.sign(h.round), way);
    const was = h.round; h.person.add({ turnDeg: -way * 12 }); h.go(50); assert.ok(Math.abs(h.round - was) > 8 * DEG, 'a swipe back answers at once');
  }
});
for (const mv of [false, true]) test(`issue 3040: in the ${mv ? 'MV mode' : 'party'} the next shot is its maker's again, and the next song as near as it is made`, async (t) => {
  const h = await hall(t, mv); h.go(1000);
  h.person.add({ turnDeg: 40, zoom: .7 }); h.go(50); assert.equal(Math.round(h.person.value.turnDeg), 40);
  h.go(9000); assert.equal(h.person.value.turnDeg, 0, 'the turn went with its shot'); assert.ok(h.person.value.zoom < 1, 'as near as they went, the song through');
  h.person.touching = true; h.person.add({ turnDeg: 30 }); h.go(9000); assert.notEqual(h.person.value.turnDeg, 0, 'not from under the finger'); h.person.touching = false; h.go(9000); assert.equal(h.person.value.turnDeg, 0);
  const song = h.game.song.id; h.person.add({ turnDeg: 30, upDeg: 10 }); h.game.choose(0); h.go(100); assert.notEqual(h.game.song.id, song); assert.deepEqual(h.person.value, { turnDeg: 0, upDeg: 0, zoom: 1 });
});
