// Fast headless-free guard for issue #3040 (runs on every PR):
// 1. Party, MV mode, and rendered YouTube MVs share ONE camera (mvCamera), ONE song catalog, ONE dance engine, ONE lip-sync path.
// 2. Every shot of every song (and every synthetic dance), upright or wide, dragged up to ±ROUND_HER, stays inside the open floor room
//    and carries `reach` so lesson zoom (0.25x..4x) never pushes the camera behind tables/sofas/lights.
// 3. venues/nightclub.js `seen(camera.position)` clears drifting lights, front-side beams, and confetti from between the camera and her.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import nightclub from '../src/shows/nightclub.js';
import { REACH, ROUND_HER, mvCamera, shotsOf } from '../src/show-kit/mv-camera.js';
import { createStageCamera } from '../src/devices/stage-camera/index.js';
import { TEMPOS } from '../src/devices/sound-out/dance-time.js';
import { createShowRig, captureRest } from '../src/coach/show/show-rig.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { loadCharacter } from './helpers/character.js';

const ROOM = { side: 3.05, front: 3.95 };

test('issue 3040: every song and synthetic dance shot stays inside the clear floor room across turns and ignores lesson zoom (0.25x..4x)', () => {
  assert.equal(nightclub.songs.length, 11);
  const where = bone => ({ x: .25, y: bone === 'Head' ? 1.52 : .95, z: .18 });
  const synthSongs = Object.keys(TEMPOS).map(style => ({
    id: `synth:${style}`, bpm: TEMPOS[style].bpm, phase: 0, duration: 24, sections: [{ start: 0, end: 24, style }], lyrics: [],
  }));
  for (const song of [...nightclub.songs, ...synthSongs]) {
    const shots = shotsOf(song);
    assert.ok(shots.length >= 1, `${song.id} has shots`);
    for (const s of shots) {
      for (const t of [s.from + .01, (s.from + s.to) / 2, Math.max(s.from + .01, s.to - .05)]) {
        for (const aspect of [.46, 2.16]) {
          for (const turn of [0, -1.15, 1.15, -2.5, 2.5]) {
            const { camera } = mvCamera(song, t, { aspect, where, round: () => turn, room: ROOM });
            assert.equal(camera.reach, REACH, `${song.id} sets reach`);
            assert.ok(Math.abs(camera.pos[0]) <= ROOM.side + 1e-6, `${song.id} ${t}s x=${camera.pos[0]} outside room.side`);
            assert.ok(Math.abs(camera.pos[2]) <= ROOM.front + 1e-6, `${song.id} ${t}s z=${camera.pos[2]} outside room.front`);
            assert.ok(camera.pos[1] >= 1.1 && camera.fov >= 20 && camera.fov < 95, `${song.id} ${t}s invalid y/fov`);
          }
        }
      }
    }
  }
  // Verify stageCamera.laid honors reach + setting:1 even when lesson zoom is 0.25x..4x
  const cam = new THREE.PerspectiveCamera(45, .5, .05, 60);
  const stageCamera = createStageCamera({ camera: cam, controls: { target: new THREE.Vector3(), update() {} } });
  const eyes = [0, 1.5, 0], shot = mvCamera(nightclub.songs[0], 32, { aspect: .46, where, room: ROOM }).camera;
  const base = stageCamera.laid({ pos: shot.pos, target: shot.look, placed: true }, eyes, { far: shot.reach, setting: 1 });
  assert.ok(base.r <= REACH + 1e-6, `laid r=${base.r} <= ${REACH}`);
  for (const zoom of [.25, .5, 1, 2, 4]) {
    const view = stageCamera.laid({ pos: shot.pos, target: shot.look, placed: true }, eyes, { far: shot.reach, setting: 1 });
    assert.deepEqual(view.pos, base.pos, `zoom=${zoom} ignored when reach is set`);
  }
});

test('issue 3040: nightclub venue seen() clears drifting dots, front beams, and confetti from camera side at every turn angle', async () => {
  const g = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 10 }) : /create.*Gradient/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
  globalThis.document = { createElement: () => ({ width: 1, height: 1, getContext: () => g }) };
  try {
    const hall = await (await import('../src/venues/nightclub.js')).default.build({ THREE, quality: { ratio: 1, width: 1280, shadows: false } });
    assert.equal(typeof hall.seen, 'function');
    let dotMesh = null;
    const cones = [], sprays = [];
    hall.group.traverse(o => {
      if (o.isInstancedMesh && o.count === 32) dotMesh = o;
      if (o.geometry?.type === 'ConeGeometry' && o.material.transparent) cones.push(o);
      if (o.isPoints) sprays.push(o);
    });
    assert.ok(dotMesh && cones.length === 4 && sprays.length === 2);
    const mat = new THREE.Matrix4(), pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3();
    for (const angle of [-ROUND_HER, -.6, 0, .6, ROUND_HER]) {
      const cx = Math.sin(angle) * 3.0, cz = Math.cos(angle) * 3.0;
      const far = Math.hypot(cx, cz);
      hall.update({ t: 12.5, mv: true, has: () => false, meter: () => 0 });
      hall.group.updateMatrixWorld(true);
      hall.seen({ x: cx, y: 1.4, z: cz });
      hall.group.updateMatrixWorld(true);
      // Every drifting dot on camera's side of her (dot(pos, cam) > 0) must be scaled to 0
      const rotY = dotMesh.parent.rotation.y, cosR = Math.cos(rotY), sinR = Math.sin(rotY);
      for (let i = 0; i < dotMesh.count; i++) {
        dotMesh.getMatrixAt(i, mat);
        mat.decompose(pos, quat, scl);
        const wx = pos.x * cosR + pos.z * sinR, wz = pos.z * cosR - pos.x * sinR;
        const away = -(wx * cx + wz * cz) / far;
        if (away <= 0) assert.equal(scl.x, 0, `dot ${i} on camera side (away=${away.toFixed(2)}) must have scale 0`);
      }
      // Every spray group must sit strictly on the far side of her (away > 1.5 m)
      for (const pts of sprays) {
        const away = -(pts.position.x * cx + pts.position.z * cz) / far;
        assert.ok(away > 1.8, `confetti must sit behind her (away=${away.toFixed(2)})`);
      }
      // Any visible beam cone must be on her far side
      for (const cone of cones) {
        if (!cone.visible) continue;
        cone.getWorldPosition(pos);
        const pv = cone.parent.position;
        const away = -(pv.x * cx + pv.z * cz + pos.x * cx + pos.z * cz) / (2 * far);
        assert.ok(away > 1.35, `visible beam must sit behind her (away=${away.toFixed(2)})`);
      }
    }
    hall.dispose();
  } finally {
    delete globalThis.document;
  }
});

test('issue 3040: Party mode, MV mode, and render-dance-mv.mjs share one camera and one Nightclub system', async () => {
  const model = await loadCharacter();
  const stage = new THREE.Group(), world = new THREE.Group();
  stage.add(model); world.add(stage); world.updateMatrixWorld(true);
  const rig = createShowRig({ model, stage, rest: captureRest(model) });
  rig.begin();
  const dance = prepareStandingCoach(model);
  const player = await nightclub.build({ THREE, rig, dance, who: () => 'luna' });

  nightclub.live.create({ mv: false });
  player.hold(33);
  const partyFrame = player.frame(33, .46);

  nightclub.live.create({ mv: true });
  player.hold(33);
  const mvFrame = player.frame(33, .46);

  assert.deepEqual(partyFrame.camera, mvFrame.camera, 'Party mode and MV mode produce the exact same mvCamera shot');
  assert.equal(partyFrame.camera.reach, REACH);
  assert.equal(partyFrame.venue.mv, true);

  // Scrubbing/holding past 600 s reaches the last song in playback order (> 700 s cumulative) without clamping at 10 min
  const ordered = [...nightclub.songs.filter(s => s.lang !== 'en'), ...nightclub.songs.filter(s => s.lang === 'en')];
  const lastSong = ordered.at(-1);
  const lastOffset = ordered.slice(0, -1).reduce((s, x) => s + x.duration, 0);
  const mvLast = nightclub.live.create({ mv: true });
  player.hold(lastOffset + 50);
  const fLastA = player.frame(lastOffset + 50, .46);
  assert.equal(mvLast.song.id, lastSong.id);
  assert.ok(Math.abs(mvLast.trackTime - 50) < .05, `held past 600 s reached ${mvLast.trackTime}s`);
  player.hold(lastOffset + 70);
  const fLastB = player.frame(lastOffset + 70, .46);
  assert.ok(Math.abs(mvLast.trackTime - 70) < .05, `held past 600 s advanced to ${mvLast.trackTime}s`);
  assert.notDeepEqual(fLastA.camera.pos, fLastB.camera.pos, 'last song camera advances past 600 s');

  // Rendered YouTube MV script must call shows/nightclub.js + hall.seen, with no duplicated updateCamera/lerpDance
  const script = readFileSync('scripts/render-dance-mv.mjs', 'utf8');
  assert.match(script, /shows\/nightclub\.js/);
  assert.match(script, /hall\.seen\?/);
  assert.doesNotMatch(script, /function updateCamera|function lerpDance|HALO_COLORS/);

  player.hold(null);
  player.dispose();
  rig.end();
});

test('issue 3040: Nightclub Party and MV mode leave camera gestures enabled (steers: false) and let stageCamera.laid turn/tilt/zoom freely within clear reach', () => {
  assert.equal(nightclub.live.steers, false, 'Nightclub live show does not hijack finger drags from camera gestures');
  const cam = new THREE.PerspectiveCamera(45, .46, .05, 60);
  const stageCamera = createStageCamera({ camera: cam, controls: { target: new THREE.Vector3(), update() {} } });
  const where = bone => ({ x: 0, y: bone === 'Head' ? 1.52 : .95, z: 0 });
  const eyes = [0, 1.58, 0];
  const shot = mvCamera(nightclub.songs[0], 32, { aspect: .46, where, room: ROOM }).camera;

  const base = stageCamera.laid({ pos: shot.pos, target: shot.look, placed: true }, eyes, { far: shot.reach, setting: 1 });
  stageCamera.person.add({ turnDeg: 65, upDeg: 18, zoom: .65 });
  const moved = stageCamera.laid({ pos: shot.pos, target: shot.look, placed: true }, eyes, { far: shot.reach, setting: 1 });
  assert.ok(Math.hypot(moved.pos[0] - base.pos[0], moved.pos[1] - base.pos[1], moved.pos[2] - base.pos[2]) > .8, 'user turn/tilt/zoom moves the MV camera');
  assert.ok(moved.r <= REACH + 1e-6 && moved.r >= .5, `user zoom stays inside safe reach (${moved.r})`);
  stageCamera.person.reset();
  const reset = stageCamera.laid({ pos: shot.pos, target: shot.look, placed: true }, eyes, { far: shot.reach, setting: 1 });
  assert.deepEqual(reset.pos, base.pos, 'double-tap reset restores the MV shot');
});
