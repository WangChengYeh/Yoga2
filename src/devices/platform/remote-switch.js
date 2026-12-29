// 裝置・讓 AI 操作的開關 (docs/REMOTE.md, issue 2271): the switch, the address and the key in the ⋯ menu. The app's native side owns all three
// (off until the person turns it on; the key is made on the device and kept there) and answers the page:
//   iPhone, Mac messageHandlers.yoga2Remote.postMessage({ do: 'look' | 'on' | 'off' | 'new-key' }) → { on, address, network, key, certificate, problem }
//   Android, Windows Yoga2RemoteNative.ask('look' | …, typed, number) → the same as JSON text; {"later":true}: it comes to window.__yoga2Remote.later(number, answer)
// address: where the AI finds the app. On a computer that is the computer itself (127.0.0.1), and network is where another computer finds it, when there is a network.
// An app without it, and the web page, show nothing. The key is covered until the person asks to see it, and never goes to a log or a report.
import { el } from '../display/dom.js?v=0.20.140';
import { trLines } from '../language/index.js?v=0.20.140';
import { askConsent, AGREED } from './ai-consent.js?v=0.20.140';
import { copyText } from '../display/copy-text.js?v=0.20.140';
import { appOf, ofDevice, onComputer } from './index.js?v=0.20.140';

export function remoteNative(win = globalThis.window) {
  const ios = win?.webkit?.messageHandlers?.yoga2Remote, android = win?.Yoga2RemoteNative;
  if (ios) return (what, typed) => ios.postMessage({ do: what, ...(typed ? { typed } : {}) });
  if (android?.ask) return async (what, typed) => { const number = ++numbers, now = JSON.parse(android.ask(what, typed || '', number)); return now?.later ? new Promise(done => waited.set(number, done)) : now; };
  return null;
}
// Android's bridge holds the page still while it answers: what takes seconds (pairing, a question to the Mac) comes later, by its number. Windows has only messages (windows/Yoga2/RemoteBridge.cs): there every answer does. The numbers do not begin
// at 1: an answer meant for the page before this one is nobody's.
let numbers = Date.now() % 1e9; const waited = new Map();
export const takeLater = (number, answer) => { const done = waited.get(number); waited.delete(number); done?.(answer); };
/** An answer given back by number, to an app whose WebView cannot wait for a promise (Android, Windows). */
export const giveAnswer = (id, answer, win = globalThis.window) => win?.Yoga2RemoteNative?.answer?.(id, JSON.stringify(answer));
/** What the person gives the AI: all it needs to begin. Only with an address: without one (no Wi-Fi) it is no use to anybody. */
export const introduction = ({ address, network, key, certificate }, win = globalThis.window) => trLines(`你可以操作我${ofDevice('手機', win)}上的 Yoga 3D City。\n位置：${address}${onComputer(win) ? `（這台電腦上的 AI 用）${network ? `\n另一台電腦上的 AI 用：${network}（下面的網址都換成它）` : ''}` : ''}\nkey：${key}\n每個要求都帶 Authorization: Bearer <key>。先讀 GET ${address}/agent.md。\nMCP（Streamable HTTP）：${address}/mcp${certificate ? `\n\n${(appOf(win) === 'windows' ? trustingOnWindows : trusting)({ address, key, certificate, ...(onComputer(win) ? COMPUTER : PHONE) })}` : ''}`);
// The phone makes its certificate itself (issue 2477): the computer is told to trust it for this connection, by a file given to the program; it is put into no system.
// The Mac and the Windows app do the same (issue 2783), under names of their own: a phone and a computer can both be known to one AI.
const PHONE = { file: '.yoga2-phone.pem', name: 'yoga', maker: '手機' }, COMPUTER = { file: '.yoga2-computer.pem', name: 'yoga-computer', maker: '這個 App ' };
const trusting = ({ address, key, certificate, file, name, maker }) => `連線是 HTTPS，憑證是${maker}自己做的，每台電腦存一次就好。只給這條連線用：不要裝進系統，也不要關掉憑證檢查。\n在終端機貼上，存成檔案：\ncat > ~/${file} <<'END'\n${certificate.trim()}\nEND\n\nClaude Code 再貼這兩行（以前加過 ${name} 的，先跑 claude mcp remove ${name}）：\nclaude mcp add --transport http ${name} ${address}/mcp --header "Authorization: Bearer ${key}"\nNODE_EXTRA_CA_CERTS=~/${file} claude\n\n別的程式：curl 加 --cacert ~/${file}；Node 的程式啟動時一樣加 NODE_EXTRA_CA_CERTS。`;
// Copied on Windows: for its own terminal (PowerShell), the AI is most often on the same computer. Another computer has the certificate and the two lines to go by.
const trustingOnWindows = ({ address, key, certificate, file, name, maker }) => `連線是 HTTPS，憑證是${maker}自己做的，每台電腦存一次就好。只給這條連線用：不要裝進系統，也不要關掉憑證檢查。\n在 PowerShell 貼上，存成檔案：\n@'\n${certificate.trim()}\n'@ | Set-Content -Encoding ascii "$HOME\\${file}"\n\nClaude Code 再貼這三行（以前加過 ${name} 的，先跑 claude mcp remove ${name}）：\nclaude mcp add --transport http ${name} ${address}/mcp --header "Authorization: Bearer ${key}"\n$env:NODE_EXTRA_CA_CERTS = "$HOME\\${file}"\nclaude\n\n在 Mac 或 Linux 上：憑證存成 ~/${file}，同一行加連線，再用 NODE_EXTRA_CA_CERTS=~/${file} claude 打開。`;

/** 「讓 AI 操作」 was on as the app was closed, and this is not the page of another course: the camera and the microphone begin shut, before anything asks for them (issue 2774). */
export const LEFT_ON = 'yoga2.remote.left-on', SHUT = 'yoga2.remote.shut';
export const leftOn = (win = globalThis.window) => { try { return Boolean(remoteNative(win)) && win.localStorage.getItem(LEFT_ON) === 'on' && win.sessionStorage.getItem(SHUT) !== 'yes'; } catch { return false; } };
/** The AI in the cloud is the one chosen (flow/ai-mode.js), kept for the next opening: the phone's own AI (2.6 GB on an iPhone) is then not loaded at all, not even
 *  tried before the switch has answered. ChengYeh, 2026-12-29: 「可是我在跟你對話！使用雲端模型！」. */
const CLOUD_AI = 'yoga2.ai.cloud';
export const cloudChosen = (win = globalThis.window) => { try { return win.localStorage.getItem(CLOUD_AI) === 'on'; } catch { return false; } };
export const keepCloudChosen = (on, win = globalThis.window) => { try { if (on) win.localStorage.setItem(CLOUD_AI, 'on'); else win.localStorage.removeItem(CLOUD_AI); } catch { /* storage off */ } };
export const NOT_SHUT = '相機或麥克風關不掉，所以先不打開。請重新開啟 App 再試。';
const NO_PLACE = '手機沒有連上 Wi-Fi，AI 連不進來。連上後再打開選單，就會有位置。';
export function setupRemoteSwitch({ document, ask = remoteNative(document.defaultView), copy = copyText, consent = askConsent, before = async () => true /* the camera and the microphone are shut first: was it done? */, onState = () => {}, onRuntime = () => {} }) {
  const card = el(document, 'remote-control'); if (!card || !ask) return null;
  const $ = id => el(document, id), win = document.defaultView, computer = onComputer(win), words = text => ofDevice(text, win); let now = { on: false }, seen = false;
  const show = () => {
    $('remote-details').hidden = !now.on;
    const place = Boolean(now.address); // none: the phone is on no Wi-Fi, or the server is not up yet
    $('remote-address').textContent = place ? now.address : '還沒有'; $('remote-copy').disabled = !place; $('remote-key').textContent = now.key ? (seen ? now.key : '••••••••') : '';
    if (computer) { $('remote-network').textContent = now.network || ''; $('remote-network-row').hidden = !now.network; }
    $('remote-key-show').textContent = seen ? '蓋起來' : '看 key';
    $('remote-status').textContent = now.on && !place ? now.problem || words(NO_PLACE) : now.problem || (!now.on ? '關著。' : !computer ? '開著。同一個 Wi-Fi 裡、有 key 的 AI 可以操作 App。' : now.network ? '開著。這台電腦上或同一個網路裡、有 key 的 AI 可以操作 App。' : '開著。這台電腦沒有連上網路：只有這台電腦上、有 key 的 AI 可以操作 App。');
    $('remote-line').textContent = now.certificate ? `連線有加密（HTTPS），憑證是${words('這支手機')}自己做的：按「複製」，照裡面寫的讓${computer ? ' AI 那一邊' : '那台電腦'}信任一次。` : place ? '內容沒有加密，只在自己的 Wi-Fi 打開。' : '';
    document.body.classList.toggle('remote-on', Boolean(now.on));
  };
  const tell = async (what, typed) => {
    const key = now.key; let there = true;
    try { now = await ask(what, typed) || { on: false }; } catch { there = false; if (what !== 'new-key') now = { on: false, problem: '打不開，請重新開啟 App 再試。' }; /* else the one before still opens it (issue 2439) */ }
    if (what !== 'look') onRuntime('remote', { phase: now.on ? 'on' : 'off', code: what }); show(); onState(Boolean(now.on)); return there && Boolean(now.key) && now.key !== key;
  };
  /** The consent, the camera and the microphone shut, then on: chosen in the menu (flow/ai-mode.js) or from the AI button (ai-button.js). → false: the person did not agree. */
  const open = async () => { seen = false; if (!await consent(document)) return false; if (await before()) await tell('on', AGREED); else { now = { ...now, problem: NOT_SHUT }; show(); } return true; };
  $('remote-key-show').addEventListener('click', () => { seen = !seen; show(); });
  $('remote-key-new').addEventListener('click', () => { seen = false; void tell('new-key').then(changed => { $('remote-status').textContent = changed ? '換了一把 key，舊的不能用了。' : 'key 沒有換成，舊的還能用。再按一次，或重新開啟 App。'; }); });
  $('remote-copy').addEventListener('click', async () => { await tell('look'); if (!now.address) return; /* the Wi-Fi went meanwhile: the line says so */ const done = await copy(introduction(now, win)); $('remote-status').textContent = done === false ? '沒複製成，請按「看 key」自己抄。' : '複製好了，貼給你的 AI。裡面有 key，只給你信任的。'; });
  card.hidden = false; void tell('look');
  return { look: () => { seen = false; return tell('look'); } /* the menu opened again: the key is covered */, get on() { return Boolean(now.on); }, open,
    /** Another AI mode was chosen (flow/ai-mode.js): it only ever shuts it; to open it is the person's own switch. */
    async turn(on) { if (!on && now.on) await tell('off'); } };
}
