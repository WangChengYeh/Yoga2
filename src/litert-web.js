// Gemma 4 in the browser (LiteRT-LM.js, WebGPU). Used by the AI worker when llm-choice.js
// webCandidates() finds a model this GPU can run; otherwise there is no AI.
// The library is inside the build (dist/vendor/litert-lm, so apps load nothing else from the
// network); the GitHub Pages site, which serves the sources, falls back to the same version on
// the CDN. The model (~2 GB) is read from a file put in the app by hand, or downloaded once
// into the Cache API.
export const LITERT_VENDOR_URL = './vendor/litert-lm/';
export const LITERT_SDK_URL = 'https://cdn.jsdelivr.net/npm/@litert-lm/core@0.20.1/+esm';
export const LITERT_WASM_URL = 'https://cdn.jsdelivr.net/npm/@litert-lm/core@0.20.1/wasm/';
const CACHE = 'yoga2-llm-v1';

// The model as a disk-backed Blob: from the cache, or downloaded into it (size checked).
// The download (~2 GB) starts only after the person allowed it (allowDownload); without it the
// load stops with MODEL_NEEDS_OK and the page asks.
// The browser may clear a site's storage when space runs low (or, in Safari, after days without
// a visit) unless the site asked to keep it: asked each time the model is stored or found.
// Returns 'persisted', 'denied' or 'unsupported'.
export async function keepStorage(storage = globalThis.navigator?.storage) {
  try {
    if (!storage?.persist) return 'unsupported';
    if (await storage.persisted?.()) return 'persisted';
    return (await storage.persist()) ? 'persisted' : 'denied';
  } catch { return 'unsupported'; }
}

// note(): what happened to the stored model (for the diagnostics): miss, hit, rejected (wrong
// size, deleted), downloading, downloaded; with whether the storage is kept.
export async function cachedModel(entry, { progress = () => {}, caches = globalThis.caches, fetch = globalThis.fetch, allowDownload = false, storage = globalThis.navigator?.storage, note = () => {} } = {}) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(entry.url);
  if (hit) {
    const blob = await hit.blob();
    if (blob.size === entry.bytes) { note({ cache: 'hit', bytes: blob.size, storage: await keepStorage(storage) }); return blob; }
    note({ cache: 'rejected', bytes: blob.size, wanted: entry.bytes });
    await cache.delete(entry.url);
  } else note({ cache: 'miss' });
  if (!allowDownload) throw Object.assign(new Error(`model download needs the person's OK (${Math.round(entry.bytes / 1e8) / 10} GB)`), { code: 'MODEL_NEEDS_OK', bytes: entry.bytes });
  note({ cache: 'downloading', wanted: entry.bytes, received: 0 });
  // How far it got is kept with every failure (network drop, storage full): the debug bundle
  // must say it (docs/DEBUGGING.md「失敗紀錄」).
  let received = 0, shown = 0, status = null;
  try {
    const response = await fetch(entry.url);
    status = response.status;
    if (!response.ok || !response.body) throw Object.assign(new Error(`model download: HTTP ${response.status}`), { code: 'MODEL_DOWNLOAD' });
    const counted = response.body.pipeThrough(new TransformStream({
      transform(chunk, controller) {
        received += chunk.byteLength; controller.enqueue(chunk);
        if (received - shown > 20e6) { shown = received; note({ cache: 'downloading', wanted: entry.bytes, received }); progress(received / entry.bytes, `下載 ${entry.label}：${Math.round(received / 1e6)} / ${Math.round(entry.bytes / 1e6)} MB`); }
      },
    }));
    await cache.put(entry.url, new Response(counted, { headers: { 'content-type': 'application/octet-stream', 'content-length': String(entry.bytes) } }));
    if (received !== entry.bytes) { await cache.delete(entry.url); throw Object.assign(new Error(`model download: ${received} of ${entry.bytes} bytes`), { code: 'MODEL_DOWNLOAD' }); }
  } catch (error) {
    note({ cache: 'download-failed', wanted: entry.bytes, received, status, error: `${error?.name || 'Error'}: ${error?.message || error}` });
    if (error && typeof error === 'object' && !/ bytes received\)$/.test(String(error.message))) try { error.message = `${error.message} (${received} of ${entry.bytes} bytes received)`; } catch { /* read-only message */ }
    throw error;
  }
  const stored = await cache.match(entry.url);
  note({ cache: 'downloaded', bytes: received, storage: await keepStorage(storage) });
  return stored.blob();
}

// A model file the person chose (「從本機檔案載入」): it must be the web file of the manifest
// (same size). It goes into the same cache as a download, so later visits read it from there
// and never ask to download.
export async function importModelFile(file, manifest, { caches = globalThis.caches, progress = () => {}, storage = globalThis.navigator?.storage } = {}) {
  const entry = (manifest?.web || []).find(e => e.bytes === file?.size);
  if (!entry) throw Object.assign(new Error(`model file ${file?.name || ''} (${file?.size || 0} bytes) is not ${(manifest?.web || []).map(e => e.file).join(', ')}`), { code: 'MODEL_FILE_WRONG' });
  progress(0, `存入本機模型檔 ${file.name}…`);
  const cache = await caches.open(CACHE);
  await cache.put(entry.url, new Response(file, { headers: { 'content-type': 'application/octet-stream', 'content-length': String(entry.bytes) } }));
  await keepStorage(storage);
  return entry;
}

// A model file from the app's models folder: read as it is, never copied to the cache.
export async function localModel(entry, { progress = () => {}, fetch = globalThis.fetch } = {}) {
  progress(0, `讀取本機模型檔 ${entry.file}…`);
  const response = await fetch(entry.url);
  if (!response.ok) throw Object.assign(new Error(`local model: HTTP ${response.status}`), { code: 'MODEL_DOWNLOAD' });
  return response.blob();
}

export async function loadLitert(entry, { contextWindow, progress = () => {}, sdk = null, caches, fetch, base, allowDownload = false, note } = {}) {
  let lib = sdk, wasm = LITERT_WASM_URL;
  if (!lib) {
    const vendor = new URL(LITERT_VENDOR_URL, base || globalThis.location?.href).href;
    try { lib = await import(/* @vite-ignore */ `${vendor}index.js`); wasm = `${vendor}wasm/`; }
    catch { lib = await import(/* @vite-ignore */ LITERT_SDK_URL); }
    // In a module worker the library evaluates its Emscripten script with eval, so the script cannot
    // tell where it came from and would look for its .wasm next to the worker: point it at the files.
    globalThis.Module = { locateFile: name => wasm + name };
  }
  await lib.loadLiteRtLm?.(wasm);
  const model = entry.local ? await localModel(entry, { progress, fetch }) : await cachedModel(entry, { progress, caches, fetch, allowDownload, note });
  progress(1, `載入 ${entry.label}…`);
  return lib.Engine.create({ model, maxNumTokens: contextWindow });
}

// One request: the page's messages become the conversation's opening (system text and
// examples) and the last one is sent. Limits come from generationOptions (native-llm.js), the same on every engine.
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
