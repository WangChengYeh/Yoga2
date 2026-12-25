// Classic worker: the SDK's WASM loader may use importScripts. Only local
// ImageBitmaps cross this boundary; frames never leave the browser.
let processor, light;
/** How bright the picture is, 0 to 255; null when it cannot be read. */
function brightnessOf(bitmap) {
  try {
    light ||= new OffscreenCanvas(16, 16).getContext('2d', { willReadFrequently: true });
    light.drawImage(bitmap, 0, 0, 16, 16);
    const pixels = light.getImageData(0, 0, 16, 16).data;
    let sum = 0; for (let i = 0; i < pixels.length; i += 4) sum += .2126 * pixels[i] + .7152 * pixels[i + 1] + .0722 * pixels[i + 2];
    return sum / 256;
  } catch { return null; }
}
self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'init') {
      const { createDetector, createFaceDetector } = await import('./pose-core.js?v=0.20.61');
      const { createFrameProcessor } = await import('./pose-frame.js?v=0.20.61');
      const face = data.config.faceModelUrl ? await createFaceDetector(data.config).catch(() => null) : null;
      processor = createFrameProcessor({detector:await createDetector(data.config),face,onStage:stage=>self.postMessage({type:'pose-stage',stage,resources:processor?.diagnostics})});
      self.postMessage({ id: data.id, ready: true });
    } else if (data.type === 'frame') {
      const result = await processor.detect(data.bitmap, data.timestamp, { face: data.face !== false, pose: data.pose !== false });
      self.postMessage({ id: data.id, ...result,brightness:data.pose !== false ? brightnessOf(data.bitmap) : null,resources:processor.diagnostics });
    }
  } catch (error) { self.postMessage({ id: data.id, error: String(error?.message || error) }); }
  finally { data.bitmap?.close(); }
};
