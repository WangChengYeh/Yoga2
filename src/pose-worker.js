// Classic worker: the SDK's WASM loader may use importScripts. Only local
// ImageBitmaps cross this boundary; frames never leave the browser.
let processor;
self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'init') {
      const { createDetector } = await import('./pose-core.js?v=0.15.13');
      const { createFrameProcessor } = await import('./pose-frame.js?v=0.15.13');
      processor = createFrameProcessor({detector:await createDetector(data.config),onStage:stage=>self.postMessage({type:'pose-stage',stage,resources:processor?.diagnostics})});
      self.postMessage({ id: data.id, ready: true });
    } else if (data.type === 'frame') {
      const result = await processor.detect(data.bitmap, data.timestamp);
      self.postMessage({ id: data.id, ...result,resources:processor.diagnostics });
    }
  } catch (error) { self.postMessage({ id: data.id, error: String(error?.message || error) }); }
  finally { data.bitmap?.close(); }
};
