// 網路・存檔 (docs/MODULES.md): the files the net brought, kept in this browser piece by piece as they arrive. A page
// that is closed or killed half way goes on from the pieces next time (issues 761, 762). Only files whose address
// changes with their content (a hash, `h-…`, as its version), or that the caller says never change, are kept.
// No room, no right to store, or no Cache API: nothing is kept and everything still works.
export const PIECE = 1024 * 1024;
const NAME = 'yoga2-files', OLD = 'yoga2-coach'; // OLD: v0.17.107 kept Luna whole there
const key = (url, i) => `${url}${url.includes('?') ? '&' : '?'}net-piece=${i}`;
const bare = url => String(url).split('?')[0];

export function createStore({ caches = globalThis.caches, base = globalThis.location?.href } = {}) {
  const full = url => { try { return new URL(url, base).href; } catch { return String(url); } };
  let opened = null;
  const open = () => opened ||= Promise.resolve(caches?.open(NAME)).catch(() => null);
  return {
    /** What is here of a file: { data, whole, old (kept the earlier way) }. */
    async load(url) {
      const at = full(url), parts = []; let size = 0, whole = false, old = false;
      try {
        const cache = await open(); if (!cache) return null;
        for (let i = 0; !whole; i++) {
          const hit = await cache.match(key(at, i)); if (!hit) break;
          const part = new Uint8Array(await hit.arrayBuffer()), last = hit.headers.get('x-last') === '1';
          if (!part.length || (!last && part.length !== PIECE)) break;
          parts.push(part); size += part.length; whole = last;
        }
        if (!parts.length) {
          const hit = await caches.open(OLD).then(c => c.match(at)).catch(() => null);
          if (hit) { parts.push(new Uint8Array(await hit.arrayBuffer())); size = parts[0].length; whole = old = true; }
        }
      } catch { return null; }
      if (!size) return null;
      const data = new Uint8Array(size); let to = 0; for (const p of parts) { data.set(p, to); to += p.length; }
      return { data, whole, old };
    },
    /** Piece i of a file; the first one lets go of other versions of the same file. False when it could not be kept. */
    async put(url, i, bytes, last) {
      const at = full(url);
      try {
        const cache = await open(); if (!cache) return false;
        if (i === 0) for (const r of await cache.keys()) if (bare(r.url) === bare(at) && !r.url.startsWith(at)) await cache.delete(r);
        await cache.put(key(at, i), new Response(bytes, { headers: { 'content-type': 'application/octet-stream', 'x-last': last ? '1' : '0' } }));
        if (last) await caches.delete?.(OLD);
        return true;
      } catch { return false; }
    },
    async clear(url) {
      const at = full(url);
      try { const cache = await open(); for (const r of await cache?.keys() || []) if (r.url.startsWith(at)) await cache.delete(r); await caches.open(OLD).then(c => c.delete(at)); } catch { /* nothing kept */ }
    },
  };
}
