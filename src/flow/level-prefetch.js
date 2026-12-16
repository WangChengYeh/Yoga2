import { versioned } from '../versioned.js?v=0.17.106';
// Download a level's files ahead (the person, 2026-12-12: 「預抓，進地圖就抓第一關，預抓兩關」「你要打包！」).
// On the website each venue and show is one pack (packs/<id>.bin, phone: <id>.s.bin, written by
// scripts/pack-bundles.mjs): one download instead of 180 small files. Its files are kept as blob:
// URLs (show-kit/packed.js) that the venue's loaders read at the door. A pack that fails is asked
// for again (PACK_TRIES). Only without packs (the apps, whose files are on the device) the files
// are read one by one, `parallel` at a time.
// One download at a time, in order: start(level) puts that level first (the one she walks to),
// ahead(levels) queues levels after it. A download pushed back by start() goes on later.
// Progress is in bytes, from the manifests (public/shows/<id>/manifest.json).
// The blob: URLs a pack made are this file's (issue 678: nothing ever let them go, so every level played stayed in
// memory): keep(levels) frees every pack not of those levels and not of the level last asked for (forget(urls),
// show-kit/packed.js); a level freed is downloaded again when she walks to it.
const PACK_TRIES = 3;
export function levelPrefetch({ base, packs = null, fetch = globalThis.fetch?.bind(globalThis), parallel = 20, small = () => false, register = () => {}, forget = () => {}, wait = ms => new Promise(r => setTimeout(r, ms)), Blob = globalThis.Blob, URL = globalThis.URL } = {}) {
  const jobs = new Map(), queue = [];
  let running = null, current = [];
  const idsOf = level => [...new Set([level?.venue, level?.show].filter(Boolean))];
  function job(id) {
    if (!jobs.has(id)) {
      const j = { id, got: 0, total: 0, done: false, controller: null };
      j.promise = new Promise(resolve => { j.resolve = resolve; });
      jobs.set(id, j);
    }
    return jobs.get(id);
  }
  async function manifest(id, signal) {
    const r = await fetch(versioned(`${base}${id}/manifest.json`), { signal });
    return r.ok ? r.json() : null;
  }
  // The pack: read as it arrives (progress), then cut into its files.
  async function viaPack(j, m, signal) {
    const p = small() ? m.packSmall : m.pack;
    if (!packs || !p?.file || !Blob || !URL?.createObjectURL) return false;
    const r = await fetch(versioned(`${packs}${p.file}`), { signal });
    if (!r.ok) return false;
    j.total = p.bytes;
    let buf;
    if (r.body?.getReader) {
      const reader = r.body.getReader(), parts = [];
      for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); j.got += value.length; }
      buf = new Uint8Array(j.got); let at = 0; for (const part of parts) { buf.set(part, at); at += part.length; }
    } else { buf = new Uint8Array(await r.arrayBuffer()); j.got = buf.length; }
    if (String.fromCharCode(...buf.subarray(0, 4)) !== 'YPK1') return false;
    const len = new DataView(buf.buffer, buf.byteOffset + 4, 4).getUint32(0, true);
    const head = JSON.parse(new TextDecoder().decode(buf.subarray(8, 8 + len))), from = 8 + len;
    j.urls = head.files.map(f => `${base}${f.file}`);
    for (const f of head.files) register(`${base}${f.file}`, URL.createObjectURL(new Blob([buf.subarray(from + f.offset, from + f.offset + f.bytes)], { type: f.type })));
    return true;
  }
  // No pack: each file into the browser's cache.
  async function oneByOne(j, m, signal) {
    const list = (m.files || []).filter(f => f?.file).map(f => small() && f.small?.file ? f.small : f);
    j.total = list.reduce((s, f) => s + (f.bytes || 0), 0);
    const left = [...list];
    const worker = async () => {
      while (!signal.aborted && left.length) {
        const f = left.shift();
        try { const r = await fetch(`${base}${f.file}`, { signal }); if (r.ok) await r.arrayBuffer(); } catch {}
        j.got += f.bytes || 0;
      }
    };
    await Promise.all(Array.from({ length: parallel }, worker));
  }
  async function pump() {
    if (running) return;
    while (queue.length) {
      const j = queue.shift();
      if (j.done) continue;
      running = j; j.controller = new AbortController(); j.got = 0;
      const { signal } = j.controller;
      try {
        const m = await manifest(j.id, signal);
        // On the website always the pack, never the small files (the person: 「不是傳180小檔！打包」):
        // a pack that fails is asked for again. One by one only where there is no pack (the apps,
        // reading their own files).
        const hasPack = Boolean(packs && (small() ? m?.packSmall : m?.pack)?.file);
        let ok = false;
        for (let tries = 0; m && hasPack && !ok && tries < PACK_TRIES; tries++) {
          if (tries) await wait(1000 * tries);
          if (signal.aborted) throw new Error('aborted');
          ok = await viaPack(j, m, signal).catch(e => { if (signal.aborted) throw e; return false; });
          if (!ok) j.got = 0;
        }
        if (m && !hasPack) await oneByOne(j, m, signal);
        if (!signal.aborted) { j.done = true; j.resolve(j); }
      } catch {
        if (!signal.aborted) { j.done = true; j.resolve(j); }
      }
      running = null;
    }
  }
  function enqueue(ids, first) {
    const list = ids.map(job).filter(j => !j.done);
    for (const j of list) { const i = queue.indexOf(j); if (i >= 0) queue.splice(i, 1); }
    if (first) {
      queue.unshift(...list.filter(j => j !== running));
      // Another level downloading: stop it, it goes on after this one.
      if (running && !list.includes(running)) { const was = running; was.controller.abort(); queue.splice(list.length, 0, was); }
    } else queue.push(...list.filter(j => j !== running));
    pump();
  }
  // The level she walks to: first. Resolves when its files are here (or failed: then the loaders
  // ask for them themselves).
  function start(level) {
    if (!fetch || !base || !level) return undefined;
    const ids = idsOf(level); current = ids;
    enqueue(ids, true);
    return Promise.all(ids.map(id => job(id).promise)).then(() => state());
  }
  // Levels to have ready (entering the map: the next two), after whatever is downloading.
  function ahead(levels) {
    if (!fetch || !base) return;
    enqueue(levels.flatMap(idsOf), false);
  }
  // How far the level last asked for is: bytes here / bytes in all.
  function state() {
    const list = current.map(id => jobs.get(id)).filter(Boolean);
    if (!list.length) return null;
    return { got: list.reduce((s, j) => s + (j.done ? Math.max(j.got, j.total) : j.got), 0), total: list.reduce((s, j) => s + j.total, 0), done: list.every(j => j.done) };
  }
  // Only these levels' packs (and the level last asked for) stay; the rest are let go.
  function keep(levels) {
    const kept = new Set([...current, ...(levels || []).flatMap(idsOf)]);
    for (const [id, j] of jobs) {
      if (kept.has(id) || !j.done || !j.urls?.length || j === running || queue.includes(j)) continue;
      forget(j.urls); jobs.delete(id);
    }
  }
  return { start, ahead, keep, state, stop() {} };
}
