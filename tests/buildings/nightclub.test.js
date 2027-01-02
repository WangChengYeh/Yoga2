// 夜總會: 6 original vocal hits + 12 synthetic dances in a 10-minute nonstop DJ dance party.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createShowRig, captureRest } from '../../src/coach/show/show-rig.js';
import { loadCharacter } from '../helpers/character.js';
import { prepareStandingCoach } from '../../src/coach/lesson/rig.js';
import show from '../../src/shows/nightclub.js';

test('夜總會: plays 6 vocal hits via sound.play with karaoke captions, switches to synthetic cheer setlists, and finishes 10-min run cleanly', async () => {
  assert.equal(show.id, 'nightclub');
  assert.equal(show.venue, 'nightclub');
  assert.equal(show.seconds, 600);
  assert.ok(show.interactive && show.live?.create, 'uses live DJ mode');

  const model = await loadCharacter();
  const stage = new THREE.Group();
  const world = new THREE.Group();
  stage.add(model);
  world.add(stage);
  world.updateMatrixWorld(true);

  const rig = createShowRig({ model, stage, rest: captureRest(model) });
  rig.begin();
  const dance = prepareStandingCoach(model);

  const soundCalls = [];
  const prepared = [];
  const sound = {
    prepare(src) { prepared.push(src); return Promise.resolve(null); },
    play(src, opts) {
      const handle = { src, opts, paused: false, disposed: false, pause() { this.paused = true; }, play() { this.paused = false; }, removeAttribute() { this.disposed = true; }, load() {} };
      soundCalls.push(handle);
      return handle;
    },
  };
  const cheerCalls = [];
  const cheer = {
    playing: null,
    prime() {},
    start(style, seconds, opts) { this.playing = style; cheerCalls.push({ style, seconds, from: opts?.from || 0 }); },
    stop() { this.playing = null; },
    suspend() {},
    resume() {},
  };

  let lessonAsked = 0;
  const game = show.live.create({ seed: 1, tour: false, lesson: () => { lessonAsked++; } });
  const player = await show.build({ THREE, rig, dance, who: () => 'luna', cheer, sound, assetUrl: f => `./shows/nightclub/${f}` });
  assert.equal(prepared[0], './shows/nightclub/neon-heartbeat.mp3', 'pre-warms first vocal track on build');

  // Walk through first vocal hit (霓虹心跳) into chorus karaoke lyric and freeze beat
  const f0 = player.frame(0, 9 / 19);
  assert.ok(f0.camera.pos.every(Number.isFinite));
  assert.equal(soundCalls.length, 1);
  assert.equal(soundCalls[0].src, './shows/nightclub/neon-heartbeat.mp3');
  for (let s = .25; s <= 35; s += .25) game.step(s, false);
  const fChorus = player.frame(35.2, 9 / 19);
  assert.match(fChorus.caption, /霓虹心跳 · 左一步，右一步，心跳碰碰碰/);
  assert.match(game.view().ask, /原創舞曲 · 霓虹心跳/);

  // Advance across all 12 vocal hits via "下一首舞" (option 0)
  const seenFiles = new Set([soundCalls[0].src]);
  let clock = 35.4;
  for (let k = 0; k < 11; k++) {
    assert.equal(game.choose(0), true);
    clock += .2;
    player.frame(clock, 9 / 19);
    seenFiles.add(soundCalls.at(-1).src);
  }
  assert.equal(seenFiles.size, 12, 'all 12 vocal MP3s played');
  assert.ok(seenFiles.has('./shows/nightclub/sugar-wink.mp3'));
  assert.ok(seenFiles.has('./shows/nightclub/moonlight-blossom.mp3'));
  assert.ok(seenFiles.has('./shows/nightclub/street-crown.mp3'));
  assert.ok(seenFiles.has('./shows/nightclub/disco-flash.mp3'));
  assert.ok(seenFiles.has('./shows/nightclub/tropic-sway.mp3'));
  assert.ok(seenFiles.has('./shows/nightclub/city-flow.mp3'));
  assert.ok(seenFiles.has('./shows/nightclub/neon-groove.mp3'));
  assert.ok(seenFiles.has('./shows/nightclub/ice-drop.mp3'));
  assert.ok(seenFiles.has('./shows/nightclub/dunhuang-lotus.mp3'));
  assert.ok(seenFiles.has('./shows/nightclub/captain-alert.mp3'));
  assert.ok(seenFiles.has('./shows/nightclub/ocean-of-stars.mp3'));

  // Switch setlist (option 1) -> synthetic 天后六舞 via cheer.js (stops vocal handle cleanly)
  const lastVocal = soundCalls.at(-1);
  assert.equal(game.choose(1), true);
  clock += .2;
  player.frame(clock, 9 / 19);
  assert.equal(lastVocal.disposed, true, 'old vocal audio handle disposed when switching to synthetic setlist');
  assert.ok(cheerCalls.length >= 1 && cheerCalls.every(c => c.seconds === 24), 'synthetic tracks bounded to 24 s');

  // Switch to yoga lesson (option 2) and return
  assert.equal(game.choose(2), true);
  assert.equal(lessonAsked, 1);
  game.backFromLesson();
  assert.equal(game.phase, 'play');

  // Run out full 10-minute session
  for (let step = 0; step < 3000 && !game.ended; step++) {
    clock += .25;
    game.step(clock, false);
  }
  player.frame(clock + .2, 9 / 19);
  assert.equal(game.ended, true, 'reaches end cleanly after 10 minutes');
  assert.equal(game.view().ended, true);

  // Tour mode caps cleanly at 10 s
  const tourGame = show.live.create({ seed: 1, tour: true });
  for (let s = 0; s <= 11; s += .25) tourGame.step(s, false);
  player.frame(11.2, 9 / 19);
  assert.equal(tourGame.ended, true, 'tour mode auto-ends cleanly after 10 s');

  // Smoothness check across section transitions, beat-drop freezes & song-to-song swap on real Luna skeleton (30 fps)
  const watch = ['LeftHand', 'RightHand', 'LeftFoot', 'RightFoot', 'Head', 'Hips'];
  const prevPos = {};
  for (const [from, to] of [[7.9, 8.9], [29.8, 32.1], [53.0, 54.0], [63.1, 64.9], [81.9, 85.1]]) {
    let first = true;
    for (let s = from; s <= to; s += 1 / 30) {
      player.hold(s);
      player.frame(s, 9 / 19);
      for (const bone of watch) {
        const p = rig.where(bone, new THREE.Vector3());
        if (!first) assert.ok(p.distanceTo(prevPos[bone]) < .45, `${bone} jumped ${(p.distanceTo(prevPos[bone]) * 100).toFixed(1)} cm at ${s.toFixed(2)}s`);
        prevPos[bone] = p;
      }
      first = false;
    }
  }
  player.hold(null);

  player.dispose();
  rig.end();
  assert.equal(cheer.playing, null);
  assert.equal(world.children.length, 1, 'no stray show objects left on stage');
});

test('issue 2983: English mode starts Nightclub and MV mode with both original English hits (City Flow and Neon Groove)', async t => {
  const { learn } = await import('../../src/devices/language/index.js');
  const { shotsOf } = await import('../../src/show-kit/mv-camera.js');
  learn({ '夜總會': 'Nightclub' });
  t.after(() => learn(null));

  const g = show.live.create({ mv: true });
  assert.equal(g.song.id, 'city-flow');
  assert.equal(g.song.title, 'City Flow');
  const first = g.song;
  assert.equal(g.choose(0), true);
  assert.equal(g.song.id, 'neon-groove');
  assert.equal(g.song.title, 'Neon Groove');
  const second = g.song;
  assert.equal(g.choose(0), true);
  assert.equal(g.song.id, 'ocean-of-stars');
  assert.equal(g.song.title, 'Ocean of Stars');
  const third = g.song;
  assert.equal(g.choose(0), true);
  assert.equal(g.song.id, 'neon-heartbeat', 'unified playlist continues into Mandarin hits after English hits');

  for (const s of [first, second, third]) {
    const shots = shotsOf(s);
    assert.equal(shots.at(-1).to, s.duration, `${s.id} shots cover full duration`);
    for (const [a, b, line] of s.lyrics) {
      assert.ok(a < b && b <= s.duration, `${s.id} lyric bounds ${a}..${b}`);
      assert.doesNotMatch(line, /[\u3400-\u9fff]/, `${s.id} is 100% English`);
    }
  }
});
