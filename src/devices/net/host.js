// 網路・我們的主機 (docs/MODULES.md): the one way the app talks to the host on the person's Mac (report-server/): where it is now, sending it
// something, asking it something, taking a file from it. Its address changes whenever its tunnel starts again (issue 251), so it is read from the
// file on the branch report-url (HOST_FILE) each time it is older than a few minutes; `fixed` is an address set by hand (?report=, the page's data-report-url).
import { playerId, playerKey } from './player.js?v=0.21.14';

// Where the address is read: a plain JSON file ({ url, urls, at }; report-server/tunnel.py writes it) alone on the branch report-url, as GitHub
// gives out raw files: no limit of 60 an hour as api.github.com has without a token (people behind one network, an App Store reviewer among
// them, were turned away; the person, 2026-12-21; review 2.1). Not a file on main (issue 2079): the web page is published from main, and a
// program that is open to the internet writes nothing there.
export const HOST_FILE = 'https://raw.githubusercontent.com/WangChengYeh/Yoga2/report-url/report-url.json';
// The backup (#1608): the same file through GitHub's API (60 an hour for each address), which is never minutes old as the raw one may be. Read only
// when the raw file is not there or says nothing, or when no address it gave answers.
export const HOST_FILE_BACKUP = 'https://api.github.com/repos/WangChengYeh/Yoga2/contents/report-url.json?ref=report-url';
/** What a published file says: the plain file, or GitHub's API answer with it inside (content, base64): an older host, a test. */
export const publishedIn = (j, atob = s => globalThis.atob(s)) => (typeof j?.content === 'string' ? JSON.parse(decodeURIComponent(escape(atob(j.content.replace(/\s/g, ''))))) : j || {});
const FRESH = 3 * 60 * 1000;
// Every address a host was asked at, in this page: a call to our own host is not a file from outside (the iPhone self-test's
// 「every file from inside the app」 counted the look-up of the host's address as one, 2026-12-20).
const asked = new Set([HOST_FILE, HOST_FILE_BACKUP]);
/** True for a request to our host or for its address: the app's only calls outside itself. */
export const isHostCall = url => [...asked].some(a => String(url).startsWith(a));
/** What every request to the host carries because of where it is: behind ngrok (the person, 2026-12-19: 「Add ngrok」), a header so ngrok's free
 *  plan answers with the host and not its warning page. The one rule, for 回報問題 too. */
export const hostHeaders = base => { try { return /(^|\.)ngrok(-free)?\.(app|dev|io)$/.test(new URL(base).hostname) ? { 'ngrok-skip-browser-warning': '1' } : {}; } catch { return {}; } };

/** Issue 2080: an address read from the published file is taken only when it is one of the two tunnels the host opens (report-server/tunnel.py: ngrok,
 *  Cloudflare), so whoever could change that file could still not send the page to a server of any name. An address set by hand is the person's own. */
export const isTunnel = url => { try { const u = new URL(url); return u.protocol === 'https:' && !u.port && /^[a-z0-9-]+\.(ngrok(-free)?\.(app|dev|io)|trycloudflare\.com)$/.test(u.hostname); } catch { return false; } };

/** #1595: the host's address file gives up after this long, so a café Wi-Fi's sign-in page cannot hold 回報問題 for minutes. */
export const HOST_READ_MS = 12000;
/** #1665: how long a request to the host waits for its answer to begin (a slow host, a tunnel that hangs) before 「主機沒有回應」.
 *  Only the wait for the answer: once it begins the clock stops, so a large file taken is never cut off. What is sent goes out
 *  before the answer can begin, so it gets time of its own: SEND_BYTES_MS bytes each millisecond (50 KB a second, a slow phone). */
export const HOST_ANSWER_MS = 60000, SEND_BYTES_MS = 50;
const sizeOf = body => Number(body?.size ?? body?.byteLength ?? body?.length) || 0;
export const NO_ANSWER = '主機沒有回應';
// What ends an answer that has begun: 「正在傳送回報…」 stood there for ever when the host stopped in the middle of its words (issue 2391).
const stops = new WeakMap();
const orLate = async (answer, work, ms) => {
  let timer; const late = new Promise((_, no) => { timer = setTimeout(() => { no(new Error(NO_ANSWER)); stops.get(answer)?.abort(); }, ms); });
  try { return await Promise.race([work, late]); } finally { clearTimeout(timer); }
};
/** What a small answer says, whole: {} when it is no JSON; NO_ANSWER when the rest of it does not come. */
export const saidBy = (answer, ms = HOST_ANSWER_MS) => orLate(answer, answer.json().catch(() => ({})), ms);
/** fetch, giving up when no answer has begun within ms (#1665). The one way every request to the host waits. */
export async function untilAnswer(fetch, url, options = {}, ms = HOST_ANSWER_MS) {
  const stop = typeof AbortController === 'function' ? new AbortController() : null; let late = false;
  const timer = stop ? setTimeout(() => { late = true; stop.abort(); }, ms + Math.ceil(sizeOf(options.body) / SEND_BYTES_MS)) : null;
  try { const answer = await fetch(url, stop ? { ...options, signal: stop.signal } : options); if (stop && answer && typeof answer === 'object') stops.set(answer, stop); return answer; }
  catch (error) { throw late ? new Error(NO_ANSWER) : error; }
  finally { clearTimeout(timer); }
}
export function createHost({ fixed = '', file = HOST_FILE, backup = file === HOST_FILE ? HOST_FILE_BACKUP : '', fetch = (...a) => globalThis.fetch(...a), atob = s => globalThis.atob(s), now = () => Date.now(), player = () => playerId(), key = () => playerKey() } = {}) {
  // known: the addresses that answered when last published (report-url.json urls, ngrok first; url alone from an older host), issue 「2 tunnels」.
  let known = [], at = -Infinity, answered = '';
  const origins = j => (Array.isArray(j.urls) && j.urls.length ? j.urls : [j.url]).filter(isTunnel).map(u => new URL(u).origin);
  async function read(from) { try { const r = await fetch(from, { cache: 'no-store', ...(globalThis.AbortSignal?.timeout ? { signal: AbortSignal.timeout(HOST_READ_MS) } : {}) }); return r.ok ? origins(publishedIn(await r.json(), atob)) : []; } catch { return []; } }
  async function addresses(again = false) {
    if (fixed) { asked.add(fixed.replace(/\/$/, '') + '/'); return [fixed.replace(/\/$/, '')]; } if (known.length && !again && now() - at < FRESH) return known;
    let list = await read(file);
    // again: none of the known ones answered. The raw file may be five minutes old; the backup is not.
    if (backup && (!list.length || again)) list = [...new Set([...list, ...await read(backup)])];
    if (list.length) { known = list; at = now(); for (const a of list) asked.add(a + '/'); }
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
        try { const r = await untilAnswer(fetch, base + path, { ...options, headers: { ...hostHeaders(base), ...(options.headers || {}) } }); if (!gone(r)) { answered = base; return r; } last = new Error(`HTTP ${r.status} from ${base}`); } catch (error) { last = error; }
      }
    }
    throw last || new Error('the host is not there');
  }
  return {
    address,
    /** The first address whose host answers now (for 回報問題, which sends once); '' when none does. */
    async live() { try { await reach('/api/status', { cache: 'no-store' }); return answered; } catch { return ''; } },
    /** → { status, data } (data: what it answered, {} when that was no JSON). Every request says whose it is (X-Player-Id, issue 1084); what makes or
     *  changes a player's things carries this device's key too (X-Player-Key, issue 2088). */
    async send(path, body, headers = {}) { const me = player(), mine = me && /^\/api\/(building|outfit|player|nightclub)(\/|$)/.test(path) ? key() : ''; const r = await reach(path, { method: 'POST', body, headers: { ...(me ? { 'X-Player-Id': me } : {}), ...(mine ? { 'X-Player-Key': mine } : {}), ...headers } }); return { status: r.status, data: await saidBy(r) }; },
    async ask(path) { const r = await reach(path, { cache: 'no-store' }); return { status: r.status, data: await saidBy(r) }; },
    /** A file of the host's, whole; onProgress({ got, total }). */
    async take(path, { onProgress = () => {} } = {}) {
      const r = await reach(path, {}); if (!r.ok) throw new Error(`HTTP ${r.status}`); const total = Number(r.headers.get('content-length')) || 0, reader = r.body?.getReader?.(); if (!reader) return new Uint8Array(await r.arrayBuffer());
      const parts = []; let got = 0; for (;;) { const { done, value } = await orLate(r, reader.read(), HOST_ANSWER_MS); /* a large file has all the time it needs, as long as some of it comes */ if (done) break; parts.push(value); got += value.length; onProgress({ got, total }); }
      const all = new Uint8Array(got); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; } return all;
    },
  };
}
