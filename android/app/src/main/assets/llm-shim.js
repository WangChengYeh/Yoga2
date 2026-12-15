// Page side of the native AI (NativeLLM.kt): window.__yoga2NativeLLM for src/devices/ai/native.js.
// Requests go to the app as JSON (Yoga2LLMNative.post); answers come back through window.__yoga2LLM.receive.
(() => {
  const native = window.Yoga2LLMNative;
  if (!native) return;
  let next = 1; const waiting = new Map();
  const call = (cmd, body = {}, onProgress = null) => new Promise((resolve, reject) => {
    const id = next++; waiting.set(id, { resolve, reject, onProgress });
    native.post(JSON.stringify({ ...body, cmd, id }));
  });
  window.__yoga2LLM = {
    receive(message) {
      if (typeof message === 'string') message = JSON.parse(message); // the app sends a quoted JSON string
      const w = waiting.get(message.id); if (!w) return;
      if (message.type === 'progress') { try { w.onProgress?.(message.progress, message.text); } catch { /* display only */ } return; }
      waiting.delete(message.id);
      if (message.type === 'error') w.reject(Object.assign(new Error(message.message || message.code), { code: message.code }));
      else w.resolve(message.data);
    },
  };
  window.__yoga2NativeLLM = {
    probe: () => call('probe'),
    load: ({ contextWindow, candidates }, onProgress) => call('load', { contextWindow, candidates }, onProgress),
    generate: request => call('generate', request),
    cancel: target => native.post(JSON.stringify({ cmd: 'cancel', target })),
  };
})();
