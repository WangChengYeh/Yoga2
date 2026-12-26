// The files that came in a level's pack (level-prefetch.js): their address on the site → a blob:
// URL holding the bytes. show-kit/scan.js loads through `fromPack`, so the venue's loaders read the
// pack instead of asking the network file by file. Small on purpose: the town loads it at start.
import { shared } from './shared.js?v=0.20.102';
export const packed = shared('packed', () => new Map());
const absolute = url => { try { return new URL(url, globalThis.document?.baseURI || globalThis.location?.href).href; } catch { return url; } };
// Owned by count (issue 678, second review): two packs can hold the same file (a shared texture). Each register adds
// one holder, each forget takes one away; only the last one revokes the blob. A second copy of a file already held is
// revoked at once, never handed out, so a loader reading the first copy keeps it.
const holders = shared('packed.holders', () => new Map());
export const register = (url, blobUrl) => {
  const k = absolute(url);
  if (packed.has(k)) { holders.set(k, holders.get(k) + 1); if (blobUrl !== packed.get(k)) globalThis.URL?.revokeObjectURL?.(blobUrl); return; }
  packed.set(k, blobUrl); holders.set(k, 1);
};
export const fromPack = url => packed.get(absolute(url)) || url;
export const forget = urls => {
  for (const u of urls) {
    const k = absolute(u), n = holders.get(k); if (!n) continue;
    if (n > 1) { holders.set(k, n - 1); continue; }
    globalThis.URL?.revokeObjectURL?.(packed.get(k)); packed.delete(k); holders.delete(k);
  }
};
