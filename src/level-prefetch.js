// Download a level's scanned files while she walks to its door (the person, 2026-12-12: on 4G the
// door waited 40 s for 第 1 關's files). Only the bytes come down here, into the browser's cache:
// nothing is decoded or built on the map, so the walk stays smooth. At the door the venue's loader
// asks for the same files and gets them from the cache.
// The file lists are public/shows/<id>/manifest.json (scripts/pack-shows.mjs).
// small(): a phone, which loads each picture's phone-size copy (the manifest's `small`), so that one
// comes down instead.
export function levelPrefetch({ base, fetch = globalThis.fetch?.bind(globalThis), parallel = 3, small = () => false } = {}) {
  let run = null;
  // Start on a level's venue and show; a walk to another level stops the old list first.
  function start(level) {
    const key = level ? `${level.venue}|${level.show || ''}` : '';
    if (!fetch || !base || !level || run?.key === key) return run?.done;
    stop();
    const me = { key, stopped: false, got: 0, total: 0 };
    run = me;
    me.done = (async () => {
      const ids = [...new Set([level.venue, level.show].filter(Boolean))], files = new Set();
      for (const id of ids) {
        try {
          const r = await fetch(`${base}${id}/manifest.json`);
          if (r.ok) for (const f of (await r.json()).files || []) if (f?.file) files.add(small() && f.small?.file ? f.small.file : f.file);
        } catch {}
        if (me.stopped) return me;
      }
      const queue = [...files]; me.total = queue.length;
      const worker = async () => {
        while (!me.stopped && queue.length) {
          const file = queue.shift();
          try { const r = await fetch(`${base}${file}`); if (r.ok) await r.arrayBuffer(); me.got += 1; } catch {}
        }
      };
      await Promise.all(Array.from({ length: parallel }, worker));
      return me;
    })();
    return me.done;
  }
  // Stop asking for more (at the door the loader takes over; a file on its way still arrives).
  function stop() { if (run) run.stopped = true; run = null; }
  return { start, stop, state: () => run && { got: run.got, total: run.total } };
}
