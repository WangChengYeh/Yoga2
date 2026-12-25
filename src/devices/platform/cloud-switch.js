// 裝置・讓雲端的 AI 操作的開關 (docs/REMOTE.md, issue 2297): in the ⋯ menu, beside the one for the Wi-Fi (remote-switch.js), over the same bridge:
//   { do: 'cloud-look' (asks the host again) | 'cloud-now' (what the app knows, nobody asked) | 'cloud-on' | 'cloud-off' | 'cloud-pair' (typed) | 'cloud-code' | 'cloud-new-key' }
//     → { offered, on, paired, up, url (what the AI's connector is given, from the host), ais: [who is logged in], problem, code, lasts (seconds) }
// and the app sends the event 'app-cloud' when something changed by itself (the host answered, the line broke). Not offered in an App Store install:
// it is for the owner's own phone. The codes stand here only while the person looks, and go to no log and no report.
import { el } from '../display/dom.js?v=0.20.68';
import { askConsent, AGREED } from './ai-consent.js?v=0.20.68';
import { copyText } from '../display/copy-text.js?v=0.20.68';
import { remoteNative } from './remote-switch.js?v=0.20.68';

export function setupCloudSwitch({ document, win = document.defaultView, ask = remoteNative(win), consent = askConsent, copy = copyText, onState = () => {}, onRuntime = () => {}, setTimer = (f, ms) => setTimeout(f, ms), clearTimer = id => clearTimeout(id) }) {
  const card = el(document, 'cloud-control'); if (!card || !ask) return null;
  const $ = id => el(document, id); let now = {}, asked = false, sure = false, timer = null, watching = () => {};
  const words = () => now.problem || (!now.on ? '關著。' : !now.paired ? '還沒配對。' : !now.up ? '正在連主機…' : now.ais?.length ? `連著。${now.ais.join('、')} 登入過，可以操作 App。` : '連著。還沒有 AI 登入。');
  const show = () => {
    card.hidden = !now.offered; $('cloud-toggle').checked = Boolean(now.on); $('cloud-details').hidden = !now.on;
    $('cloud-status').textContent = words(); $('cloud-pairing').hidden = Boolean(now.paired); $('cloud-paired').hidden = !now.paired; $('cloud-code').disabled = !now.up;
    // A whole address or none: never an empty one to copy (「這個沒辦法連」, 2026-12-25).
    const whole = now.up && /^https?:\/\/[^/]+\/mcp$/.test(now.url || ''); $('cloud-url').textContent = whole ? now.url : '連上主機後才有'; $('cloud-url-copy').disabled = !whole; if (!whole) $('cloud-url-note').textContent = '';
    $('cloud-code-text').textContent = asked && now.code ? `${now.code.slice(0, 4)}-${now.code.slice(4)}` : ''; $('cloud-code-note').hidden = $('cloud-code-copy').hidden = !(asked && now.code); if (!(asked && now.code)) $('cloud-code-copied').textContent = '';
    $('cloud-new-key').textContent = sure ? '確定？再按一次' : '全部登出、換 key'; document.body.classList.toggle('cloud-on', Boolean(now.on));
    clearTimer(timer); timer = asked && now.code ? setTimer(() => { asked = false; void tell('cloud-look'); }, (Number(now.lasts) || 300) * 1000) : null;
  };
  const tell = async (what, typed) => {
    try { now = await ask(what, typed) || {}; } catch { now = {}; }
    if (!['cloud-look', 'cloud-now'].includes(what)) onRuntime('remote', { phase: what, code: now.problem ? 'problem' : 'ok' }); show(); onState(Boolean(now.on)); watching();
  };
  $('cloud-toggle').addEventListener('change', async () => { asked = sure = false; if (!$('cloud-toggle').checked) return tell('cloud-off'); $('cloud-toggle').checked = false; if (await consent(document)) await tell('cloud-on', AGREED); });
  $('cloud-pair').addEventListener('submit', event => { event.preventDefault(); const typed = $('cloud-pair-code').value.trim(); if (!typed) return; $('cloud-pair-code').value = ''; void tell('cloud-pair', typed); });
  $('cloud-url-copy').addEventListener('click', async () => { if ($('cloud-url-copy').disabled) return; $('cloud-url-note').textContent = await copy(now.url) === false ? '沒複製成，請按住網址自己複製。' : '複製好了，貼到 AI 的「新增自訂連接器」。'; });
  $('cloud-code-copy').addEventListener('click', async () => { if (!asked || !now.code) return; $('cloud-code-copied').textContent = await copy($('cloud-code-text').textContent) === false ? '沒複製成，請照著輸入。' : '複製好了，貼到 AI 打開的登入頁。'; }); // issue 2322
  $('cloud-code').addEventListener('click', () => { asked = true; $('cloud-code-copied').textContent = ''; void tell('cloud-code'); });
  $('cloud-new-key').addEventListener('click', () => { if (!sure) { sure = true; show(); return; } asked = sure = false; void tell('cloud-new-key'); });
  win?.addEventListener?.('app-cloud', () => void tell('cloud-now')); /* 'cloud-look' asks the host, whose answer is this event again: round and round, ten times a second */ void tell('cloud-look');
  return { look: () => { asked = sure = false; return tell('cloud-look'); }, get on() { return Boolean(now.on); }, get offered() { return Boolean(now.offered); }, get paired() { return Boolean(now.paired); },
    /** Another AI mode was chosen (flow/ai-mode.js); agreed: what the native side opens it with, from who asked for the consent. */
    async turn(on, agreed) { asked = sure = false; if (Boolean(now.on) !== on) await tell(on ? 'cloud-on' : 'cloud-off', on ? agreed : undefined); },
    /** The line to the host: is it there, and has the host an LLM of its own (flow/mac-ai.js)? */
    get line() { return { up: Boolean(now.on && now.up), mac: now.mac }; }, watch(f) { watching = f; f(); } };
}
