// 網路・AI 模型檔 (docs/MODULES.md): the web page's language model (its size is in llm-models.json, about 490 MB; downloaded only after the person said yes) in 32 MB pieces
// on the device's disk, never whole in memory; that is why it is not a file of the net's queue (file.js), which hands
// out bytes. Moved here from devices/ai/litert-web.js: every download lives in devices/net.
import { STALL_MS } from './file.js?v=0.20.114';
import { blobSha256 } from './sha256.js?v=0.20.114';
const CACHE = 'yoga2-llm-v1';

// The model as a disk-backed Blob: from the cache, or downloaded into it (size checked).
// The download starts only after the person allowed it (allowDownload); without it the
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
// The model comes in pieces (issue 266): on iPhone the one-request download broke at random
// points (191 MB, 357 MB, 1642 MB…) and the page was killed at 1990 of 2008 MB as the cache wrote the
// whole file; every try began again at 0. Now each 32 MB piece (an HTTP Range request) goes into
// the cache as it arrives, a broken piece is tried again, and the next visit goes on from the
// pieces already stored. The model is the pieces put together (a Blob of the stored Blobs).
// Why a download stopped, by its error (its name and words are all that comes out of the AI's worker): 'MODEL_NO_ROOM', the browser has no room
// left; 'MODEL_CUT', the line or the server: silence, a file cut short, too busy. Neither says anything about the model (issue 2390): the next visit
// goes on from the pieces stored. '' is anything else.
export function downloadStop(error) {
  const text = String(error?.message || error || '');
  if (error?.name === 'QuotaExceededError' || /quota.*exceeded|exceeded.*quota|no space left/i.test(text)) return 'MODEL_NO_ROOM';
  return error?.name === 'AbortError' || /\bLoad failed\b|Failed to fetch|NetworkError|network (?:connection|error)|The (?:network )?connection was lost|aborted|no data for \d|model download: (?:HTTP (?:408|425|429|5\d\d)|\d+ of \d+ bytes)/i.test(text) ? 'MODEL_CUT' : '';
}
export const PART_BYTES = 32 * 2 ** 20;
const partKey = (url, i) => `${url}${url.includes('?') ? '&' : '?'}yoga2-part=${i}`;
export async function cachedModel(entry, { progress = () => {}, caches = globalThis.caches, fetch = globalThis.fetch, allowDownload = false, storage = globalThis.navigator?.storage, note = () => {}, partBytes = PART_BYTES, retries = 3, wait = ms => new Promise(r => setTimeout(r, ms)), stallMs = STALL_MS, now = () => Date.now() } = {}) {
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
  let received = have, shown = have, told = now(), status = null, retried = 0, rangeChecked = 0, rangeUnseen = 0;
  // Told every 20 MB, and every 10 s while anything comes: a slow line (100 KB/s) was silent for longer than the load's 3 minutes
  // (runner.js), stopped, and began at zero again. Only silence is a break (RULES.md).
  const say = () => progress(received / entry.bytes, `下載 ${entry.label}：${Math.round(received / 1e6)} / ${Math.round(entry.bytes / 1e6)} MB`);
  const show = () => { if (received - shown > 20e6 || (received > shown && now() - told >= 10000)) { shown = received; told = now(); note({ cache: 'downloading', wanted: entry.bytes, received, retried }); say(); } };
  say(); // the download has begun: the camera need not wait for it (runner.js seat)
  async function piece(i) {
    const from = i * partBytes, to = from + size(i) - 1;
    // Not through the browser's HTTP cache (issue 289: a model stored whole in size but wrong inside;
    // a cached Range answer is one way pieces can come back as other bytes).
    const stop = new AbortController(); let timer; // silence is a break too (issue 761): the piece is asked for again
    const alive = () => { clearTimeout(timer); timer = setTimeout(() => stop.abort(new Error(`no data for ${stallMs / 1000} s`)), stallMs); };
    alive();
    try {
    const response = await fetch(entry.url, count > 1 ? { headers: { Range: `bytes=${from}-${to}` }, cache: 'no-store', signal: stop.signal } : { cache: 'no-store', signal: stop.signal });
    status = response.status;
    if (!(response.ok || response.status === 206) || !response.body) throw Object.assign(new Error(`model download: HTTP ${response.status}`), { code: 'MODEL_DOWNLOAD', final: response.status >= 400 && response.status < 500 && ![408, 425, 429].includes(response.status) /* too slow, too busy: asked again */ });
    if (count > 1 && response.status !== 206) throw Object.assign(new Error(`model download: the server sent HTTP ${response.status}, not the piece asked for`), { code: 'MODEL_DOWNLOAD', final: true });
    // The piece must be the one asked for, when the server lets the page read Content-Range.
    const range = count > 1 ? response.headers?.get?.('content-range') : null;
    if (range) {
      const m = /^bytes (\d+)-(\d+)\/(\d+|\*)$/.exec(range.trim());
      if (!m || +m[1] !== from || +m[2] !== to || (m[3] !== '*' && +m[3] !== entry.bytes)) throw Object.assign(new Error(`model download: piece ${i} asked bytes ${from}-${to}/${entry.bytes}, got ${range}`), { code: 'MODEL_DOWNLOAD' });
      rangeChecked++;
    } else if (count > 1) rangeUnseen++;
    const reader = response.body.getReader(), chunks = []; let got = 0;
    received = have; shown = Math.min(shown, have); // a piece tried again starts over; received says how far this try came, and it is told from there (it was silent till it passed the break)
    for (;;) { const { done, value } = await reader.read(); if (done) break; alive(); chunks.push(value); got += value.byteLength; received += value.byteLength; show(); }
    clearTimeout(timer);
    if (got !== size(i)) { throw Object.assign(new Error(`model download: ${have + got} of ${entry.bytes} bytes`), { code: 'MODEL_DOWNLOAD', final: count === 1 }); }
    await cache.put(partKey(entry.url, i), new Response(new Blob(chunks), { headers: { 'content-type': 'application/octet-stream', 'content-length': String(got) } }));
    parts[i] = await (await cache.match(partKey(entry.url, i))).blob();
    have += got;
    } finally { clearTimeout(timer); }
  }
  try {
    for (let i = 0; i < count; i++) {
      if (parts[i]) continue;
      for (let attempt = 0; ; attempt++) {
        try { await piece(i); break; } catch (error) {
          if (error?.final || attempt >= retries || downloadStop(error) === 'MODEL_NO_ROOM') throw error; // no room now is no room in two seconds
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
  const whole = new Blob(parts);
  // #1596: once, right after a download, the whole file against the manifest's sha256 (8 MB at a time); a broken one is
  // deleted at once, not found later when it fails to load.
  if (entry.sha256) {
    note({ cache: 'checking', bytes: received });
    const found = await blobSha256(whole, { progress: k => progress(k, `檢查下載的 ${entry.label || '模型'}…`) });
    if (found !== entry.sha256) {
      for (let i = 0; i < count; i++) await cache.delete(partKey(entry.url, i));
      note({ cache: 'corrupt-removed', bytes: received, error: 'sha256 does not match' });
      throw Object.assign(new Error(`model download: sha256 does not match (${found.slice(0, 12)}…, wanted ${entry.sha256.slice(0, 12)}…)`), { code: 'MODEL_DOWNLOAD', corrupt: true });
    }
    note({ cache: 'checked', bytes: received });
  }
  return whole;
}

// A stored model that loads wrong (issue 289: 「Tensor size does not match」 on a full-size cache hit)
// is a broken file, not Gemma failing here: it is deleted and downloaded again next time.
export const corruptModel = error => /Tensor size does not match|sha256 does not match|does not match the expected|flatbuffer|not a valid (?:model|litert)|invalid (?:model|magic|header)|unexpected end of (?:file|data)|bad magic/i.test(String(error?.message || error || ''));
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
