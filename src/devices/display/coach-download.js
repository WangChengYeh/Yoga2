// The coach's file, from the web to this device (issue 761). The one place Luna's bytes come from: at the start
// (loadCoachModel) and again after the system took the 3D (refreshCoachTextures).
//
// Issue 761, the person on an iPhone: 「Can not load」. Luna is 7.9 MB. The page gave her 45 s in all and then
// stopped without a word (the spinner kept turning), leaving Chrome for a moment broke the download, and every
// try began from the first byte again. Now:
//   - what has arrived is kept; after a break the rest is asked for (HTTP Range);
//   - there is no limit on the whole, only on silence: STALL_MS without a byte, then it asks again;
//   - in the background it waits, and goes on when the person is back;
//   - the finished file stays in this browser under its own hash (sync-pages.mjs), so a new version of the app
//     does not download her again when she is the same.
export const STALL_MS = 20000;
const WAITS = [500, 1000, 2000, 4000, 8000, 8000];  // between tries that brought nothing
const STORE = 'yoga2-coach';
/** The hash in the address (?v=0.17.107…), or null: only such a file may be kept, its address changes when it does. */
export const contentStamp = url => /[?&]v=(h-[0-9a-f]+)/.exec(String(url))?.[1] || null;
/** A GLB says its own length in its header (bytes 8-11): true for zipped and unzipped answers alike. */
export function glbLength(bytes) {
  if (bytes.byteLength < 12) return 0;
  const view = new DataView(bytes.buffer, bytes.byteOffset, 12);
  return view.getUint32(0, true) === 0x46546c67 ? view.getUint32(8, true) : 0;
}
const httpError = status => Object.assign(new Error(`Model HTTP ${status}`), { final: status >= 400 && status < 500 && status !== 408 && status !== 429 });

/**
 * @returns the whole file (ArrayBuffer).
 * onProgress({ got, total }); onEvent({ phase, got, total, tries, ms, error }) for the report: start, broken,
 * stalled, again, kept (read from this browser), done.
 */
export async function downloadCoach(url, { fetch = globalThis.fetch, caches = globalThis.caches, signal, document = globalThis.document, onProgress = () => {}, onEvent = () => {},
  stallMs = STALL_MS, waits = WAITS, now = () => Date.now() } = {}) {
  const stamp = contentStamp(url), began = now();
  const store = stamp && caches ? await caches.open(STORE).catch(() => null) : null;
  const kept = await store?.match(url).then(r => r?.arrayBuffer()).catch(() => null);
  if (kept && glbLength(new Uint8Array(kept)) === kept.byteLength) { onEvent({ phase: 'kept', got: kept.byteLength, total: kept.byteLength, tries: 0, ms: now() - began }); return kept; }

  let data = new Uint8Array(0), got = 0, total = 0, tries = 0, empty = 0;
  const tell = (phase, error) => onEvent({ phase, got, total, tries, ms: now() - began, ...(error ? { error } : {}) });
  const restart = () => { data = new Uint8Array(0); got = 0; total = 0; };
  const add = chunk => {
    if (got + chunk.length > data.length) { const more = new Uint8Array(Math.max(got + chunk.length, total, data.length * 2)); more.set(data.subarray(0, got)); data = more; }
    data.set(chunk, got); got += chunk.length;
    if (!total) total = glbLength(data.subarray(0, got));
    onProgress({ got, total });
  };
  const once = async () => {
    const stop = new AbortController(), from = got; let timer, stalled = false;
    const quit = () => stop.abort(signal.reason); signal?.addEventListener('abort', quit, { once: true });
    const alive = () => { clearTimeout(timer); timer = setTimeout(() => { stalled = true; stop.abort(); }, stallMs); };
    try {
      alive();
      const response = await fetch(url, from ? { signal: stop.signal, headers: { Range: `bytes=${from}-` } } : { signal: stop.signal });
      if (response.status === 416) { restart(); throw new Error('Model HTTP 416'); }   // the answer was zipped: all of it again
      if (!response.ok) throw httpError(response.status);
      if (from) {
        const range = /bytes (\d+)-\d+\/(\d+)/.exec(response.headers?.get('content-range') || '');
        if (response.status !== 206 || !range || Number(range[1]) !== from || Number(range[2]) !== total) {
          restart(); if (response.status === 206) throw new Error('Model range does not fit');
        }
      }
      if (!response.body?.getReader) { add(new Uint8Array(await response.arrayBuffer())); return; }
      const reader = response.body.getReader();
      for (;;) { const { done, value } = await reader.read(); if (done) break; alive(); add(value); }
    } catch (error) { throw stalled ? Object.assign(new Error(`No data for ${stallMs / 1000} s`), { stalled: true }) : error; }
    finally { clearTimeout(timer); signal?.removeEventListener('abort', quit); }
  };
  const pause = ms => new Promise(resolve => {
    const timer = setTimeout(finish, ms);
    function finish() { clearTimeout(timer); globalThis.removeEventListener?.('online', finish); resolve(); }
    globalThis.addEventListener?.('online', finish);
  });
  const inFront = () => !document?.hidden ? null : new Promise(resolve => {
    const seen = () => { if (document.hidden) return; document.removeEventListener('visibilitychange', seen); resolve(); };
    document.addEventListener('visibilitychange', seen);
  });

  tell('start');
  for (;;) {
    signal?.throwIfAborted();
    const before = got; let failure = null;
    tries += 1;
    try { await once(); } catch (error) { failure = error; }
    signal?.throwIfAborted();
    if (!failure) {
      if (got && (!total || got === total)) break;
      if (total && got > total) restart();
      failure = new Error('Model ended early');
    }
    tell(failure.stalled ? 'stalled' : 'broken', failure);
    if (failure.final) throw failure;
    empty = got > before ? 0 : empty + 1;
    if (empty > waits.length) throw failure;
    await inFront();                                   // the system breaks it in the background; go on when back
    await pause(waits[Math.max(0, empty - 1)]);
    tell('again');
  }
  tell('done');
  const whole = data.length === got ? data.buffer : data.slice(0, got).buffer;
  // Kept without waiting for it; an earlier coach goes. No room or no right to store: she is downloaded next time.
  if (store && total) (async () => { await store.put(url, new Response(whole.slice(0), { headers: { 'content-type': 'model/gltf-binary' } })); for (const r of await store.keys()) if (contentStamp(r.url) !== stamp) await store.delete(r); })().catch(() => {});
  return whole;
}

/** What the loading card says while she is on her way. */
export function downloadText({ got, total }) {
  const mb = n => (n / 1e6).toFixed(1);
  return total ? `正在下載 Luna：${mb(got)} / ${mb(total)} MB（${Math.floor(got / total * 100)}%）` : '正在下載 Luna…';
}
