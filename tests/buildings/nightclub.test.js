import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import nightclub from '../../src/shows/nightclub.js';
import { TRACK_SECONDS } from '../../src/show-kit/dance-party.js';
import { createShowRig, captureRest } from '../../src/coach/show/show-rig.js';
import { loadCharacter } from '../helpers/character.js';

test('夜總會: 10-minute nonstop DJ dance party cycles 25 x 24s tracks with bounded streaming audio and live DJ controls', async () => {
  assert.equal(nightclub.seconds, 600);
  assert.equal(nightclub.interactive, true);
  assert.ok(nightclub.live);
  assert.equal(nightclub.music, false);

  const model = await loadCharacter(), world = new THREE.Group(), stage = new THREE.Group();
  stage.add(model); world.add(stage);
  const rig = createShowRig({ model, stage, rest: captureRest(model) }); rig.begin();

  const starts = [];
  let stopped = 0, suspended = 0, resumed = 0, playingStyle = null;
  const cheer = {
    get playing() { return playingStyle; },
    prime() { return true; },
    start(style, seconds, opts) { starts.push({ style, seconds, from: opts?.from ?? 0 }); playingStyle = style; return true; },
    stop() { stopped++; playingStyle = null; },
    suspend() { suspended++; },
    resume() { resumed++; },
  };
  let lessonCalls = 0;
  const game = nightclub.live.create({ seed: 1, tour: false, lesson: () => { lessonCalls++; } });
  const danced = [];
  const player = await nightclub.build({ THREE, rig, cheer, dance: (_t, _m, motion) => danced.push(motion.dance) });

  // Simulate 10 full minutes (600 s) in 0.2 s steps: every track uses bounded 24 s streaming audio (never a 600 s buffer).
  for (let s = 0; s <= 601; s += .2) {
    const f = player.frame(s, 428 / 800);
    assert.ok(f.camera.pos.every(Number.isFinite));
    assert.ok(f.caption.includes('BPM'));
  }
  assert.equal(game.ended, true);
  assert.ok(starts.length >= 25, `expected >= 25 track switches, got ${starts.length}`);
  assert.ok(starts.every(x => x.seconds === TRACK_SECONDS), 'every cheer track is strictly capped at 24 s for flat memory');
  assert.ok(danced.length > 2000 && danced.every(d => d && d.feet?.left && d.arms?.left), 'real danceAt() frames driven throughout');

  // Pause/resume hooks cheer cleanly.
  player.pause(); assert.equal(suspended, 1);
  player.resume(); assert.equal(resumed, 1);

  // Interactive DJ controls: next track, switch setlist, yoga lesson & back, end party.
  const g2 = nightclub.live.create({ seed: 2, tour: false, lesson: () => { lessonCalls++; } });
  const v0 = g2.view(); assert.equal(v0.options.length, 4);
  const firstStyle = g2.style;
  assert.equal(g2.choose(0), true); assert.notEqual(g2.style, firstStyle);
  assert.equal(g2.choose(1), true); assert.match(g2.view().ask, /全部 12 舞/);
  assert.equal(g2.choose(2), true); assert.equal(lessonCalls, 1);
  g2.backFromLesson(); assert.equal(g2.taught, true);
  g2.drag(100, 400); assert.notEqual(g2.orbit, 0);
  g2.hurry(); assert.equal(g2.fast, true);
  assert.equal(g2.choose(3), true); assert.equal(g2.ended, true);

  // Tour mode wraps cleanly after ~10 s so automated Tours never stall for 10 minutes.
  const gTour = nightclub.live.create({ seed: 3, tour: true });
  for (let s = 0; s <= 12; s += .2) player.frame(s, 428 / 800);
  assert.equal(gTour.ended, true);

  // Dispose stops music and removes all added scene props cleanly.
  const before = world.children.length;
  player.dispose(); rig.end();
  assert.ok(stopped >= 1);
  assert.equal(world.children.length, before - 1);
});
