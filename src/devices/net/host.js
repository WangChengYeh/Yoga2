// 網路・我們的主機 (docs/MODULES.md): the one way the app talks to the host on the person's Mac (report-server/): where it is now, sending it
// something, asking it something, taking a file from it. Its address changes whenever its tunnel starts again (issue 251), so it is read from the
// branch report-url each time it is older than a few minutes; `fixed` is an address set by hand (?report=, the page's data-report-url).
import { playerId } from './player.js?v=0.18.100';

export const HOST_FILE = 'https://api.github.com/repos/WangChengYeh/Yoga2/contents/report-url.json?ref=report-url';
const FRESH = 3 * 60 * 1000;
/** What every request to the host carries because of where it is: behind ngrok (the person, 2026-12-19: 「Add ngrok」), a header so ngrok's free
 *  plan answers with the host and not its warning page. The one rule, for 回報問題 too. */
export const hostHeaders = base => { try { return /(^|\.)ngrok(-free)?\.(app|dev|io)$/.test(new URL(base).hostname) ? { 'ngrok-skip-browser-warning': '1' } : {}; } catch { return {}; } };

export function createHost({ fixed = '', file = HOST_FILE, fetch = (...a) => globalThis.fetch(...a), atob = s => globalThis.atob(s), now = () => Date.now(), player = () => playerId() } = {}) {
  let known = '', at = -Infinity;
  async function address(again = false) {
    if (fixed) return fixed.replace(/\/$/, ''); if (known && !again && now() - at < FRESH) return known;
    try { const r = await fetch(file, { cache: 'no-store' }); if (!r.ok) return known; const j = await r.json(), u = new URL(JSON.parse(decodeURIComponent(escape(atob(String(j.content || '').replace(/\s/g, ''))))).url); if (u.protocol === 'https:') { known = u.origin; at = now(); } } catch { /* keeps the last one */ }
    return known;
  }
  // One try at the address known, one more at the address read anew: the tunnel may have started again in between.
  async function reach(path, options) {
    let last = null;
    for (const again of [false, true]) { const base = await address(again); if (!base) continue; try { return await fetch(base + path, { ...options, headers: { ...hostHeaders(base), ...(options.headers || {}) } }); } catch (error) { last = error; } }
    throw last || new Error('the host is not there');
  }
  return {
    address,
    /** → { status, data } (data: what it answered, {} when that was no JSON). Every request says whose it is (X-Player-Id, issue 1084). */
    async send(path, body, headers = {}) { const me = player(); const r = await reach(path, { method: 'POST', body, headers: { ...(me ? { 'X-Player-Id': me } : {}), ...headers } }); return { status: r.status, data: await r.json().catch(() => ({})) }; },
    async ask(path) { const r = await reach(path, { cache: 'no-store' }); return { status: r.status, data: await r.json().catch(() => ({})) }; },
    /** A file of the host's, whole; onProgress({ got, total }). */
    async take(path, { onProgress = () => {} } = {}) {
      const r = await reach(path, {}); if (!r.ok) throw new Error(`HTTP ${r.status}`); const total = Number(r.headers.get('content-length')) || 0, reader = r.body?.getReader?.(); if (!reader) return new Uint8Array(await r.arrayBuffer());
      const parts = []; let got = 0; for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; onProgress({ got, total }); }
      const all = new Uint8Array(got); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; } return all;
    },
  };
}
