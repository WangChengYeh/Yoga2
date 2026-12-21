// 網路・我們的主機 (docs/MODULES.md): the one way the app talks to the host on the person's Mac (report-server/): where it is now, sending it
// something, asking it something, taking a file from it. Its address changes whenever its tunnel starts again (issue 251), so it is read from the
// file GitHub Pages serves (HOST_FILE) each time it is older than a few minutes; `fixed` is an address set by hand (?report=, the page's data-report-url).
import { playerId } from './player.js?v=0.19.113';

// Where the address is read: a plain JSON file GitHub Pages serves ({ url, urls, at }; report-server/tunnel.py writes it at the
// root of main). Not api.github.com (the branch report-url): without a token it answers 60 times an hour for each address, and
// people behind one network, an App Store reviewer among them, were turned away (the person, 2026-12-21; review 2.1).
export const HOST_FILE = 'https://wangchengyeh.github.io/Yoga2/report-url.json';
/** What a published file says: the plain file, or GitHub's API answer with it inside (content, base64): an older host, a test. */
export const publishedIn = (j, atob = s => globalThis.atob(s)) => (typeof j?.content === 'string' ? JSON.parse(decodeURIComponent(escape(atob(j.content.replace(/\s/g, ''))))) : j || {});
const FRESH = 3 * 60 * 1000;
// Every address a host was asked at, in this page: a call to our own host is not a file from outside (the iPhone self-test's
// 「every file from inside the app」 counted the look-up of the host's address as one, 2026-12-20).
const asked = new Set([HOST_FILE]);
/** True for a request to our host or for its address: the app's only calls outside itself. */
export const isHostCall = url => [...asked].some(a => String(url).startsWith(a));
/** What every request to the host carries because of where it is: behind ngrok (the person, 2026-12-19: 「Add ngrok」), a header so ngrok's free
 *  plan answers with the host and not its warning page. The one rule, for 回報問題 too. */
export const hostHeaders = base => { try { return /(^|\.)ngrok(-free)?\.(app|dev|io)$/.test(new URL(base).hostname) ? { 'ngrok-skip-browser-warning': '1' } : {}; } catch { return {}; } };

export function createHost({ fixed = '', file = HOST_FILE, fetch = (...a) => globalThis.fetch(...a), atob = s => globalThis.atob(s), now = () => Date.now(), player = () => playerId() } = {}) {
  // known: the addresses that answered when last published (report-url.json urls, ngrok first; url alone from an older host), issue 「2 tunnels」.
  let known = [], at = -Infinity, answered = '';
  async function addresses(again = false) {
    if (fixed) { asked.add(fixed.replace(/\/$/, '') + '/'); return [fixed.replace(/\/$/, '')]; } if (known.length && !again && now() - at < FRESH) return known;
    try {
      const r = await fetch(file, { cache: 'no-store' }); if (!r.ok) return known; const j = publishedIn(await r.json(), atob);
      const list = (Array.isArray(j.urls) && j.urls.length ? j.urls : [j.url]).map(u => { try { const x = new URL(u); return x.protocol === 'https:' ? x.origin : ''; } catch { return ''; } }).filter(Boolean);
      if (list.length) { known = list; at = now(); for (const a of list) asked.add(a + '/'); }
    } catch { /* keeps the last ones */ }
    return known;
  }
  const address = async (again = false) => (await addresses(again))[0] || '';
  // Each address known, in order; then each read anew: a tunnel may have gone, or started again under a new name, in between.
  const gone = r => [502, 503, 504, 530].includes(r.status) || Boolean(r.headers?.get?.('ngrok-error-code'));
  async function reach(path, options) {
    let last = null; const tried = new Set();
    for (const again of [false, true]) {
      for (const base of await addresses(again)) {
        if (tried.has(base)) continue; tried.add(base);
        try { const r = await fetch(base + path, { ...options, headers: { ...hostHeaders(base), ...(options.headers || {}) } }); if (!gone(r)) { answered = base; return r; } last = new Error(`HTTP ${r.status} from ${base}`); } catch (error) { last = error; }
      }
    }
    throw last || new Error('the host is not there');
  }
  return {
    address,
    /** The first address whose host answers now (for 回報問題, which sends once); '' when none does. */
    async live() { try { await reach('/api/status', { cache: 'no-store' }); return answered; } catch { return ''; } },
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
