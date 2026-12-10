import test from 'node:test';
import assert from 'node:assert/strict';
import { createDetector, createPortraitSegmenter } from '../src/pose-core.js';

// A stand-in for the MediaPipe module: records what the app asks for.
const fakeVision = labels => 'data:text/javascript,' + encodeURIComponent(`
  export const FilesetResolver={forVisionTasks:async root=>({root})};
  export const PoseLandmarker={createFromOptions:async(files,options)=>({files,options})};
  export const ImageSegmenter={createFromOptions:async(files,options)=>{const t={closed:false,files,options,getLabels:()=>${JSON.stringify(labels)},segmentForVideo:(...a)=>a,close(){t.closed=true;globalThis.__segClosed=true;}};globalThis.__seg=t;return t;}};`);
const ALL = ['background', 'hair', 'body-skin', 'face-skin', 'clothes', 'others'];

test('pose detector runs on the CPU in video mode, up to two people, with the model the app chose', async () => {
  const d = await createDetector({ moduleUrl: fakeVision(ALL), wasmRoot: '/wasm', modelUrl: '/models/pose_landmarker_lite.task' });
  assert.equal(d.files.root, '/wasm');
  assert.deepEqual(d.options.baseOptions, { modelAssetPath: '/models/pose_landmarker_lite.task', delegate: 'CPU' });
  assert.equal(d.options.runningMode, 'VIDEO'); assert.equal(d.options.numPoses, 2); assert.equal(d.options.outputSegmentationMasks, false);
});

test('portrait segmenter downloads its model, checks the labels and closes the task on unknown labels', async () => {
  const realFetch = globalThis.fetch; const asked = [];
  globalThis.fetch = async (url, options) => { asked.push([url, Boolean(options?.signal)]); return { ok: true, arrayBuffer: async () => new ArrayBuffer(12) }; };
  try {
    const seg = await createPortraitSegmenter({ moduleUrl: fakeVision(ALL), wasmRoot: '/wasm', segmentationModelUrl: '/models/seg.tflite' });
    assert.deepEqual(asked, [['/models/seg.tflite', true]]); assert.equal(seg.modelBytes, 12); assert.deepEqual(seg.labels, ALL);
    assert.equal(globalThis.__seg.options.baseOptions.delegate, 'CPU'); assert.equal(globalThis.__seg.options.outputConfidenceMasks, true);
    globalThis.__segClosed = false;
    await assert.rejects(createPortraitSegmenter({ moduleUrl: fakeVision(['background', 'person']), wasmRoot: '/wasm', segmentationModelUrl: '/models/seg.tflite' }), /Unknown semantic segmentation labels/);
    assert.equal(globalThis.__segClosed, true);
    globalThis.fetch = async () => ({ ok: false, status: 404 });
    await assert.rejects(createPortraitSegmenter({ moduleUrl: fakeVision(ALL), wasmRoot: '/wasm', segmentationModelUrl: '/x' }), /Portrait model download failed/);
  } finally { globalThis.fetch = realFetch; delete globalThis.__seg; delete globalThis.__segClosed; }
});
