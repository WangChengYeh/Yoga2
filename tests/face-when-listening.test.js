// #1592 「臉部模型每一格都跑」: the face model reads the mouth only while the microphone listens.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createFrameProcessor } from '../src/coach/watch/pose-frame.js';

test('the frame processor runs the face model only when asked for the mouth', async () => {
  let faceRuns = 0;
  const detector = { detectForVideo: () => ({ landmarks: [], worldLandmarks: [], close() {} }), close() {} };
  const face = { detectForVideo: () => { faceRuns++; return { faceBlendshapes: [] }; }, close() {} };
  const p = createFrameProcessor({ detector, face, now: () => 0 });
  const off = await p.detect({}, 1, { face: false }); assert.equal(faceRuns, 0); assert.equal(off.jawOpen, null); assert.equal(off.timings.faceMs, undefined);
  await p.detect({}, 2, { face: true }); assert.equal(faceRuns, 1);
  await p.detect({}, 3); assert.equal(faceRuns, 2, 'asked for by default (older callers)');
});

test('the wish goes from the app (microphone wanted) through the camera session and the worker', () => {
  const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  assert.match(read('src/app.js'), /setupPosePanel\(\{mouthWanted:\(\)=>Boolean\(voicePanel\?\.mediaStatus\?\.wanted\)/);
  assert.match(read('src/coach/watch/pose-panel.js'), /createSession\(\{wantFace:mouthWanted,/);
  assert.match(read('src/devices/body-camera/session.js'), /this\.engine\.detect\(this\.video, stamp, \{ face: Boolean\(this\.wantFace\(\)\) \}\)/);
  assert.match(read('src/coach/watch/pose-engine.js'), /type:'frame',bitmap,timestamp,face\}/);
  assert.match(read('src/coach/watch/pose-worker.js'), /face: data\.face !== false/);
});

// #1591: the scene is walked again only when three's counts change.
test('webglMemory reuses the last walk while nothing was added or removed', async () => {
  const { webglMemory } = await import('../src/devices/gpu/memory.js');
  let walks = 0;
  const scene = { children: [1], traverse() { walks++; } };
  const renderer = { info: { memory: { geometries: 1, textures: 1 }, programs: [1] }, getRenderTarget: () => null };
  webglMemory(renderer, scene); const again = webglMemory(renderer, scene); assert.equal(walks, 1); assert.equal(again.reused, true);
  renderer.info.memory.textures = 2; webglMemory(renderer, scene); assert.equal(walks, 2, 'a new texture: walked again');
  webglMemory(renderer, scene, { fresh: true }); assert.equal(walks, 3, 'a report walks anyway');
});
