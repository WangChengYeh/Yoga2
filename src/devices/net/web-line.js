// 網路・網頁和中轉站之間的線 (docs/REMOTE.md 「網頁版」, issues 2784, 2898): what ios/Yoga2/CloudLink.swift is in the iPhone app, for the web page. The page calls the relay
// (the repository MCPTunnelKit, docs/PROTOCOL.md there) and stays on the line, so an AI in the cloud works the page through it. Answers what devices/platform/cloud-switch.js asks,
// in the same words as the app: ask('cloud-look' | 'cloud-now' | 'cloud-on' | 'cloud-off' | 'cloud-code' | 'cloud-new-key' | 'cloud-forget', typed)
//   → { offered, way, ways, on, can, cannot, paired, up, url, ais, problem, leaving, code, lasts }     can: false where no relay takes this page; cannot: why, in plain words
// The relay hears nothing before the person agreed. On: only as long as this tab is open, and only while it is in front. The key is in this browser's storage, where another
// page of the same address could read it: it opens this line and nothing else, ends after 90 days unused, and 「全部登出、換 key」 or 「刪掉這個連線」 ends it at once.
import { frontOf } from '../display/front.js?v=0.20.132';
import { tr } from '../language/index.js?v=0.20.132';
import { tabSwitch } from '../platform/tab-visit.js?v=0.20.132';

const SITE = 'https://wangchengyeh.github.io', RELAY = 'https://relay.yoga3dcity.workers.dev'; // as in CloudLink.swift: the key goes to no address read from a file
const KEY = 'yoga2.web-relay.key', OLD = 'yoga2.web-line.key' /* the developer's own host's, till 2026-12-27 */, ON = 'yoga2.web-line.on', MOST = 64 << 10, TOGETHER = 8, STILL = 25000, SILENT = 60000, PATIENCE = 10000, WAITS = [1, 2, 5, 10, 30], ANSWER = 12000;
/** Our own page has the relay; a page on this computer only one it is told of, on this computer too (?relay=127.0.0.1:8787, for tests); any other page none. */
export function relayOf(location) {
  if (location?.origin === SITE) return RELAY;
  const named = /^(localhost|127\.0\.0\.1)$/.test(location?.hostname ?? '') && new URLSearchParams(location.search).get('relay'); return /^127\.0\.0\.1:\d{2,5}$/.test(named || '') ? `http://${named}` : '';
}
const NOT_GONE = '還沒刪掉：連不到中轉站。連上網路，再按一次「刪掉這個連線」。', LOST = '這個連線不能用了。再打開一次，會給一把新的 key，AI 要重新登入。';
const busy = JSON.stringify({ error: 'the page is loading; ask again in a few seconds' });

/** What is not done, with its reason, as an MCP answer (as CloudLink.swift has it): 503 alone tells the AI to ask again and again. */
export function refusal(body, why) {
  let asked = null; try { asked = JSON.parse(body); } catch { /* no JSON: an error without a number */ }
  if (asked && asked.id == null) return { status: 202, body: '' };
  const text = tr(why), modern = asked?.params?._meta?.['io.modelcontextprotocol/protocolVersion'] ? { resultType: 'complete' } : {};
  return { status: 200, body: JSON.stringify({ jsonrpc: '2.0', id: asked?.id ?? null, ...(asked?.method === 'tools/call' ? { result: { ...modern, content: [{ type: 'text', text }], isError: true } } : { error: { code: -32000, message: text } }) }) };
}
/** handle(request): the page's answers (flow/remote-http.js); agreed: the consent's mark, without which nothing opens; changed(): the menu shows something else now. */
export function createWebLine({ win, handle, agreed, changed = () => {}, host = relayOf(win.location), fetch = (...a) => globalThis.fetch(...a), Socket = win.WebSocket, front = frontOf(win.document, win), keys = () => win.localStorage, visit = () => win.sessionStorage, now = () => Date.now(), steady = () => performance.now(), setTimer = (f, ms) => setTimeout(f, ms), clearTimer = id => clearTimeout(id) }) {
  const read = (at, name) => { try { return at().getItem(name); } catch { return null; } }, write = (at, name, value) => { try { if (value) at().setItem(name, value); else at().removeItem(name); } catch { /* storage off: for this page only */ } };
  const kept = tabSwitch(win, ON, visit);
  let key = read(keys, KEY), on = kept.on, problem = '', line = null, up = false, tries = 0, again = null, pinging = null, heardAt = 0, answering = 0, code = null, ais = [], url = '', theirs = null /* the relay's clock, and this page's when it said it */; const had = new Set(); write(keys, OLD, '');
  let enrolling = false, leaving = false /* 「刪掉這個連線」: the key stays till the relay says that all is gone */, told = false, undeleted = false, patience = null;
  const state = () => ({ offered: true, way: 'relay', ways: ['relay'], on, can: Boolean(host), cannot: host ? '' : '這個網址沒有中轉站可以連。', paired: Boolean(key), up, ais, url, leaving, problem: undeleted ? NOT_GONE : problem, ...(code && code.until > now() ? { code: code.text, lasts: Math.round((code.until - now()) / 1000) } : {}) });
  const drop = () => { clearTimer(pinging); const was = line; line = null; up = false; if (was) { was.onopen = was.onmessage = was.onclose = null; try { was.close(); } catch { /* never opened */ } } };
  const hangUp = () => { clearTimer(again); again = null; drop(); };
  const turn = is => { on = is; kept.set(is); };
  const keep = k => { key = k; write(keys, KEY, k); };
  const send = (value, to = line) => { if (to && to === line && to.readyState === 1) to.send(JSON.stringify(value)); };
  /** The line broke: called again, each time a little later. */
  const gone = () => { drop(); told = false; problem = '中轉站連不到，會自己再試。'; changed(); if (!on && !leaving || front.away) return; clearTimer(again); again = setTimer(call, WAITS[Math.min(tries++, WAITS.length - 1)] * 1000); };
  function call() {
    if (!on && !leaving || !key || !host || front.away) return; hangUp(); let mine; try { mine = new Socket(`${host.replace(/^http/, 'ws')}/api/remote/web?device=${encodeURIComponent(key.split('.')[0])}`); } catch { return gone(); }
    line = mine; heardAt = now();
    mine.onopen = () => send({ key }, mine); // the first words, not in the address: that would stand in logs; the address has only which device it is
    mine.onmessage = event => { if (line === mine) heardAt = now(); let said; try { said = JSON.parse(event.data); } catch { return; } if (said && line === mine) heard(said, mine); };
    mine.onclose = () => { if (line === mine) gone(); };
    const ping = () => { if (line !== mine) return; if (now() - heardAt > SILENT) return gone(); if (mine.readyState === 1) mine.send('ping'); /* answered 「pong」 without waking the relay */ pinging = setTimer(ping, STILL); }; pinging = setTimer(ping, STILL);
  }
  function heard(said, mine) {
    heardAt = now();
    if (said.refused) { const asked = leaving; done(); hangUp(); code = null; ais = []; url = ''; turn(false); if (said.refused === 'moved') problem = '另一個分頁接手了，這裡關掉了。'; else { keep(''); problem = said.forgotten || asked ? '' : LOST; } return changed(); }
    up = true; tries = 0; problem = ''; if (leaving && !told) tellToForget();
    if (typeof said.id === 'string') return void answer(said, mine);
    if (typeof said.key === 'string') { keep(said.key); send({ do: 'has-key' }, mine); }
    if (typeof said.code === 'string') code = { text: said.code, until: now() + (Number(said.lasts) || 300) * 1000 };
    if (said.state) { if (Number.isFinite(said.state.now)) theirs = { now: said.state.now, at: steady() }; ais = Array.isArray(said.state.ais) ? said.state.ais : []; url = String(said.state.url || ''); if (url !== `${host}/mcp`) { turn(false); hangUp(); url = ''; problem = '中轉站的網址不對，已經關掉。'; } }
    changed();
  }
  /** A question of an AI's, to the page. Only MCP comes this way. */
  async function answer({ id, method, path, headers, body, expiresAt }, mine) {
    if (had.has(id)) return; had.add(id); if (had.size > 200) had.delete(had.values().next().value); // the same one is never done twice
    const no = () => send({ id, status: 503, type: 'application/json', body: busy }, mine), why = text => send({ id, type: 'application/json', ...refusal(body, text) }, mine);
    if (method !== 'POST' || path !== '/mcp' || typeof body !== 'string' || body.length > MOST) return why('這個網頁不收這樣的要求。');
    if (leaving) return why('正在刪掉這個連線。');
    if (theirs && Number(expiresAt) < theirs.now + steady() - theirs.at) return why('這件事到得太晚，沒有做。需要的話再說一次。');
    if (answering >= TOGETHER) return why('網頁正在忙別的要求，這件還沒有做。等幾秒再試。');
    answering++; try { const a = await handle({ method, path, headers: headers || {}, body, relay: true }); if (typeof a?.body !== 'string') return no(); send({ id, status: a.status, type: a.type || 'application/json', body: a.body }, mine); } catch { no(); } finally { answering--; }
  }
  /** The relay gives this browser a key of its own: nothing to type, no account. */
  async function enrol() {
    if (enrolling || key) return; enrolling = true; let status = 0, said = null;
    try { const r = await fetch(`${host}/api/remote/enrol`, { method: 'POST', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Web' }), ...(globalThis.AbortSignal?.timeout ? { signal: AbortSignal.timeout(ANSWER) } : {}) }); status = r.status; said = await r.json().catch(() => null); } catch { /* not reached */ }
    enrolling = false; if (!on) return;
    if (status === 200 && /^[\w-]{22}\.[\w-]{43}$/.test(said?.key) && said.url === `${host}/mcp`) { keep(said.key); problem = ''; tries = 0; call(); } // the address for the AI is the relay's own: another one is not taken
    else { turn(false); problem = status === 403 ? '現在不收新的連線，晚一點再試。' : status === 429 ? '試太多次了，一小時後再試。' : '連不到中轉站，請看網路，再打開一次。'; }
    changed();
  }
  const done = () => { leaving = false; clearTimer(patience); patience = null; }, tellToForget = () => { told = true; send({ do: 'forget' }); };
  /** As in the apps (#2898): off or away from the line it calls for this alone; not told in time that it is done, it says so and keeps the key. */
  function forget() {
    if (leaving) return; undeleted = false; problem = ''; code = null; if (!key) { turn(false); return hangUp(); }
    leaving = true; told = false; patience = setTimer(() => { if (!leaving) return; done(); undeleted = true; if (!on) hangUp(); changed(); }, PATIENCE); if (up) tellToForget(); else { tries = 0; call(); }
  }
  async function ask(what, typed) {
    switch (what) {
      case 'cloud-on': if (typed !== agreed || !host) break; turn(true); problem = ''; undeleted = false; tries = 0; if (key) call(); else void enrol(); break;
      case 'cloud-off': turn(false); if (!leaving) hangUp(); problem = ''; code = null; break;
      case 'cloud-code': code = null; send({ do: 'code' }); break;
      case 'cloud-new-key': code = null; if (up) send({ do: 'new-key' }); else problem = '連上中轉站才能換 key。'; break;
      case 'cloud-forget': forget(); break;
      case 'cloud-look': if (up) send({ do: 'state' }); else if (on && !line) { if (key) call(); else void enrol(); } break;
      default: // cloud-now
    }
    return state();
  }
  front.on({ away: hangUp, back() { if (on && kept.gone()) { turn(false); problem = ''; code = null; changed(); } tries = 0; call(); } }); call(); // on already: this is the page of another course, in the same tab
  return { ask, get on() { return on; } };
}
