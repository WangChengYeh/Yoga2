// 裝置・讓 AI 操作的開關 (docs/REMOTE.md, issue 2271): the switch, the address and the key in the ⋯ menu. The app's native side owns all three
// (off until the person turns it on; the key is made on the phone and kept in its keychain) and answers the page:
//   iPhone  messageHandlers.yoga2Remote.postMessage({ do: 'look' | 'on' | 'off' | 'new-key' }) → { on, address, key, problem }
//   Android Yoga2RemoteNative.ask('look' | …, typed, number) → the same as JSON text; {"later":true}: it comes to window.__yoga2Remote.later(number, answer)
// An app without it, and the web page, show nothing. The key is covered until the person asks to see it, and never goes to a log or a report.
import { el } from '../display/dom.js?v=0.20.72';
import { askConsent, AGREED } from './ai-consent.js?v=0.20.72';
import { copyText } from '../display/copy-text.js?v=0.20.72';

export function remoteNative(win = globalThis.window) {
  const ios = win?.webkit?.messageHandlers?.yoga2Remote, android = win?.Yoga2RemoteNative;
  if (ios) return (what, typed) => ios.postMessage({ do: what, ...(typed ? { typed } : {}) });
  if (android?.ask) return async (what, typed) => { const number = ++numbers, now = JSON.parse(android.ask(what, typed || '', number)); return now?.later ? new Promise(done => waited.set(number, done)) : now; };
  return null;
}
// Android's bridge holds the page still while it answers: what takes seconds (pairing, a question to the Mac) comes later, by its number. The numbers do not begin
// at 1: an answer meant for the page before this one is nobody's.
let numbers = Date.now() % 1e9; const waited = new Map();
export const takeLater = (number, answer) => { const done = waited.get(number); waited.delete(number); done?.(answer); };
/** An answer given back by number, to an app whose WebView cannot wait for a promise (Android). */
export const giveAnswer = (id, answer, win = globalThis.window) => win?.Yoga2RemoteNative?.answer?.(id, JSON.stringify(answer));
/** What the person gives the AI: all it needs to begin. Only with an address: without one (no Wi-Fi) it is no use to anybody. */
export const introduction = ({ address, key }) => `你可以操作我手機上的 Yoga 3D City。\n位置：${address}\nkey：${key}\n每個要求都帶 Authorization: Bearer <key>。先讀 GET ${address}/agent.md。\nMCP（Streamable HTTP）：${address}/mcp`;

const NO_PLACE = '手機沒有連上 Wi-Fi，AI 連不進來。連上後再打開選單，就會有位置。';
export function setupRemoteSwitch({ document, ask = remoteNative(document.defaultView), copy = copyText, consent = askConsent, onState = () => {}, onRuntime = () => {} }) {
  const card = el(document, 'remote-control'); if (!card || !ask) return null;
  const $ = id => el(document, id); let now = { on: false }, seen = false;
  const show = () => {
    $('remote-toggle').checked = Boolean(now.on); $('remote-details').hidden = !now.on;
    const place = Boolean(now.address); // none: the phone is on no Wi-Fi, or the server is not up yet
    $('remote-address').textContent = place ? now.address : '還沒有'; $('remote-copy').disabled = !place; $('remote-key').textContent = now.key ? (seen ? now.key : '••••••••') : '';
    $('remote-key-show').textContent = seen ? '蓋起來' : '看 key';
    $('remote-status').textContent = now.on && !place ? now.problem || NO_PLACE : now.problem || (now.on ? '開著。同一個 Wi-Fi 裡、有 key 的 AI 可以操作 App。' : '關著。');
    document.body.classList.toggle('remote-on', Boolean(now.on));
  };
  const tell = async (what, typed) => {
    const key = now.key; let there = true;
    try { now = await ask(what, typed) || { on: false }; } catch { there = false; if (what !== 'new-key') now = { on: false, problem: '打不開，請重新開啟 App 再試。' }; /* else the one before still opens it (issue 2439) */ }
    if (what !== 'look') onRuntime('remote', { phase: now.on ? 'on' : 'off', code: what }); show(); onState(Boolean(now.on)); return there && Boolean(now.key) && now.key !== key;
  };
  $('remote-toggle').addEventListener('change', async () => { seen = false; if (!$('remote-toggle').checked) return tell('off'); $('remote-toggle').checked = false; if (await consent(document)) await tell('on', AGREED); });
  $('remote-key-show').addEventListener('click', () => { seen = !seen; show(); });
  $('remote-key-new').addEventListener('click', () => { seen = false; void tell('new-key').then(changed => { $('remote-status').textContent = changed ? '換了一把 key，舊的不能用了。' : 'key 沒有換成，舊的還能用。再按一次，或重新開啟 App。'; }); });
  $('remote-copy').addEventListener('click', async () => { await tell('look'); if (!now.address) return; /* the Wi-Fi went meanwhile: the line says so */ const done = await copy(introduction(now)); $('remote-status').textContent = done === false ? '沒複製成，請按「看 key」自己抄。' : '複製好了，貼給你的 AI。裡面有 key，只給你信任的。'; });
  card.hidden = false; void tell('look');
  return { look: () => { seen = false; return tell('look'); } /* the menu opened again: the key is covered */, get on() { return Boolean(now.on); },
    /** Another AI mode was chosen (flow/ai-mode.js): it only ever shuts it; to open it is the person's own switch. */
    async turn(on) { if (!on && now.on) await tell('off'); } };
}
