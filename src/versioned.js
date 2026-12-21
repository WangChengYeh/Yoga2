// The release's version on a file the page fetches from its own site (the person, 2026-12-14: after 點版號更新 some
// files were new and some old). The page, its code and its styles carry ?v= already (prepare-release.mjs); the
// coach GLB, the show manifests, the packs and the show music did not, and the browser kept them up to 10 min
// (GitHub Pages: max-age=600), so a new page could run with an old coach or an old venue. Other sites' files
// (the AI model, MediaPipe) are left as they are.
import { APP_VERSION } from './release.js?v=0.19.121';
export function versioned(url, version = APP_VERSION, here = globalThis.location?.href) {
  const text = String(url);
  if (/^(blob|data):/i.test(text)) return text;
  if (/^[a-z]+:\/\//i.test(text) && here && new URL(text).origin !== new URL(here).origin) return text;
  if (/[?&]v=/.test(text)) return text;
  return `${text}${text.includes('?') ? '&' : '?'}v=${version}`;
}

/**
 * The files this page loaded from its own site whose version is not the page's (or that have none): what to look
 * at when a report says new and old were mixed. The page itself and its icon carry none and are left out.
 */
export function staleFiles({ entries = globalThis.performance?.getEntriesByType?.('resource') || [], here = globalThis.location?.href, version = APP_VERSION } = {}) {
  if (!here) return [];
  const own = new URL(here).origin, out = [];
  for (const e of entries) {
    let u; try { u = new URL(e.name); } catch { continue; }
    if (u.origin !== own || /favicon|report-url|version\.json/.test(u.pathname)) continue;
    const v = u.searchParams.get('v') || u.searchParams.get('version');
    if (/^h-[0-9a-f]+$/.test(v || '')) continue; // stamped with its own content (the coach, issue 761)
    if (v !== version) out.push({ path: u.pathname, v: v || null, cached: e.transferSize === 0 && e.decodedBodySize > 0 });
  }
  return out.slice(0, 40);
}
