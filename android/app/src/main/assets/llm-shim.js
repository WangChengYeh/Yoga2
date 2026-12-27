// Page side of the native AI (NativeLLM.kt): window.__yoga2NativeLLM for src/devices/ai/native.js.
// Requests go to the app as JSON (Yoga2LLMNative.post); answers come back through window.__yoga2LLM.receive.
// Each request travels under its own number (the transport id). A generation also has the page's id
// (native.js: the one it cancels by): the two are kept side by side here, so cancel(page id) reaches the
// app as the transport id it is running under, and is forgotten when that request ends (issue 684: the
// page's id went to the app, matched nothing, and could mark a later request with that number cancelled).
(() => {
  const native = window.Yoga2LLMNative;
  if (!native) return;
  // From anywhere, not from 1: a page that comes after one that went (its process ended, a reload) must not take the old page's answers for its own.
  let next = 1 + Math.floor(Math.random() * 1e9); const waiting = new Map(), running = new Map();   // running: page id → transport id
  const call = (cmd, body = {}, onProgress = null, asked = null) => new Promise((resolve, reject) => {
    const id = next++; waiting.set(id, { resolve, reject, onProgress, asked });
    if (asked != null) running.set(asked, id);
    // english: the page is in English (src/devices/language): the app's own words outside the page, and which language the system's AI must know.
    native.post(JSON.stringify({ ...body, cmd, id, ...(globalThis.document?.documentElement?.lang === 'en' ? { english: true } : {}) }));
  });
  window.__yoga2LLM = {
    receive(message) {
      if (typeof message === 'string') message = JSON.parse(message); // the app sends a quoted JSON string
      const w = waiting.get(message.id); if (!w) return;
      if (message.type === 'progress') { try { w.onProgress?.(message.progress, message.text); } catch { /* display only */ } return; }
      waiting.delete(message.id);
      if (w.asked != null && running.get(w.asked) === message.id) running.delete(w.asked);
      // bytes: the download a MODEL_NEEDS_OK asks the person for (#1661, the page's 「允許下載 AI 模型」 button shows it).
      if (message.type === 'error') w.reject(Object.assign(new Error(message.message || message.code), { code: message.code }, message.bytes ? { bytes: Number(message.bytes) } : {}));
      else w.resolve(message.data);
    },
  };
  window.__yoga2NativeLLM = {
    probe: () => call('probe'),
    // allowDownload: the person pressed the page's 「允許下載 AI 模型」 (#1661); without it the app downloads nothing.
    load: ({ contextWindow, candidates, allowDownload = false }, onProgress) => call('load', { contextWindow, candidates, allowDownload: Boolean(allowDownload) }, onProgress),
    // A model file already on the device (「從本機檔案載入」): the app's own file picker, checked against the candidate.
    // Only where the app has one (it says so: __yoga2LLMPicks): the others ignored 'pick', and the AI waited three minutes for nothing.
    ...(window.__yoga2LLMPicks ? { pickFile: (candidate, onProgress) => call('pick', { candidate }, onProgress) } : {}),
    generate: request => call('generate', request, null, request?.id ?? null),
    // Only a generation still running is cancelled; one that ended (or never was) is left alone.
    // The AI is shut off: the app lets go of the model (issue 1189). After a load still under way, in the app's order.
    unload: () => native.post(JSON.stringify({ cmd: 'unload', id: 0 })),
    // 「重試 AI 教練」: the app forgets which models failed, and tries them again at the next load.
    forget: () => native.post(JSON.stringify({ cmd: 'forget', id: 0 })),
    cancel: asked => { const target = running.get(asked); if (target != null) native.post(JSON.stringify({ cmd: 'cancel', target })); },
  };
})();
