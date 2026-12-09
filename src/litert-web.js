// Gemma 4 in the browser (LiteRT-LM.js, WebGPU). Used by the AI worker when llm-choice.js
// webCandidates() puts it first; any failure falls back to WebLLM (Qwen 2.5).
// The model file (~2 GB) is kept in the Cache API, so it downloads once.
export const LITERT_SDK_URL = 'https://cdn.jsdelivr.net/npm/@litert-lm/core@0.20.1/+esm';
// Its WebAssembly files (24-38 MB, chosen by the browser's features) load from the same package.
export const LITERT_WASM_URL = 'https://cdn.jsdelivr.net/npm/@litert-lm/core@0.20.1/wasm/';
const CACHE = 'yoga2-llm-v1';

// The model as a disk-backed Blob: from the cache, or downloaded into it (size checked).
export async function cachedModel(entry, { progress = () => {}, caches = globalThis.caches, fetch = globalThis.fetch } = {}) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(entry.url);
  if (hit) { const blob = await hit.blob(); if (blob.size === entry.bytes) return blob; await cache.delete(entry.url); }
  const response = await fetch(entry.url);
  if (!response.ok || !response.body) throw Object.assign(new Error(`model download: HTTP ${response.status}`), { code: 'MODEL_DOWNLOAD' });
  let received = 0, shown = 0;
  const counted = response.body.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      received += chunk.byteLength; controller.enqueue(chunk);
      if (received - shown > 20e6) { shown = received; progress(received / entry.bytes, `下載 ${entry.label}：${Math.round(received / 1e6)} / ${Math.round(entry.bytes / 1e6)} MB`); }
    },
  }));
  await cache.put(entry.url, new Response(counted, { headers: { 'content-type': 'application/octet-stream', 'content-length': String(entry.bytes) } }));
  if (received !== entry.bytes) { await cache.delete(entry.url); throw Object.assign(new Error(`model download: ${received} of ${entry.bytes} bytes`), { code: 'MODEL_DOWNLOAD' }); }
  const stored = await cache.match(entry.url);
  return stored.blob();
}

export async function loadLitert(entry, { contextWindow, progress = () => {}, sdk = null, caches, fetch } = {}) {
  const lib = sdk || await import(/* @vite-ignore */ LITERT_SDK_URL);
  // In a module worker the library evaluates its Emscripten script with eval, so the script cannot
  // tell where it came from and would look for its .wasm next to the worker: point it at the package.
  if (!sdk) globalThis.Module = { locateFile: name => LITERT_WASM_URL + name };
  await lib.loadLiteRtLm?.(LITERT_WASM_URL);
  const model = await cachedModel(entry, { progress, caches, fetch });
  progress(1, `載入 ${entry.label}…`);
  return lib.Engine.create({ model, maxNumTokens: contextWindow });
}

// One request: the page's messages become the conversation's opening (system text and
// examples) and the last one is sent. Same limits as the WebLLM worker.
export async function litertGenerate(engine, messages, { maxTokens, temperature }) {
  const all = (messages || []).map(m => ({ role: m.role === 'assistant' ? 'assistant' : m.role === 'system' ? 'system' : 'user', content: String(m.content ?? '') }));
  const last = all.pop() || { role: 'user', content: '' };
  const conversation = await engine.createConversation({
    preface: { messages: all },
    sessionConfig: { maxOutputTokens: maxTokens, samplerParams: temperature > 0 ? { k: 40, p: 0.95, temperature } : { k: 1, temperature: 0 } },
  });
  try {
    const reply = await conversation.sendMessage(last);
    const content = reply?.content;
    return Array.isArray(content) ? content.filter(part => part?.type === 'text').map(part => part.text).join('') : String(content ?? '');
  } finally {
    try { await (conversation.close ? conversation.close() : conversation.delete?.()); } catch { /* already released */ }
  }
}
