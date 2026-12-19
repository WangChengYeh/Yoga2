// Page side of the native AI (NativeLLM.kt): window.__yoga2NativeLLM for src/devices/ai/native.js.
// Requests go to the app as JSON (Yoga2LLMNative.post); answers come back through window.__yoga2LLM.receive.
// Each request travels under its own number (the transport id). A generation also has the page's id
// (native.js: the one it cancels by): the two are kept side by side here, so cancel(page id) reaches the
// app as the transport id it is running under, and is forgotten when that request ends (issue 684: the
// page's id went to the app, matched nothing, and could mark a later request with that number cancelled).
(() => {
  const native = window.Yoga2LLMNative;
  if (!native) return;
  let next = 1; const waiting = new Map(), running = new Map();   // running: page id → transport id
  const call = (cmd, body = {}, onProgress = null, asked = null) => new Promise((resolve, reject) => {
    const id = next++; waiting.set(id, { resolve, reject, onProgress, asked });
    if (asked != null) running.set(asked, id);
    native.post(JSON.stringify({ ...body, cmd, id }));
  });
  window.__yoga2LLM = {
    receive(message) {
      if (typeof message === 'string') message = JSON.parse(message); // the app sends a quoted JSON string
      const w = waiting.get(message.id); if (!w) return;
      if (message.type === 'progress') { try { w.onProgress?.(message.progress, message.text); } catch { /* display only */ } return; }
      waiting.delete(message.id);
      if (w.asked != null && running.get(w.asked) === message.id) running.delete(w.asked);
      if (message.type === 'error') w.reject(Object.assign(new Error(message.message || message.code), { code: message.code }));
      else w.resolve(message.data);
    },
  };
  window.__yoga2NativeLLM = {
    probe: () => call('probe'),
    load: ({ contextWindow, candidates }, onProgress) => call('load', { contextWindow, candidates }, onProgress),
    generate: request => call('generate', request, null, request?.id ?? null),
    // Only a generation still running is cancelled; one that ended (or never was) is left alone.
    // The AI is shut off: the app lets go of the model (issue 1189). After a load still under way, in the app's order.
    unload: () => native.post(JSON.stringify({ cmd: 'unload', id: 0 })),
    cancel: asked => { const target = running.get(asked); if (target != null) native.post(JSON.stringify({ cmd: 'cancel', target })); },
  };
})();
