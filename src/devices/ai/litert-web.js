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
// The 2 GB model comes in pieces (issue 266): on iPhone the one-request download broke at random
// points (191 MB, 357 MB, 1642 MB…) and the page was killed at 1990 of 2008 MB as the cache wrote the
// whole file; every try began again at 0. Now each 32 MB piece (an HTTP Range request) goes into
// the cache as it arrives, a broken piece is tried again, and the next visit goes on from the
// pieces already stored. The model is the pieces put together (a Blob of the stored Blobs).
export const PART_BYTES = 32 * 2 ** 20;
const partKey = (url, i) => `${url}${url.includes('?') ? '&' : '?'}yoga2-part=${i}`;
export async function cachedModel(entry, { progress = () => {}, caches = globalThis.caches, fetch = globalThis.fetch, allowDownload = false, storage = globalThis.navigator?.storage, note = () => {}, partBytes = PART_BYTES, retries = 3, wait = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(entry.url);
  if (hit) {
    const blob = await hit.blob();
    if (blob.size === entry.bytes) { note({ cache: 'hit', bytes: blob.size, storage: await keepStorage(storage) }); return blob; }
    note({ cache: 'rejected', bytes: blob.size, wanted: entry.bytes });
    await cache.delete(entry.url);
  }
  const count = Math.max(1, Math.ceil(entry.bytes / partBytes)), size = i => Math.min(partBytes, entry.bytes - i * partBytes);
  const parts = new Array(count).fill(null);
  let have = 0;
  for (let i = 0; i < count; i++) {
    const stored = await cache.match(partKey(entry.url, i));
    if (!stored) continue;
    const blob = await stored.blob();
    if (blob.size === size(i)) { parts[i] = blob; have += blob.size; } else await cache.delete(partKey(entry.url, i));
  }
  if (have === entry.bytes) { note({ cache: 'hit', bytes: have, parts: count, storage: await keepStorage(storage) }); return new Blob(parts); }
  note(have ? { cache: 'resuming', wanted: entry.bytes, received: have } : { cache: 'miss' });
  if (!allowDownload) throw Object.assign(new Error(`model download needs the person's OK (${Math.round(entry.bytes / 1e8) / 10} GB)`), { code: 'MODEL_NEEDS_OK', bytes: entry.bytes });
  note({ cache: 'downloading', wanted: entry.bytes, received: have });
  // How far it got is kept with every failure (network drop, storage full): the debug bundle
  // must say it (docs/DEBUGGING.md「失敗紀錄」).
  let received = have, shown = have, status = null, retried = 0, rangeChecked = 0, rangeUnseen = 0;
  const show = () => { if (received - shown > 20e6) { shown = received; note({ cache: 'downloading', wanted: entry.bytes, received, retried }); progress(received / entry.bytes, `下載 ${entry.label}：${Math.round(received / 1e6)} / ${Math.round(entry.bytes / 1e6)} MB`); } };
  async function piece(i) {
    const from = i * partBytes, to = from + size(i) - 1;
    // Not through the browser's HTTP cache (issue 289: a model stored whole in size but wrong inside;
    // a cached Range answer is one way pieces can come back as other bytes).
    const response = await fetch(entry.url, count > 1 ? { headers: { Range: `bytes=${from}-${to}` }, cache: 'no-store' } : { cache: 'no-store' });
    status = response.status;
    if (!(response.ok || response.status === 206) || !response.body) throw Object.assign(new Error(`model download: HTTP ${response.status}`), { code: 'MODEL_DOWNLOAD', final: response.status >= 400 && response.status < 500 });
    if (count > 1 && response.status !== 206) throw Object.assign(new Error(`model download: the server sent HTTP ${response.status}, not the piece asked for`), { code: 'MODEL_DOWNLOAD', final: true });
    // The piece must be the one asked for, when the server lets the page read Content-Range.
    const range = count > 1 ? response.headers?.get?.('content-range') : null;
    if (range) {
      const m = /^bytes (\d+)-(\d+)\/(\d+|\*)$/.exec(range.trim());
      if (!m || +m[1] !== from || +m[2] !== to || (m[3] !== '*' && +m[3] !== entry.bytes)) throw Object.assign(new Error(`model download: piece ${i} asked bytes ${from}-${to}/${entry.bytes}, got ${range}`), { code: 'MODEL_DOWNLOAD' });
      rangeChecked++;
    } else if (count > 1) rangeUnseen++;
    const reader = response.body.getReader(), chunks = []; let got = 0;
    received = have; // a piece tried again starts over; received says how far this try came
    for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); got += value.byteLength; received += value.byteLength; show(); }
    if (got !== size(i)) { throw Object.assign(new Error(`model download: ${have + got} of ${entry.bytes} bytes`), { code: 'MODEL_DOWNLOAD', final: count === 1 }); }
    await cache.put(partKey(entry.url, i), new Response(new Blob(chunks), { headers: { 'content-type': 'application/octet-stream', 'content-length': String(got) } }));
    parts[i] = await (await cache.match(partKey(entry.url, i))).blob();
    have += got;
  }
  try {
    for (let i = 0; i < count; i++) {
      if (parts[i]) continue;
      for (let attempt = 0; ; attempt++) {
        try { await piece(i); break; } catch (error) {
          if (error?.final || attempt >= retries) throw error;
          retried++; note({ cache: 'retrying', wanted: entry.bytes, received, retried, error: `${error?.name || 'Error'}: ${error?.message || error}` });
          await wait(2000 * (attempt + 1));
        }
      }
    }
  } catch (error) {
    note({ cache: 'download-failed', wanted: entry.bytes, received, status, error: `${error?.name || 'Error'}: ${error?.message || error}`, ...(retried ? { retried } : {}) });
    if (error && typeof error === 'object' && !/ bytes received\)$/.test(String(error.message))) try { error.message = `${error.message} (${received} of ${entry.bytes} bytes received)`; } catch { /* read-only message */ }
    throw error;
  }
  note({ cache: 'downloaded', bytes: received, ranges: { checked: rangeChecked, unseen: rangeUnseen }, storage: await keepStorage(storage) });
  return new Blob(parts);
}

// A stored model that loads wrong (issue 289: 「Tensor size does not match」 on a full-size cache hit)
// is a broken file, not Gemma failing here: it is deleted and downloaded again next time.
export const corruptModel = error => /Tensor size does not match|does not match the expected|flatbuffer|not a valid (?:model|litert)|invalid (?:model|magic|header)|unexpected end of (?:file|data)|bad magic/i.test(String(error?.message || error || ''));
export async function forgetModel(entry, { caches = globalThis.caches, partBytes = PART_BYTES } = {}) {
  const cache = await caches.open(CACHE); let removed = 0;
  if (await cache.delete(entry.url)) removed++;
  for (let i = 0; i < Math.max(1, Math.ceil(entry.bytes / partBytes)); i++) if (await cache.delete(partKey(entry.url, i))) removed++;
  return removed;
}

// A model file the person chose (「從本機檔案載入」): it must be the web file of the manifest
// (same size). It goes into the same cache as a download, so later visits read it from there
// and never ask to download.
export async function importModelFile(file, manifest, { caches = globalThis.caches, progress = () => {}, storage = globalThis.navigator?.storage } = {}) {
  const entry = (manifest?.web || []).find(e => e.bytes === file?.size);
  if (!entry) throw Object.assign(new Error(`model file ${file?.name || ''} (${file?.size || 0} bytes) is not ${(manifest?.web || []).map(e => e.file).join(', ')}`), { code: 'MODEL_FILE_WRONG', expected: (manifest?.web || []).map(e => ({ file: e.file, bytes: e.bytes })) });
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

// step(): which part of the load is running, kept in the bundle's in-flight record, so a page iOS
// kills mid-load still says where (issue 251: killed at stage model after a cache hit).
export async function loadLitert(entry, { contextWindow, progress = () => {}, sdk = null, caches, fetch, base, allowDownload = false, note, step = () => {}, engineRead = () => {} } = {}) {
  let lib = sdk, wasm = LITERT_WASM_URL;
  step('sdk-import');
  if (!lib) {
    const vendor = new URL(LITERT_VENDOR_URL, base || globalThis.location?.href).href;
    try { lib = await import(/* @vite-ignore */ `${vendor}index.js`); wasm = `${vendor}wasm/`; }
    catch { lib = await import(/* @vite-ignore */ LITERT_SDK_URL); }
    // In a module worker the library evaluates its Emscripten script with eval, so the script cannot
    // tell where it came from and would look for its .wasm next to the worker: point it at the files.
    globalThis.Module = { locateFile: name => wasm + name };
  }
  step('sdk-init');
  await lib.loadLiteRtLm?.(wasm);
  step('model-read');
  const model = entry.local ? await localModel(entry, { progress, fetch }) : await cachedModel(entry, { progress, caches, fetch, allowDownload, note });
  progress(1, `載入 ${entry.label}…`);
  step('engine-create');
  return lib.Engine.create({ model: model instanceof Blob ? modelInput(model, engineRead) : model, maxNumTokens: contextWindow });
}

// The model goes to the engine as a stream, not as the Blob: the engine keeps what it was given for as long
// as it lives, and the Blob kept the whole model in the page's memory next to the copy on the GPU (iPhone,
// 2026-12-13: the page at 1.46–1.70 GB with the 0.49 GB model loaded, killed at ~1.7 GB). A stream is read
// once and let go. It still says how far the engine has read (issue 313), about every 100 MB.
export function modelInput(blob, report = () => {}, every = 100e6, now = () => Date.now()) {
  const total = blob.size, start = now(); let read = 0, said = 0;
  return blob.stream().pipeThrough(new TransformStream({ transform(chunk, out) {
    read += chunk.byteLength; out.enqueue(chunk);
    if (read - said >= every || read >= total) { said = read; try { report({ read, total, ms: now() - start }); } catch { /* recording must not stop the load */ } }
  } }));
}

// One request: the page's messages become the conversation's opening (system text and
// examples) and the last one is sent. Limits come from generationOptions (native-llm.js), the same on every engine.
export async function litertGenerate(engine, messages, { maxTokens, temperature }) {
  const all = (messages || []).map(m => ({ role: m.role === 'assistant' ? 'assistant' : m.role === 'system' ? 'system' : 'user', content: String(m.content ?? '') }));
  const last = all.pop() || { role: 'user', content: '' };
  const conversation = await engine.createConversation({
    // Answers come at once, without a thinking section (Qwen3.5 thinks unless told not to; Gemma 4 ignores it).
    preface: { messages: all, extra_context: { enable_thinking: false } },
    sessionConfig: { maxOutputTokens: maxTokens, samplerParams: temperature > 0 ? { k: 40, p: 0.95, temperature } : { k: 1, temperature: 0 } },
  });
  try {
    const reply = await conversation.sendMessage(last);
    const content = reply?.content;
    const text = Array.isArray(content) ? content.filter(part => part?.type === 'text').map(part => part.text).join('') : String(content ?? '');
    return text.replace(/<think>[\s\S]*?(?:<\/think>|$)/g, '').trim();
  } finally {
    try { await (conversation.close ? conversation.close() : conversation.delete?.()); } catch { /* already released */ }
  }
}
