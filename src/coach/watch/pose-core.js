// Issue 2451: MediaPipe 1.3 sends its own statistics (which tool, the kind of system, how fast; no picture) to Google every minute the camera is
// watched, and has no switch for it. The app says that nothing leaves the device unasked, so its one address is refused here, in the
// one place that loads the library (a worker, or the page itself). It tries once, sees that it cannot, and stops.
export const LIBRARY_LOG = 'https://odml.pa.googleapis.com/';
export function keepQuiet(scope = globalThis) {
  if (scope.__yoga2Quiet || typeof scope.fetch !== 'function') return;
  const fetch = scope.fetch; scope.__yoga2Quiet = true;
  scope.fetch = function (what, ...rest) { return String(what?.url ?? what).startsWith(LIBRARY_LOG) ? Promise.reject(new TypeError('no statistics from the pose library')) : fetch.call(this ?? scope, what, ...rest); };
}
const library = config => { keepQuiet(); return import(config.moduleUrl); };

export async function createDetector(config) {
  const { FilesetResolver, PoseLandmarker } = await library(config);
  const files = await FilesetResolver.forVisionTasks(config.wasmRoot);
  return PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: config.modelUrl, delegate: 'CPU' },
    runningMode: 'VIDEO', numPoses: 2,
    minPoseDetectionConfidence: .6, minPosePresenceConfidence: .6, minTrackingConfidence: .6,
    outputSegmentationMasks: false,
  });
}

// The face, for the mouth only (src/mouth-activity.js): one face, its blend shapes (jawOpen). Frames never leave the browser.
export async function createFaceDetector(config) {
  const { FilesetResolver, FaceLandmarker } = await library(config);
  const files = await FilesetResolver.forVisionTasks(config.wasmRoot);
  return FaceLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: config.faceModelUrl, delegate: 'CPU' },
    runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: false,
  });
}
