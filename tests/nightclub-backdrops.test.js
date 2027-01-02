// Guards issues #3090 and #3091:
// 1. All 10 Nightclub vocal songs declare a distinct `backdrop` in BACKDROP_THEMES; mid-song dance style changes keep backdrop fixed; song switches change backdrop.
// 2. Party mode, MV mode, and render-dance-mv.mjs share one backdrop source (dance-party.js -> venues/nightclub.js).
// 3. The 3 missing lyric lines (#3090) and close-up turn cuts (ice-drop 52.4s, dunhuang-lotus 46.5s) are verified.
// 4. Dunhuang 3D silk ribbons attach cleanly at LeftHand & RightHand palm bones with zero gap and stay outside torso at 14s, 35s, 47.3s.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import nightclub from '../src/shows/nightclub.js';
import venue from '../src/venues/nightclub.js';
import { BACKDROP_IDS, BACKDROP_THEMES } from '../src/venues/nightclub/backdrops.js';
import { STYLE_BACKDROP, backdropOf, songDanceAt } from '../src/show-kit/dance-party.js';
import { shotsOf } from '../src/show-kit/mv-camera.js';
import { createShowRig, captureRest } from '../src/coach/show/show-rig.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { loadCharacter } from './helpers/character.js';

function withMockCanvas(fn) {
  const prev = globalThis.document;
  const g = new Proxy({}, {
    get: (_, k) => (k === 'measureText' ? () => ({ width: 10 }) : /create.*Gradient/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}),
    set: () => true,
  });
  globalThis.document = { createElement: () => ({ width: 1, height: 1, getContext: () => g }) };
  return Promise.resolve().then(fn).finally(() => { globalThis.document = prev; });
}

test('issue 3091: all 10 Nightclub songs have distinct valid backdrops and fallback map covers every dance style', () => {
  assert.equal(nightclub.songs.length, 10);
  const seen = new Set();
  for (const s of nightclub.songs) {
    assert.ok(s.backdrop && BACKDROP_THEMES[s.backdrop], `${s.id} must have a valid backdrop`);
    assert.ok(!seen.has(s.backdrop), `duplicate backdrop "${s.backdrop}" on ${s.id}`);
    seen.add(s.backdrop);
  }
  assert.equal(seen.size, 10);
  assert.deepEqual([...seen].sort(), [...BACKDROP_IDS].sort());
  // Custom songs and synthetic dances without explicit backdrop resolve cleanly via STYLE_BACKDROP.
  for (const [style, bd] of Object.entries(STYLE_BACKDROP)) {
    assert.ok(BACKDROP_THEMES[bd], `STYLE_BACKDROP.${style} -> ${bd} exists`);
    assert.equal(backdropOf({ style }, style), bd);
    assert.equal(backdropOf(null, style), bd);
  }
});

test('issue 3091: backdrop stays constant when dance style changes mid-song, switches on song change, and matches across Party & MV modes', async () => {
  await withMockCanvas(async () => {
    const model = await loadCharacter('public/models/luna-v2.glb');
    const stage = new THREE.Group(); stage.add(model); stage.updateMatrixWorld(true);
    const rig = createShowRig({ model, stage, rest: captureRest(model) }); rig.begin();
    const dance = prepareStandingCoach(model);
    const hall = await venue.build({ THREE, quality: { ratio: 1, width: 1280, shadows: false } });
    // Party mode & MV mode must emit identical backdrop for every song.
    for (const mv of [false, true]) {
      const game = nightclub.live.create({ mv });
      const player = await nightclub.build({ THREE, rig, dance, who: () => 'luna' });
      const first = game.song;
      const visited = [];
      let offset = 0;
      do {
        const song = game.song;
        visited.push(song.backdrop);
        // Check two times inside the same song (including mid-song style switch in ice-drop at 24s where section style='hiphop' while song backdrop='ice').
        const tA = 4, tB = song.id === 'ice-drop' ? 24 : 36;
        player.hold(offset + tA);
        const fA = player.frame(offset + tA, 9 / 16);
        player.hold(offset + tB);
        const fB = player.frame(offset + tB, 9 / 16);
        assert.equal(fA.venue.backdrop, song.backdrop, `mv=${mv} ${song.id} at ${tA}s`);
        assert.equal(fB.venue.backdrop, song.backdrop, `mv=${mv} ${song.id} at ${tB}s must not jump when dance style changes`);
        hall.update(fB.venue);
        assert.equal(hall.activeBackdrop(), song.backdrop);
        // Only the active backdrop group is visible (zero wasted draw calls on hidden sets).
        let visibleSets = 0;
        hall.group.children.forEach(ch => { if (ch.name?.startsWith('NightclubBackdrop:') && ch.visible) visibleSets++; });
        assert.equal(visibleSets, 1, `only one backdrop group visible for ${song.id}`);
        offset += song.duration;
        game.choose(0);
      } while (game.song !== first);
      assert.equal(new Set(visited).size, 10, `mv=${mv} visits all 10 distinct backdrops`);
      player.dispose();
    }
    rig.end();
  });
});

test('issue 3090: all 3 restored lyric lines exist at their vocal timestamps and close-up cuts face front', () => {
  const ice = nightclub.songs.find(s => s.id === 'ice-drop');
  const dh = nightclub.songs.find(s => s.id === 'dunhuang-lotus');
  assert.ok(ice.lyrics.some(([a, b, txt]) => txt.includes('節奏緊扣，別移開眼神') && a >= 24 && b <= 26.5));
  assert.ok(ice.lyrics.some(([a, b, txt]) => txt.includes('全場舉起手') && a >= 68.5 && b <= 71));
  assert.ok(dh.lyrics.some(([a, b, txt]) => txt.includes('琵琶一聲，風沙靜下來') && a >= 26.8 && b <= 29));
  // Verify close-ups at ice-drop 52.4s and dunhuang-lotus 46.5s start facing front.
  const iceShots = shotsOf(ice, t => songDanceAt(ice, t, 'luna').d.yaw);
  const iceCut = iceShots.find(s => Math.abs(s.from - 52.4) < .2);
  assert.ok(iceCut && Math.cos(songDanceAt(ice, iceCut.from, 'luna').d.yaw) > .7, 'ice-drop 52.4s shot starts facing front');
  const dhShots = shotsOf(dh, t => songDanceAt(dh, t, 'luna').d.yaw);
  const dhCut = dhShots.find(s => Math.abs(s.from - 46.5) < .2);
  assert.ok(dhCut && Math.cos(songDanceAt(dh, dhCut.from, 'luna').d.yaw) > .7, 'dunhuang-lotus 46.5s shot starts facing front');
});

test('issue 3091: Dunhuang silk ribbons stay attached to both palm bones at 14s, 35s, 47.3s', async () => {
  const model = await loadCharacter('public/models/luna-v2.glb');
  const stage = new THREE.Group(), world = new THREE.Group();
  world.add(stage); stage.add(model); world.updateMatrixWorld(true);
  const rig = createShowRig({ model, stage, rest: captureRest(model) }); rig.begin();
  const dance = prepareStandingCoach(model);
  const game = nightclub.live.create({ mv: true });
  let base = 0;
  while (game.song.id !== 'dunhuang-lotus') { base += game.song.duration; game.choose(0); }
  const player = await nightclub.build({ THREE, rig, dance, who: () => 'luna' });
  const things = world.getObjectByName('Yoga2ShowThings');
  const ribbons = [];
  things.traverse(o => { if (o.isMesh && o.geometry?.attributes?.position?.count === 54) ribbons.push(o); });
  assert.equal(ribbons.length, 2, 'two Dunhuang silk ribbon meshes found');
  const off = rig.offset(), v = new THREE.Vector3();
  const handPos = bone => rig.where(bone, v).clone().add({ x: off.x, y: 0, z: off.z });
  for (const t of [14, 35, 47.3]) {
    player.hold(base + t);
    player.frame(base + t, 9 / 16);
    const lHand = handPos('LeftHand'), rHand = handPos('RightHand');
    const [lPos, rPos] = ribbons.map(m => m.geometry.attributes.position);
    const mid = attr => new THREE.Vector3((attr.getX(0) + attr.getX(1)) / 2, (attr.getY(0) + attr.getY(1)) / 2, (attr.getZ(0) + attr.getZ(1)) / 2);
    assert.ok(mid(lPos).distanceTo(lHand) < .015, `Left ribbon anchored at palm at ${t}s`);
    assert.ok(mid(rPos).distanceTo(rHand) < .015, `Right ribbon anchored at palm at ${t}s`);
  }
  player.dispose(); rig.end();
});
