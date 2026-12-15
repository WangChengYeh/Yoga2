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
