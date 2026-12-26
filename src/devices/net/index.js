// 網路 (docs/MODULES.md): the one way files come down from the web (the person, 2026-12-16, after issues 761 and 762:
// 「网路需要有一个独立的模组，负责 download；太大、fail 了要重传，都由这个模组负责；要事先把 request 丢出来，不要最后的时候才要」).
//   net.get(url)      a file someone needs now: its bytes. Broken off, it goes on (file.js).
//   net.ahead(url)    a file someone will need: asked for in advance, kept in this browser; a get() later joins it
//                     where it is, or takes it from the browser.
//   net.sooner(url)   one asked for already is wanted now: it goes first.
//   net.json / small  small files, not queued: a few tries.
// Big files come one at a time, the most wanted first (NOW > SOON > LATER): side by side they share a slow line and
// none arrives. One pushed back keeps its bytes and goes on after.
// Asked for early: src/flow/early.js asks for Luna before the app's code is here; levels are asked for from the yoga hall.
// This folder imports nothing outside itself, so early.js can be the first thing that runs.
import { createFile, contentStamp, httpError, pauseFor } from './file.js?v=0.20.111';
import { createStore } from './store.js?v=0.20.111';
/** #1595: how long one try of a small file may take. */
export const SMALL_WAIT_MS = 15000;
/** The caller's signal, ended also after ms (when the browser has AbortSignal.timeout); null when there is neither. */
export function waitLimit(signal, ms) {
  const timer = typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(ms) : null;
  if (!timer) return signal || null;
  if (!signal) return timer;
  return AbortSignal.any ? AbortSignal.any([signal, timer]) : signal;
}
export { contentStamp } from './file.js?v=0.20.111';

export const NOW = 0, SOON = 1, LATER = 2;
const PAUSED = Symbol('pushed back');
const nameOf = url => String(url).split('?')[0].split('/').pop().slice(0, 40) || 'file';

export function createNet({ fetch = (...a) => globalThis.fetch(...a) /* looked up late: the AI worker wraps it for its report */, caches = globalThis.caches, document = globalThis.document, store = caches ? createStore({ caches }) : null, since = () => Math.round(globalThis.performance?.now?.() ?? 0), ...options } = {}) {
  const jobs = new Map(), log = []; let running = null, listener = null; const early = [];
  function event(job, e) {
    const row = job.row; row.got = e.got; row.total = e.total; row.tries = e.tries; row.last = e.phase; row.at = since();
    if (e.phase === 'start' || e.phase === 'resumed') row.began ??= since();
    if (e.phase === 'resumed') row.resumedFrom = e.got;
    if (e.error) { (row.breaks ||= []).push({ at: since(), got: e.got, why: String(e.error.message || e.error).slice(0, 120) }); if (row.breaks.length > 12) row.breaks.splice(6, 1); }
    const said = { file: row.file, at: since(), ...e }; job.watch.forEach(w => w.onEvent?.(said));
    if (listener) listener(said); else early.push(said);
  }
  function jobFor(url, { priority, bytes, keep, what }) {
    let job = jobs.get(url);
    if (job) { job.priority = Math.min(job.priority, priority); return job; }
    const row = { file: nameOf(url), priority, asked: since(), got: 0, total: bytes || 0, tries: 0, last: 'queued' }; log.push(row); if (log.length > 60) log.shift();
    job = { url, priority, row, watch: new Set(), takers: 0, ahead: false, state: 'queued', settled: null, stop: null };
    job.file = createFile(url, { fetch, document, bytes, what, store: store && (keep || contentStamp(url)) ? store : null, ...options,
      onProgress: p => { row.got = p.got; job.watch.forEach(w => w.onProgress?.(p)); }, onEvent: e => event(job, e) });
    job.promise = new Promise((ok, no) => { job.ok = ok; job.no = no; }); job.promise.catch(() => {});
    jobs.set(url, job); return job;
  }
  function pump() {
    const next = [...jobs.values()].filter(j => j.state === 'queued').sort((a, b) => a.priority - b.priority)[0];
    if (running) { if (next && next.priority < running.priority) running.stop.abort(PAUSED); return; }
    if (!next) return;
    running = next; next.state = 'running'; next.row.priority = next.priority; next.stop = new AbortController();
    next.file.run(next.stop.signal).then(async data => {
      next.state = 'done'; running = null; pump();
      // Nobody waits for it yet: from memory once it is in the browser's store; without a store it stays until taken.
      next.data = data; next.ok(data);
      if (next.takers) jobs.delete(next.url); else if (await next.file.stored() && !next.takers) { jobs.delete(next.url); next.data = null; }
    }, error => {
      running = null;
      if (error === PAUSED) next.state = next.takers || next.ahead ? 'queued' : 'left';
      else { jobs.delete(next.url); next.state = 'failed'; next.row.failed = String(error?.message || error).slice(0, 160); next.no(error); }
      pump();
    });
  }
  return {
    /** The file's bytes. Aborting the signal only stops waiting: what has come stays for the next get(). */
    get(url, { priority = NOW, bytes = 0, keep = false, what, signal, onProgress, onEvent } = {}) {
      if (signal?.aborted) return Promise.reject(signal.reason);
      const job = jobFor(url, { priority, bytes, keep, what }), watcher = { onProgress, onEvent };
      job.watch.add(watcher); job.takers++;
      if (job.state === 'left') job.state = 'queued';
      if (job.file.got) onProgress?.({ got: job.file.got, total: job.file.total });
      if (job.state === 'done') jobs.delete(url);
      pump();
      return new Promise((ok, no) => {
        const leave = () => { job.watch.delete(watcher); signal?.removeEventListener('abort', quit); };
        const quit = () => { leave(); job.takers--; if (!job.takers && !job.ahead) { if (job === running) job.stop.abort(PAUSED); else if (job.state === 'queued') job.state = 'left'; } no(signal.reason); };
        signal?.addEventListener('abort', quit, { once: true });
        job.promise.then(data => { leave(); ok(data); }, error => { leave(); no(error); });
      });
    },
    /** Ask for a file before it is needed. Nothing to wait for; a failure shows when someone needs it. */
    ahead(url, { priority = LATER, ...rest } = {}) { const job = jobFor(url, { priority, ...rest }); job.ahead = true; if (job.state === 'left') job.state = 'queued'; pump(); },
    /** One asked for already is wanted sooner. Not asked for: nothing. */
    sooner(url, priority = NOW) { const job = jobs.get(url); if (job && job.priority > priority) { job.priority = priority; pump(); } },
    /** A small file's Response, with a few tries; a 4xx is the answer, not a failure. */
    async small(url, { tries = 3, init, signal, fetch: ask = fetch } = {}) {
      for (let i = 0; ; i++) {
        let why;
        // #1595: each try gives up after SMALL_WAIT_MS (a café Wi-Fi's sign-in page can hold a request for minutes), then the next try.
        const limit = waitLimit(signal, SMALL_WAIT_MS);
        try { const r = await ask(url, { ...init, ...(limit ? { signal: limit } : {}) }); if (r.ok || !(r.status >= 500 || r.status === 408 || r.status === 429)) return r; why = httpError(r.status); }
        catch (error) { if (signal?.aborted) throw error; why = error; }
        if (i + 1 >= tries) throw why;
        await (options.wait || pauseFor)(500 * (i + 1));
      }
    },
    /** A small JSON file; null when it is not there. */
    async json(url, opts) { const r = await this.small(url, opts); return r.ok ? r.json() : null; },
    /** For the run log: what has happened so far, then each event as it comes. */
    listen(fn) { listener = fn; early.splice(0).forEach(fn); },
    /** For the report (one bundle tells it all): each file, when it was asked for, began, where it broke, how it ended (ms from the page's start). */
    get diagnostics() { return { storing: Boolean(store), files: log.map(r => ({ ...r })) }; },
  };
}

/** The page's own: one queue for everything that comes down. */
export const net = createNet();
