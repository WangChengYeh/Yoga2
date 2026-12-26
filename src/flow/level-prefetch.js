import { versioned } from '../versioned.js?v=0.20.103';
import { net as theNet, createNet, NOW, LATER } from '../devices/net/index.js?v=0.20.103';
// Download a level's files ahead (the person, 2026-12-12: 「預抓，進地圖就抓第一關，預抓兩關」「你要打包！」).
// On the website each venue and show is one pack (packs/<id>.bin, phone: <id>.s.bin, written by
// scripts/pack-bundles.mjs): one download instead of 180 small files. Its files are kept as blob:
// URLs (show-kit/packed.js) that the venue's loaders read at the door. The download itself is the net's
// (devices/net): it goes on after a break, and a pack pushed back keeps what it has. A pack that will not
// come at all is `failed` (start() says so, the door tells the person); walking there again goes on. Only without packs (the apps, whose files are on the device) the files
// are read one by one, `parallel` at a time.
// One download at a time, in order: start(level) puts that level first (the one she walks to),
// ahead(levels) queues levels after it. A download pushed back by start() goes on later.
// Progress is in bytes, from the manifests (public/shows/<id>/manifest.json).
// The blob: URLs a pack made are this file's (issue 678: nothing ever let them go, so every level played stayed in
// memory): keep(levels) frees every pack not of those levels and not of the level last asked for (forget(urls),
// show-kit/packed.js); a level freed is downloaded again when she walks to it.
// withFiles: the ids that have a manifest (levels/index.js WITH_FILES); another one is never asked for (issue 814).
export function levelPrefetch({ base, packs = null, withFiles = null, wait = null, fetch = null, net = fetch ? createNet({ fetch, caches: null, waits: [1000, 2000], ...(wait ? { wait } : {}) }) : theNet, parallel = 20, small = () => false, register = () => {}, forget = () => {}, Blob = globalThis.Blob, URL = globalThis.URL } = {}) {
  const jobs = new Map(), queue = [];
  let running = null, current = [];
  const idsOf = level => [...new Set([level?.venue, level?.show].filter(id => id && (!withFiles || withFiles.includes(id))))];
  function job(id) {
    if (!jobs.has(id)) {
      const j = { id, got: 0, total: 0, done: false, controller: null };
      j.promise = new Promise(resolve => { j.resolve = resolve; });
      jobs.set(id, j);
    }
    return jobs.get(id);
  }
  async function manifest(id, signal) {
    return net.json(versioned(`${base}${id}/manifest.json`), { signal });
  }
  // A pack is asked for by its own hash (the manifest has it): a new version of the app does not bring the same pack again.
  const packOf = m => packs && (small() ? m?.packSmall : m?.pack);
  const packUrl = p => versioned(`${packs}${p.file}`, ...(p.sha256 ? [`h-${p.sha256.slice(0, 12)}`] : []));
  // The pack: read as it arrives (progress), then cut into its files.
  async function viaPack(j, p, signal) {
    j.total = p.bytes; j.sooner = () => net.sooner?.(packUrl(p), NOW);
    const buf = new Uint8Array(await net.get(packUrl(p), { priority: j.first ? NOW : LATER, bytes: p.bytes, signal, what: 'Pack', onProgress: ({ got }) => { j.got = got; } }));
    j.got = buf.length;
    if (String.fromCharCode(...buf.subarray(0, 4)) !== 'YPK1') throw new Error(`${p.file} is not a pack`);
    const len = new DataView(buf.buffer, buf.byteOffset + 4, 4).getUint32(0, true);
    const head = JSON.parse(new TextDecoder().decode(buf.subarray(8, 8 + len))), from = 8 + len;
    j.urls = head.files.map(f => `${base}${f.file}`);
    for (const f of head.files) register(`${base}${f.file}`, URL.createObjectURL(new Blob([buf.subarray(from + f.offset, from + f.offset + f.bytes)], { type: f.type })));
  }
  // No pack: each file into the browser's cache.
  async function oneByOne(j, m, signal) {
    const list = (m.files || []).filter(f => f?.file).map(f => small() && f.small?.file ? f.small : f);
    j.total = list.reduce((s, f) => s + (f.bytes || 0), 0);
    const left = [...list];
    const worker = async () => {
      while (!signal.aborted && left.length) {
        const f = left.shift();
        try { const r = await net.small(`${base}${f.file}`, { signal, tries: 1 }); if (r.ok) await r.arrayBuffer(); } catch {}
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
        // On the website always the pack, never the small files (the person: 「不是傳180小檔！打包」). One by one
        // only where there is no pack (the apps, reading their own files).
        const p = packOf(m);
        if (p?.file && Blob && URL?.createObjectURL) await viaPack(j, p, signal);
        else if (m) await oneByOne(j, m, signal);
        if (!signal.aborted) { j.done = true; j.resolve(j); }
      } catch (error) {
        // It did not come: said, and forgotten, so the next start() asks again (the net still has its part).
        if (!signal.aborted) { j.failed = error; j.done = true; jobs.delete(j.id); j.resolve(j); }
      }
      running = null;
    }
  }
  function enqueue(ids, first) {
    const list = ids.map(job).filter(j => !j.done);
    for (const j of list) { j.first ||= first; if (first && j === running) j.sooner?.(); } // coming already, asked for ahead: now she waits at its door
    for (const j of list) { const i = queue.indexOf(j); if (i >= 0) queue.splice(i, 1); }
    if (first) {
      queue.unshift(...list.filter(j => j !== running));
      // Another level downloading: stop it, it goes on after this one. Only for something to download: a level with no files
      // (or all here already) stops nothing (all-test: walking into 角色扮演館, drawn by code, stopped the next level's pack ahead,
      // and it came twice).
      if (list.length && running && !list.includes(running)) { const was = running; was.controller.abort(); queue.splice(list.length, 0, was); }
    } else queue.push(...list.filter(j => j !== running));
    pump();
  }
  // The level she walks to: first. Resolves when its files are here (or failed: then the loaders
  // ask for them themselves).
  function start(level) {
    if (!base || !level) return undefined;
    const ids = idsOf(level); current = ids;
    enqueue(ids, true);
    const list = ids.map(job);
    return Promise.all(list.map(j => j.promise)).then(() => ({ got: 0, total: 0, done: true, ...state(), failed: list.find(j => j.failed)?.failed || null }));
  }
  // Levels to have ready (entering the map: the next two), after whatever is downloading.
  function ahead(levels) {
    if (!base) return;
    enqueue(levels.flatMap(idsOf), false);
  }
  // Long before (still in the yoga hall): the levels' packs into the browser's store, nothing opened, nothing held in
  // memory; start() then finds them there. Only where packs come over the web and can be kept.
  async function stock(levels) {
    if (!base || !packs || !net.diagnostics.storing) return;
    for (const id of new Set(levels.flatMap(idsOf))) { const p = packOf(await manifest(id).catch(() => null)); if (p?.sha256 && !jobs.has(id)) net.ahead(packUrl(p), { priority: LATER, bytes: p.bytes, what: 'Pack' }); }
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
  return { start, ahead, stock, keep, state, stop() {} };
}
