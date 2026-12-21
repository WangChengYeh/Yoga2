// 網路・一個檔案 (docs/MODULES.md): one file, from the web to this device, however often the network breaks.
//
// Issues 761, 762 (the person's iPhone: 「Can not load」): Luna is 7.9 MB. The page gave her 45 s in all and then
// stopped without a word, leaving the browser for a moment broke the download, and every try began from the first byte.
//   - what has arrived is kept; after a break the rest is asked for (HTTP Range);
//   - there is no limit on the whole, only on silence: STALL_MS without a byte, then it asks again;
//   - in the background it waits, and goes on when the person is back;
//   - pieces go to the store as they arrive (store.js), so a page started again goes on too;
//   - a file put together from parts is checked against its hash before anyone gets it.
// The first request asks for the whole file, not a part: GitHub Pages zips whole files only (5.9 MB for Luna's 7.9).
import { frontOf } from '../display/front.js?v=0.19.121';
import { PIECE } from './store.js?v=0.19.121';
export const STALL_MS = 20000;
export const WAITS = Object.freeze([500, 1000, 2000, 4000, 8000, 8000]);  // between tries that brought nothing new
/** The hash in the address (version `h-…`), or null: the address changes when the content does. */
export const contentStamp = url => /[?&]v=(h-[0-9a-f]+)/.exec(String(url))?.[1] || null;
/** A GLB says its own length in its header (bytes 8-11): true for zipped and unzipped answers alike. */
export function glbLength(bytes) {
  if (bytes.byteLength < 12) return 0;
  const view = new DataView(bytes.buffer, bytes.byteOffset, 12);
  return view.getUint32(0, true) === 0x46546c67 ? view.getUint32(8, true) : 0;
}
// Asking again does not help: the file is not there, or not for us.
export const httpError = (status, what = 'Download') => Object.assign(new Error(`${what} HTTP ${status}`), { status, final: status >= 400 && status < 500 && status !== 408 && status !== 429 });
export const pauseFor = ms => new Promise(resolve => {
  const timer = setTimeout(finish, ms);
  function finish() { clearTimeout(timer); globalThis.removeEventListener?.('online', finish); resolve(); }
  globalThis.addEventListener?.('online', finish);
});
async function matches(url, bytes, subtle) {
  const stamp = contentStamp(url); if (!stamp || !subtle) return true;
  const hash = new Uint8Array(await subtle.digest('SHA-256', bytes)), hex = Array.from(hash, b => b.toString(16).padStart(2, '0')).join('');
  return hex.startsWith(stamp.slice(2));
}

/**
 * bytes: the file's size when it is known beforehand (a pack's manifest). store: store.js, or null to keep nothing.
 * run(signal): the whole file (ArrayBuffer). Stopped by the signal it keeps what it has: run() again goes on.
 * onEvent({ phase, got, total, tries, ms, error }): start, kept (all of it was in the store), resumed (part of it was),
 * broken, stalled, again, stopped, done.
 */
export function createFile(url, { bytes = 0, store = null, fetch = globalThis.fetch, document = globalThis.document, subtle = globalThis.crypto?.subtle, what = 'Download',
  onProgress = () => {}, onEvent = () => {}, stallMs = STALL_MS, waits = WAITS, wait = pauseFor, now = () => Date.now() } = {}) {
  let data = new Uint8Array(0), got = 0, total = bytes, tries = 0, empty = 0, best = 0, loaded = false, mixed = false, saved = 0, saving = Promise.resolve(true), began = null;
  const tell = (phase, error) => onEvent({ phase, got, total, tries, ms: now() - began, ...(error ? { error } : {}) });
  const restart = () => { data = new Uint8Array(0); got = 0; total = bytes; mixed = false; saved = 0; if (store) saving = saving.then(() => store.clear(url)).then(() => true); };
  // Whole pieces go to the store behind the download; the first that cannot be kept ends the keeping.
  function keep(last = false) {
    if (!store) return;
    while (got - saved * PIECE > PIECE || (last && saved * PIECE < got)) {
      const i = saved++, part = data.slice(i * PIECE, Math.min(got, (i + 1) * PIECE)), end = last && saved * PIECE >= got;
      saving = saving.then(ok => ok && store.put(url, i, part, end));
    }
  }
  function add(chunk) {
    if (got + chunk.length > data.length) { const more = new Uint8Array(Math.max(got + chunk.length, total, data.length * 2)); more.set(data.subarray(0, got)); data = more; }
    data.set(chunk, got); got += chunk.length;
    if (!total) total = glbLength(data.subarray(0, got));
    onProgress({ got, total }); keep();
  }
  async function once(signal) {
    const stop = new AbortController(), from = got; let timer, stalled = false;
    const quit = () => stop.abort(signal.reason); signal?.addEventListener('abort', quit, { once: true });
    const alive = () => { clearTimeout(timer); timer = setTimeout(() => { stalled = true; stop.abort(); }, stallMs); };
    try {
      alive();
      const response = await fetch(url, from ? { signal: stop.signal, cache: 'no-store' /* Chrome answers a part from its zipped copy, with the zipped sizes */, headers: { Range: `bytes=${from}-` } } : { signal: stop.signal });
      if (response.status === 416) { restart(); throw new Error(`${what} HTTP 416`); }   // past the end, or the answer was zipped: all of it again
      if (!response.ok) throw httpError(response.status, what);
      if (from) {
        // Not a part (200): what came may be the whole file, or the part under the wrong name (Android's in-app file server: the rest
        // of the coach, as 200; started again at 0, it was taken for the file's start, and broken). Neither is trusted: all of it again.
        if (response.status !== 206) { restart(); throw new Error(`${what}: asked for a part, the site sent HTTP ${response.status}`); }
        const said = response.headers?.get('content-range'), range = /bytes (\d+)-\d+\/(\d+|\*)/.exec(said || '');   // another site may hide it
        if (said && (!range || Number(range[1]) !== from || (total && range[2] !== '*' && Number(range[2]) !== total))) { restart(); throw new Error(`${what}: the part does not fit`); }
        if (!total && range && range[2] !== '*') total = Number(range[2]);
        mixed = true;
      }
      if (!response.body?.getReader) { add(new Uint8Array(await response.arrayBuffer())); return; }
      const reader = response.body.getReader();
      for (;;) { const { done, value } = await reader.read(); if (done) break; alive(); add(value); }
    } catch (error) { throw stalled ? Object.assign(new Error(`No data for ${stallMs / 1000} s`), { stalled: true }) : error; }
    finally { clearTimeout(timer); signal?.removeEventListener('abort', quit); }
  }
  const inFront = signal => !document?.hidden ? null : new Promise(resolve => {
    const seen = () => { unwatch(); signal?.removeEventListener('abort', seen); resolve(); }, unwatch = frontOf(document).on({ back: seen });
    signal?.addEventListener('abort', seen);
  });
  const result = () => data.length === got ? data.buffer : data.slice(0, got).buffer;
  const halt = signal => { if (signal?.aborted) { tell('stopped'); throw signal.reason; } };

  async function run(signal) {
    began ??= now(); halt(signal);
    if (store && !loaded) {
      const had = await store.load(url); loaded = true;
      if (had) {
        data = had.data; got = best = data.length; mixed = true; total ||= glbLength(data);
        const all = had.whole && (!total || got === total);
        if (all && await matches(url, data, subtle)) { total = got; if (had.old) keep(true); else saved = Infinity; onProgress({ got, total }); tell('kept'); return result(); }
        if (had.whole || (total && got >= total)) { best = 0; restart(); } else saved = got / PIECE;
      }
      halt(signal);
    }
    tell(got ? 'resumed' : 'start');
    for (;;) {
      let failure = null; tries += 1;
      try { await once(signal); } catch (error) { failure = error; }
      halt(signal);
      if (!failure) {
        if (total && got !== total) { failure = new Error(`${what}: ${got} of ${total} bytes`); if (got > total) restart(); }
        else if (!(await matches(url, data.subarray(0, got), subtle))) {
          // Put together from parts: damaged. Whole in one go: the site has a newer file than this page; used, not kept.
          if (mixed) { failure = new Error(`${what}: the parts do not make the file`); restart(); } else { const bytes = result(); restart(); got = total = bytes.byteLength; tell('newer'); return bytes; }
        } else break;
      }
      tell(failure.stalled ? 'stalled' : 'broken', failure);
      empty = got > best ? 0 : empty + 1; best = Math.max(best, got);
      if (failure.final || empty > waits.length) throw failure;
      await inFront(signal); halt(signal);              // the system breaks it in the background; go on when back
      await wait(waits[Math.max(0, empty - 1)] ?? 0); halt(signal);
      tell('again');
    }
    total = got; keep(true); tell('done');
    return result();
  }
  return { run, get got() { return got; }, get total() { return total; }, get tries() { return tries; },
    /** Every piece is in the store: the bytes need not stay in memory. */
    stored: () => store ? saving : Promise.resolve(false) };
}
