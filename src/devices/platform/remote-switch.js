// 裝置・讓 AI 操作的開關 (docs/REMOTE.md, issue 2271): the switch, the address and the key in the ⋯ menu. The app's native side owns all three
// (off until the person turns it on; the key is made on the phone and kept in its keychain) and answers the page:
//   iPhone  messageHandlers.yoga2Remote.postMessage({ do: 'look' | 'on' | 'off' | 'new-key' }) → { on, address, key, certificate, problem }
//   Android Yoga2RemoteNative.ask('look' | …, typed, number) → the same as JSON text; {"later":true}: it comes to window.__yoga2Remote.later(number, answer)
// An app without it, and the web page, show nothing. The key is covered until the person asks to see it, and never goes to a log or a report.
import { el } from '../display/dom.js?v=0.20.115';
import { askConsent, AGREED } from './ai-consent.js?v=0.20.115';
import { copyText } from '../display/copy-text.js?v=0.20.115';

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
export const introduction = ({ address, key, certificate }) => `你可以操作我手機上的 Yoga 3D City。\n位置：${address}\nkey：${key}\n每個要求都帶 Authorization: Bearer <key>。先讀 GET ${address}/agent.md。\nMCP（Streamable HTTP）：${address}/mcp${certificate ? `\n\n${trusting({ address, key, certificate })}` : ''}`;
// The phone makes its certificate itself (issue 2477): the computer is told to trust it for this connection, by a file given to the program; it is put into no system.
const FILE = '~/.yoga2-phone.pem';
const trusting = ({ address, key, certificate }) => `連線是 HTTPS，憑證是手機自己做的，每台電腦存一次就好。只給這條連線用：不要裝進系統，也不要關掉憑證檢查。\n在終端機貼上，存成檔案：\ncat > ${FILE} <<'END'\n${certificate.trim()}\nEND\n\nClaude Code 再貼這兩行（以前加過 yoga 的，先跑 claude mcp remove yoga）：\nclaude mcp add --transport http yoga ${address}/mcp --header "Authorization: Bearer ${key}"\nNODE_EXTRA_CA_CERTS=${FILE} claude\n\n別的程式：curl 加 --cacert ${FILE}；Node 的程式啟動時一樣加 NODE_EXTRA_CA_CERTS。`;

/** 「讓 AI 操作」 was on as the app was closed, and this is not the page of another course: the camera and the microphone begin shut, before anything asks for them (issue 2774). */
export const LEFT_ON = 'yoga2.remote.left-on', SHUT = 'yoga2.remote.shut';
export const leftOn = (win = globalThis.window) => { try { return Boolean(remoteNative(win)) && win.localStorage.getItem(LEFT_ON) === 'on' && win.sessionStorage.getItem(SHUT) !== 'yes'; } catch { return false; } };
export const NOT_SHUT = '相機或麥克風關不掉，所以先不打開。請重新開啟 App 再試。';
const NO_PLACE = '手機沒有連上 Wi-Fi，AI 連不進來。連上後再打開選單，就會有位置。';
export function setupRemoteSwitch({ document, ask = remoteNative(document.defaultView), copy = copyText, consent = askConsent, before = async () => true /* the camera and the microphone are shut first: was it done? */, onState = () => {}, onRuntime = () => {} }) {
  const card = el(document, 'remote-control'); if (!card || !ask) return null;
  const $ = id => el(document, id); let now = { on: false }, seen = false;
  const show = () => {
    $('remote-toggle').checked = Boolean(now.on); $('remote-details').hidden = !now.on;
    const place = Boolean(now.address); // none: the phone is on no Wi-Fi, or the server is not up yet
    $('remote-address').textContent = place ? now.address : '還沒有'; $('remote-copy').disabled = !place; $('remote-key').textContent = now.key ? (seen ? now.key : '••••••••') : '';
    $('remote-key-show').textContent = seen ? '蓋起來' : '看 key';
    $('remote-status').textContent = now.on && !place ? now.problem || NO_PLACE : now.problem || (now.on ? '開著。同一個 Wi-Fi 裡、有 key 的 AI 可以操作 App。' : '關著。');
    $('remote-line').textContent = now.certificate ? '連線有加密（HTTPS），憑證是這支手機自己做的：按「複製」，照裡面寫的讓那台電腦信任一次。' : place ? '內容沒有加密，只在自己的 Wi-Fi 打開。' : '';
    document.body.classList.toggle('remote-on', Boolean(now.on));
  };
  const tell = async (what, typed) => {
    const key = now.key; let there = true;
    try { now = await ask(what, typed) || { on: false }; } catch { there = false; if (what !== 'new-key') now = { on: false, problem: '打不開，請重新開啟 App 再試。' }; /* else the one before still opens it (issue 2439) */ }
    if (what !== 'look') onRuntime('remote', { phase: now.on ? 'on' : 'off', code: what }); show(); onState(Boolean(now.on)); return there && Boolean(now.key) && now.key !== key;
  };
  /** The consent, the camera and the microphone shut, then on: from the switch here or from the AI button (ai-button.js). */
  const open = async () => { if (!await consent(document)) return; if (await before()) await tell('on', AGREED); else { now = { ...now, problem: NOT_SHUT }; show(); } };
  $('remote-toggle').addEventListener('change', async () => { seen = false; if (!$('remote-toggle').checked) return tell('off'); $('remote-toggle').checked = false; await open(); });
  $('remote-key-show').addEventListener('click', () => { seen = !seen; show(); });
  $('remote-key-new').addEventListener('click', () => { seen = false; void tell('new-key').then(changed => { $('remote-status').textContent = changed ? '換了一把 key，舊的不能用了。' : 'key 沒有換成，舊的還能用。再按一次，或重新開啟 App。'; }); });
  $('remote-copy').addEventListener('click', async () => { await tell('look'); if (!now.address) return; /* the Wi-Fi went meanwhile: the line says so */ const done = await copy(introduction(now)); $('remote-status').textContent = done === false ? '沒複製成，請按「看 key」自己抄。' : '複製好了，貼給你的 AI。裡面有 key，只給你信任的。'; });
  card.hidden = false; void tell('look');
  return { look: () => { seen = false; return tell('look'); } /* the menu opened again: the key is covered */, get on() { return Boolean(now.on); }, open,
    /** Another AI mode was chosen (flow/ai-mode.js): it only ever shuts it; to open it is the person's own switch. */
    async turn(on) { if (!on && now.on) await tell('off'); } };
}
