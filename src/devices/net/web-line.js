// 網路・網頁和主機之間的線 (docs/REMOTE.md 「網頁版」, issue 2784): what ios/Yoga2/CloudLink.swift is in the iPhone app, for the web page. The page calls the owner's host
// (report-server/cloud_remote.py WebRemote) and stays on the line, so an AI in the cloud works the page through it. Answers what devices/platform/cloud-switch.js asks,
// in the same words as the app: ask('cloud-look' | 'cloud-now' | 'cloud-on' | 'cloud-off' | 'cloud-pair' | 'cloud-code' | 'cloud-new-key', typed)
//   → { offered, on, can, cannot, paired, up, url, ais, problem, code, lasts }     can: true | false | null (not asked yet); cannot: why, in plain words
// The host is asked nothing until the person looks at this choice ('cloud-look'). On: only as long as this tab is open, and only while it is in front. The key is in
// this browser's storage, where another page of the same address could read it: it opens this line and nothing else, ends after 30 days unused, and 「全部登出、換 key」 ends it at once.
import { hostHeaders } from './host.js?v=0.20.129';
import { frontOf } from '../display/front.js?v=0.20.129';
import { tr } from '../language/index.js?v=0.20.129';
import { tabSwitch } from '../platform/tab-visit.js?v=0.20.129';

const SITE = 'https://wangchengyeh.github.io', HOST = 'https://clad-unreached-thrill.ngrok-free.dev'; // as in CloudLink.swift: the key goes to no address read from a file
const KEY = 'yoga2.web-line.key', ON = 'yoga2.web-line.on', MOST = 64 << 10, TOGETHER = 8, STILL = 25000, SILENT = 60000, WAITS = [1, 2, 5, 10, 30], ANSWER = 12000;
/** Our own page has the host; a page on this computer only one it is told of, on this computer too (?cloud-host=127.0.0.1:8791, for tests); any other page none. */
export function hostOf(location) {
  if (location?.origin === SITE) return HOST;
  const named = /^(localhost|127\.0\.0\.1)$/.test(location?.hostname ?? '') && new URLSearchParams(location.search).get('cloud-host'); return /^127\.0\.0\.1:\d{2,5}$/.test(named || '') ? `http://${named}` : '';
}
const busy = JSON.stringify({ error: 'the page is loading; ask again in a few seconds' });

/** What is not done, with its reason, as an MCP answer (as CloudLink.swift has it): 503 alone tells the AI to ask again and again. */
export function refusal(body, why) {
  let asked = null; try { asked = JSON.parse(body); } catch { /* no JSON: an error without a number */ }
  if (asked && asked.id == null) return { status: 202, body: '' };
  const text = tr(why), modern = asked?.params?._meta?.['io.modelcontextprotocol/protocolVersion'] ? { resultType: 'complete' } : {};
  return { status: 200, body: JSON.stringify({ jsonrpc: '2.0', id: asked?.id ?? null, ...(asked?.method === 'tools/call' ? { result: { ...modern, content: [{ type: 'text', text }], isError: true } } : { error: { code: -32000, message: text } }) }) };
}
/** handle(request): the page's answers (flow/remote-http.js); agreed: the consent's mark, without which nothing opens; changed(): the menu shows something else now. */
export function createWebLine({ win, handle, agreed, changed = () => {}, host = hostOf(win.location), fetch = (...a) => globalThis.fetch(...a), Socket = win.WebSocket, front = frontOf(win.document, win), keys = () => win.localStorage, visit = () => win.sessionStorage, now = () => Date.now(), steady = () => performance.now(), setTimer = (f, ms) => setTimeout(f, ms), clearTimer = id => clearTimeout(id) }) {
  const read = (at, name) => { try { return at().getItem(name); } catch { return null; } }, write = (at, name, value) => { try { if (value) at().setItem(name, value); else at().removeItem(name); } catch { /* storage off: for this page only */ } };
  const kept = tabSwitch(win, ON, visit);
  let key = read(keys, KEY), on = kept.on, can = null, cannot = '', problem = '', line = null, up = false, tries = 0, again = null, pinging = null, heardAt = 0, answering = 0, code = null, ais = [], url = '', theirs = null /* the relay's clock, and this page's when it said it */; const had = new Set();
  const state = () => ({ offered: true, on, can: host ? Boolean(key) || can : false, cannot: !host ? '這個網址沒有主機可以連。' : key || can ? '' : cannot, paired: Boolean(key), up, ais, url, problem, ...(code && code.until > now() ? { code: code.text, lasts: Math.round((code.until - now()) / 1000) } : {}) });
  const drop = () => { clearTimer(pinging); const was = line; line = null; up = false; if (was) { was.onopen = was.onmessage = was.onclose = null; try { was.close(); } catch { /* never opened */ } } };
  const hangUp = () => { clearTimer(again); again = null; drop(); };
  const turn = is => { on = is; kept.set(is); };
  const keep = k => { key = k; write(keys, KEY, k); };
  const send = (value, to = line) => { if (to && to === line && to.readyState === 1) to.send(JSON.stringify(value)); };
  /** The line broke: called again, each time a little later. */
  const gone = () => { drop(); problem = '主機連不到，會自己再試。'; changed(); if (!on || front.away) return; clearTimer(again); again = setTimer(call, WAITS[Math.min(tries++, WAITS.length - 1)] * 1000); };
  function call() {
    if (!on || !key || !host || front.away) return; hangUp(); let mine; try { mine = new Socket(`${host.replace(/^http/, 'ws')}/api/remote/web`); } catch { return gone(); }
    line = mine; heardAt = now();
    mine.onopen = () => send({ key }, mine); // the first words, not in the address: that would stand in logs
    mine.onmessage = event => { let said; try { said = JSON.parse(event.data); } catch { return; } if (said && line === mine) heard(said, mine); };
    mine.onclose = () => { if (line === mine) gone(); };
    const ping = () => { if (line !== mine) return; if (now() - heardAt > SILENT) return gone(); send({ do: 'state' }, mine); pinging = setTimer(ping, STILL); }; pinging = setTimer(ping, STILL); // the host hangs up after 75 s of silence, and so does this end
  }
  function heard(said, mine) {
    heardAt = now();
    if (said.refused) { hangUp(); code = null; if (said.refused === 'moved') { turn(false); problem = '另一個分頁接手了，這裡關掉了。'; } else { keep(''); can = null; ais = []; problem = '這個瀏覽器的配對取消了，或太久沒有用。要再配對一次。'; } return changed(); }
    up = true; tries = 0; problem = '';
    if (typeof said.id === 'string') return void answer(said, mine);
    if (typeof said.key === 'string') { keep(said.key); send({ do: 'has-key' }, mine); }
    if (typeof said.code === 'string') code = { text: said.code, until: now() + (Number(said.lasts) || 300) * 1000 };
    if (said.state) { if (Number.isFinite(said.state.now)) theirs = { now: said.state.now, at: steady() }; ais = Array.isArray(said.state.ais) ? said.state.ais : []; url = String(said.state.url || ''); }
    changed();
  }
  /** A question of an AI's, to the page. Only MCP comes this way. */
  async function answer({ id, method, path, headers, body, expiresAt }, mine) {
    if (had.has(id)) return; had.add(id); if (had.size > 200) had.delete(had.values().next().value); // the same one is never done twice
    const no = () => send({ id, status: 503, type: 'application/json', body: busy }, mine), why = text => send({ id, type: 'application/json', ...refusal(body, text) }, mine);
    if (method !== 'POST' || path !== '/mcp' || typeof body !== 'string' || body.length > MOST) return why('這個網頁不收這樣的要求。');
    if (theirs && Number(expiresAt) < theirs.now + steady() - theirs.at) return why('這件事到得太晚，沒有做。需要的話再說一次。');
    if (answering >= TOGETHER) return why('網頁正在忙別的要求，這件還沒有做。等幾秒再試。');
    answering++; try { const a = await handle({ method, path, headers: headers || {}, body, relay: true }); if (typeof a?.body !== 'string') return no(); send({ id, status: a.status, type: a.type || 'application/json', body: a.body }, mine); } catch { no(); } finally { answering--; }
  }
  const asks = async (path, options = {}) => { const r = await fetch(host + path, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', ...options, headers: { ...hostHeaders(host), ...options.headers }, ...(globalThis.AbortSignal?.timeout ? { signal: AbortSignal.timeout(ANSWER) } : {}) }); return { status: r.status, said: await r.json().catch(() => null) }; };
  /** Is there such a way at the host? One from before 0.20.117, or one with it off, says 404. */
  async function look() { if (!host || key) return; try { const { status, said } = await asks('/api/remote/web'); can = status === 200 && said?.web === true; cannot = can ? '' : '還不能用：主機還沒有開給網頁版。'; } catch { can = false; cannot = '現在連不到主機。'; } }
  async function pair(typed) {
    try {
      const { status, said } = await asks('/api/remote/web/pair', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: String(typed).slice(0, 16) }) });
      if (status === 200 && typeof said?.key === 'string') { keep(said.key); problem = ''; tries = 0; call(); }
      else problem = status === 403 ? '配對碼不對，或過期了。配對碼是 Mac 產生的，不是登入碼；請在 Mac 上再產生一個。' : status === 429 ? '試太多次了，一小時後再試。' : status === 404 ? '主機還沒有開給網頁版。' : '連不到主機。';
    } catch { problem = '連不到主機。'; }
  }
  async function ask(what, typed) {
    switch (what) {
      case 'cloud-on': if (typed !== agreed || !host) break; turn(true); problem = ''; tries = 0; call(); break;
      case 'cloud-off': turn(false); hangUp(); problem = ''; code = null; break;
      case 'cloud-pair': if (on && host) await pair(typed ?? ''); break;
      case 'cloud-code': code = null; send({ do: 'code' }); break;
      case 'cloud-new-key': code = null; if (up) send({ do: 'new-key' }); else problem = '連上主機才能換 key。'; break;
      case 'cloud-look': if (up) send({ do: 'state' }); else if (on && !line) call(); else await look(); break;
      default: // cloud-now
    }
    return state();
  }
  front.on({ away: hangUp, back() { if (on && kept.gone()) { turn(false); problem = ''; code = null; changed(); } tries = 0; call(); } }); call(); // on already: this is the page of another course, in the same tab
  return { ask, get on() { return on; } };
}
