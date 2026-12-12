// The files that came in a level's pack (level-prefetch.js): their address on the site → a blob:
// URL holding the bytes. show-kit/scan.js loads through `fromPack`, so the venue's loaders read the
// pack instead of asking the network file by file. Small on purpose: the town loads it at start.
export const packed = new Map();
const absolute = url => { try { return new URL(url, globalThis.document?.baseURI || globalThis.location?.href).href; } catch { return url; } };
export const register = (url, blobUrl) => { packed.set(absolute(url), blobUrl); };
export const fromPack = url => packed.get(absolute(url)) || url;
export const forget = urls => { for (const u of urls) { const k = absolute(u), b = packed.get(k); if (b) { packed.delete(k); globalThis.URL?.revokeObjectURL?.(b); } } };
