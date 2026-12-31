// The coach's mouth while she speaks (issue 1347: 「需要對嘴、不一定要露牙」).
import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createMouthMotion, mouthAmount, syllables, SYLLABLES_A_SECOND } from '../src/coach/watch/mouth.js';
import { loadCharacter } from './helpers/character.js';

test('mouth: bounded, shut in silence and at punctuation, one opening a character at the voice pace', () => {
  for (let t = 0; t < 10; t += .01) { const a = mouthAmount(true, t, '大家好，我們開始。'); assert.ok(a >= 0 && a <= 1); assert.equal(mouthAmount(false, t, '大家好'), 0); }
  assert.deepEqual(syllables('好，Yoga').map(s => s.open > 0), [true, false, true]);
  const at = n => (n + .5) / SYLLABLES_A_SECOND;   // the middle of the n-th syllable
  assert.ok(mouthAmount(true, at(0), '好，好') > .3, 'open in the middle of 好');
  assert.ok(mouthAmount(true, (1 + .3) / SYLLABLES_A_SECOND, '好，好') === 0, 'shut at the comma');
  assert.ok(mouthAmount(true, 0, '好') < .01, 'each syllable starts closed');
  assert.ok(mouthAmount(true, 1.3, '') > 0, 'a line with no known words still moves');
});

test('issue 1347: Luna has a mouthOpen target that opens her jaw a little, below the lips only', async () => {
  const model = await loadCharacter(); model.updateMatrixWorld(true);
  const mouth = createMouthMotion(model); assert.equal(mouth.supported, true); assert.equal(mouth.mode, 'blendshape');
  let head; model.traverse(o => { if (o.isMesh && (!head || o.geometry.attributes.position.count > head.geometry.attributes.position.count)) head = o; });   // the head: the finest mesh (the test loads her with no materials)
  assert.ok(head?.morphTargetDictionary?.mouthOpen !== undefined, 'the head carries mouthOpen');
  const delta = head.geometry.morphAttributes.position[head.morphTargetDictionary.mouthOpen], pos = head.geometry.attributes.position;
  let most = 0, highest = -Infinity, moved = 0;
  for (let i = 0; i < delta.count; i++) { const d = Math.hypot(delta.getX(i), delta.getY(i), delta.getZ(i)); if (d > 1e-4) { moved++; most = Math.max(most, d); highest = Math.max(highest, pos.getY(i)); } assert.ok(delta.getY(i) < .001, 'the jaw goes down (under the chin, turned back, it may rise a hair)'); }
  assert.ok(moved > 500, `the jaw moves (${moved} points)`); assert.ok(most > .005 && most < .012, `by 5 to 12 mm (${most})`);
  let nose = -Infinity, noseY = 0; for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getX(i)) < .004 && pos.getZ(i) > nose) { nose = pos.getZ(i); noseY = pos.getY(i); }
  assert.ok(highest < noseY - .02, 'nothing at the nose or above moves');
  mouth.setAmount(.5); assert.equal(head.morphTargetInfluences[head.morphTargetDictionary.mouthOpen], .5); assert.equal(mouth.amount, .5);
  mouth.setAmount(NaN); assert.equal(head.morphTargetInfluences[head.morphTargetDictionary.mouthOpen], 0);
});

test('a coach with no mouth target keeps working', () => {
  const mouth = createMouthMotion(new THREE.Group()); assert.equal(mouth.supported, false); assert.doesNotThrow(() => mouth.setAmount(1));
});

// Issue 1347 (desktop release test, 2026-12-20: 13 frames spoken, mouth open 0): the frame loop moved her mouth only when the
// 'voice' part was not paused, and any pause pauses it while her lines still play. Her mouth follows her voice alone.
test('issue 1347: the frame loop moves her mouth whatever is paused', () => {
  const app = readFileSync('src/app.js', 'utf8');
  assert.doesNotMatch(app, /isPaused\('voice'\)\) voicePanel\?\.update/);
  // ... and before the menu's early return (desktop release test on 0.19.61: 49 frames spoken, mouth open 0, the menu open);
  // with the menu open the held picture is drawn again when her mouth moves.
  const update = app.indexOf('voicePanel?.update(now)'), menu = app.indexOf("if (pause.reasons.includes('menu'))");
  assert.ok(update > 0 && update < menu, 'her mouth is updated before the menu branch returns');
  assert.match(app, /voicePanel\?\.update\(now\); if \(\(voicePanel\?\.mouth\?\.amount \?\? 0\) !== was\) picture\.wiped\(\);/);
});

// Bind-pose coordinates (metres). Sample the chin below the mouth, so a moving
// lip or a dark inner surface alone cannot pass as a moving jaw.
for (const { id, chin, front, nose, neck, minDrop, maxDrop } of [
  { id: 'man', chin: [1.606, 1.620], front: .13, nose: 1.655, neck: 1.593, minDrop: .005, maxDrop: .012 },
  { id: 'orange', chin: [1.17, 1.20], front: .17, nose: 1.245 /* the corners go up to 1.239, the nose begins at 1.252 */, neck: 1.141, minDrop: .015, maxDrop: .035 },
]) test(`issue 2223: ${id} speaks with the jaw, keeps the nose still and returns to rest`, async () => {
  const model = await loadCharacter(`public/coaches/${id}.glb`);
  model.updateMatrixWorld(true);
  const mouth = createMouthMotion(model);
  assert.equal(mouth.supported, true);
  const targets = [], samples = [];
  model.traverse(mesh => {
    const index = mesh.morphTargetDictionary?.mouthOpen;
    if (index === undefined) return;
    assert.equal(mesh.morphTargetInfluences[index], 0);
    targets.push({ mesh, index });
    const pos = mesh.geometry.attributes.position, delta = mesh.geometry.morphAttributes.position[index];
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y >= nose || y <= neck) {
        assert.equal(Math.hypot(delta.getX(i), delta.getY(i), delta.getZ(i)), 0, `${mesh.name} vertex ${i}`);
      }
      if (y > chin[0] && y < chin[1] && Math.abs(pos.getX(i)) < .018 && pos.getZ(i) > front) {
        samples.push({ mesh, i, rest: mesh.getVertexPosition(i, new THREE.Vector3()) });
      }
    }
  });
  assert.ok(samples.length > 0, 'found the chin');
  function drop(amount) {
    mouth.setAmount(amount);
    for (const { mesh, index } of targets) assert.equal(mesh.morphTargetInfluences[index], amount);
    return Math.max(...samples.map(({ mesh, i, rest }) => {
      const point = mesh.getVertexPosition(i, new THREE.Vector3());
      if (!amount) assert.deepEqual(point, rest);
      return rest.y - point.y;
    }));
  }
  const full = drop(1);
  assert.ok(full >= minDrop && full <= maxDrop, `chin drops ${1000 * full} mm`);
  assert.ok(Math.abs(drop(.5) - full / 2) < 1e-6);
  assert.equal(drop(0), 0);
});

test('issue 2230: Luna speaks with a smaller smile and still closes smoothly after speech', async () => {
  const model = await loadCharacter(), mouth = createMouthMotion(model);
  // Two rows of 101 paired vertices on Luna's inner lip rims, in bind space.
  const lips = model.getObjectByName('base_15');
  assert.ok(lips);
  function opening() {
    const vertex = i => THREE.Mesh.prototype.getVertexPosition.call(lips, i, new THREE.Vector3());
    const pairs = Array.from({ length: 101 }, (_, i) => [vertex(1010 + i), vertex(1111 + i)]);
    const gaps = pairs.map(([a, b]) => (a.y - b.y) * 1000);
    const xs = pairs.filter((_, i) => gaps[i] > .5).map(([a, b]) => (a.x + b.x) * 500);
    return { gap: Math.max(...gaps), width: Math.max(...xs) - Math.min(...xs) };
  }
  const peak = 1.5 / SYLLABLES_A_SECOND;
  mouth.setSpeech(false, 0, '', 0);
  assert.ok(opening().gap < .01);
  mouth.setSpeech(true, 0, '好好，', .01);
  assert.ok(mouth.closed > .9);
  mouth.setSpeech(true, peak, '好好，', peak + .01);
  assert.equal(mouth.amount, .45);
  const spoken = opening();
  assert.ok(spoken.gap > 4.7 && spoken.gap < 5.2, JSON.stringify(spoken));
  assert.ok(spoken.width > 38.5 && spoken.width < 41.5, JSON.stringify(spoken));   // narrower as it opens (tests/lip-loop.test.js)
  mouth.setSpeech(true, 2.3 / SYLLABLES_A_SECOND, '好好，', .51);
  assert.equal(mouth.amount, 0);
  assert.ok(opening().gap > 0 && opening().gap < spoken.gap);
  mouth.setSpeech(false, 0, '', .8);
  assert.equal(mouth.closed, 1);
  assert.ok(opening().gap < .01);
  model.userData.asset = 'uploaded-glb';
  const uploaded = createMouthMotion(model);
  uploaded.setSpeech(false, 0, '', 0);
  uploaded.setSpeech(true, peak, '好好，', peak);
  assert.equal(uploaded.closed, 0);
  const full = opening(); assert.ok(full.gap > 11 && full.width > 54.5, JSON.stringify(full));
});
test('issue 2473: at a comma Luna\'s lips meet, with no row of teeth between them; between two syllables they do not, and nothing jumps', async () => {
  const model = await loadCharacter(), mouth = createMouthMotion(model), words = '吸氣，慢慢回正，', at = {};
  let before = 1; mouth.setSpeech(false, 0, '', 0);
  for (let frame = 1; frame <= 110; frame++) { const t = frame / 60; mouth.setSpeech(true, t, words, t); assert.ok(Math.abs(mouth.closed - before) < .1, `${t}`); before = mouth.closed; at[frame] = mouth.closed; }
  const frame = (syllable) => Math.round(syllable / SYLLABLES_A_SECOND * 60);
  assert.ok(at[frame(1)] < .85, 'between 吸 and 氣'); assert.equal(at[frame(2.5)], 1, 'at the comma'); assert.ok(at[frame(3.1)] < .9, 'and on with 慢');
});

// The person, 2026-12-26: 「把我们阿橘的设定就是搞笑的可爱风」, and its eyes are not cut off at the top.
test('issue 2488: 阿橘: nothing covers its round eyes from the front, and the corners of its mouth go up', async () => {
  const model = await loadCharacter('public/coaches/orange.glb'), at = new THREE.Vector3(), body = [], line = [];
  model.updateMatrixWorld(true);
  const eyes = ['Eyes-left', 'Eyes-right'].map(name => new THREE.Box3().setFromBufferAttribute(model.getObjectByName(name).geometry.attributes.position));
  model.traverse(mesh => {
    const { position, color } = mesh.geometry?.attributes || {};
    if (!position || mesh.morphTargetDictionary?.mouthOpen === undefined) return;
    for (let i = 0; i < position.count; i++) (color ? line : body).push(at.fromBufferAttribute(position, i).clone()); // coloured: the inside of the mouth, folded onto its line at rest
  });
  for (const box of eyes) {
    const mid = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).x / 2;
    assert.equal(body.filter(p => p.z > mid.z + .5 * r && Math.hypot(p.x - mid.x, p.y - mid.y) < .75 * r).length, 0, 'fur before the eye');
  }
  const lowest = Math.min(...line.map(p => p.y));
  for (const side of [1, -1]) { const corner = line.reduce((a, p) => (p.x * side > a.x * side ? p : a)); assert.ok(corner.y > lowest + .008, `corner ${1000 * (corner.y - lowest)} mm above the lowest point`); }
});

test('issue 2230: Luna speech peaks at .45 normally and .60 on the syllable before an exclamation', async () => {
  const model = await loadCharacter();
  const mouth = createMouthMotion(model);
  const peak = i => (i + .5) / SYLLABLES_A_SECOND;
  for (const text of ['很好！', '很好!']) {
    mouth.setSpeech(true, peak(0), text, 0);
    assert.equal(mouth.amount, .45);
    mouth.setSpeech(true, peak(1), text, .3);
    assert.equal(mouth.amount, .6);
    mouth.setSpeech(true, peak(2), text, .6);
    assert.equal(mouth.amount, 0);
  }
  for (let i = 0; i < 180; i++) {
    mouth.setSpeech(true, i / 60, '跟我一起，慢慢吸氣！', 1 + i / 60);
    assert.ok(mouth.amount >= 0 && mouth.amount <= .6);
  }
  mouth.setSpeech(true, peak(0), '', 5);
  assert.equal(mouth.amount, .45);
  mouth.setSpeech(false, 0, '', 6);
  assert.equal(mouth.amount, 0);
  assert.equal(mouth.closed, 1);
  model.userData.asset = 'uploaded-glb';
  const uploaded = createMouthMotion(model);
  uploaded.setSpeech(true, peak(1), '很好！', 0);
  assert.equal(uploaded.amount, mouthAmount(true, peak(1), '很好！'));
});
