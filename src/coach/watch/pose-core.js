export async function createDetector(config) {
  const { FilesetResolver, PoseLandmarker } = await import(config.moduleUrl);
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
  const { FilesetResolver, FaceLandmarker } = await import(config.moduleUrl);
  const files = await FilesetResolver.forVisionTasks(config.wasmRoot);
  return FaceLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: config.faceModelUrl, delegate: 'CPU' },
    runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: false,
  });
}
