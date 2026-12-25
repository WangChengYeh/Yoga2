import test from 'node:test';
import assert from 'node:assert/strict';
import { createDetector } from '../src/coach/watch/pose-core.js';

// A stand-in for the MediaPipe module: records what the app asks for.
const fakeVision = () => 'data:text/javascript,' + encodeURIComponent(`
  export const FilesetResolver={forVisionTasks:async root=>({root})};
  export const PoseLandmarker={createFromOptions:async(files,options)=>({files,options})};
`);

test('pose detector runs on the CPU in video mode, up to two people, with the model the app chose', async () => {
  const d = await createDetector({ moduleUrl: fakeVision(), wasmRoot: '/wasm', modelUrl: '/models/pose_landmarker_lite.task' });
  assert.equal(d.files.root, '/wasm');
  assert.deepEqual(d.options.baseOptions, { modelAssetPath: '/models/pose_landmarker_lite.task', delegate: 'CPU' });
  assert.equal(d.options.runningMode, 'VIDEO'); assert.equal(d.options.numPoses, 2); assert.equal(d.options.outputSegmentationMasks, false);
});

test('issue 2451: the pose library’s own statistics never go out, and everything else it asks for does', async () => {
  const { keepQuiet, LIBRARY_LOG } = await import('../src/coach/watch/pose-core.js'), asked = [];
  const scope = { fetch: async u => { asked.push(String(u?.url ?? u)); return 'ok'; } }; keepQuiet(scope); keepQuiet(scope);
  await assert.rejects(scope.fetch(`${LIBRARY_LOG}v1/log`, { method: 'POST' })); await assert.rejects(scope.fetch({ url: `${LIBRARY_LOG}v1/log` }));
  assert.equal(await scope.fetch('https://storage.googleapis.com/mediapipe-models/x.task'), 'ok'); assert.equal(await scope.fetch(new URL('https://a.example/x.wasm')), 'ok');
  assert.deepEqual(asked, ['https://storage.googleapis.com/mediapipe-models/x.task', 'https://a.example/x.wasm']);
  // The library as it is now names one address. Another one in a new version: read what it sends before taking it.
  const { readFileSync } = await import('node:fs'), code = readFileSync(new URL('../node_modules/@mediapipe/tasks-vision/vision_bundle.mjs', import.meta.url), 'utf8');
  assert.deepEqual([...new Set(code.match(/https?:\/\/[a-z0-9.-]+\//gi))], [LIBRARY_LOG]); assert.doesNotMatch(code, /sendBeacon|XMLHttpRequest|WebSocket/);
  const core = readFileSync(new URL('../src/coach/watch/pose-core.js', import.meta.url), 'utf8'); assert.equal(core.match(/import\(config\.moduleUrl\)/g).length, 1, 'one place loads it, quiet first');
});
