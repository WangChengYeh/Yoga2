// 裝置・讓雲端的 AI 操作的開關 (docs/REMOTE.md, issue 2297): in the ⋯ menu, beside the one for the Wi-Fi (remote-switch.js), over the same bridge:
//   { do: 'cloud-look' (asks the host again) | 'cloud-now' (what the app knows, nobody asked) | 'cloud-on' | 'cloud-off' | 'cloud-pair' (typed) | 'cloud-code' | 'cloud-new-key' | 'cloud-way' (typed: 'relay' | 'own' | 'host') | 'cloud-forget' }
//     → { offered, way ('relay': the developer's, for everybody; 'host': the owner's own, which has to be paired), ways, on, paired, up, url (what the AI's connector is given, from the host), ais: [who is logged in], problem, code, lasts (seconds) }
// and the app sends the event 'app-cloud' when something changed by itself (the host answered, the line broke). Not offered in an App Store install:
// it is for the owner's own phone. On the web page the same is answered by devices/net/web-line.js (issue 2784), which also says whether it can be used here (can, cannot). The codes stand here only while the person looks, and go to no log and no report.
import { el } from '../display/dom.js?v=0.20.132';
import { askConsent, AGREED } from './ai-consent.js?v=0.20.132';
import { copyText } from '../display/copy-text.js?v=0.20.132';
import { remoteNative, NOT_SHUT } from './remote-switch.js?v=0.20.132';

const WAYS = ['relay', 'own', 'host'];
export function setupCloudSwitch({ document, win = document.defaultView, ask = remoteNative(win), consent = askConsent, before = async () => true, copy = copyText, begin = 'cloud-look', heard = f => win?.addEventListener?.('app-cloud', f), onState = () => {}, onRuntime = () => {}, setTimer = (f, ms) => setTimeout(f, ms), clearTimer = id => clearTimeout(id) }) {
  const card = el(document, 'cloud-control'); if (!card || !ask) return null;
  const $ = id => el(document, id); let now = {}, asked = false, sure = false, going = false, timer = null, watching = () => {};
  const words = () => (now.leaving && '正在刪掉…') || (!now.on && now.cannot) || now.problem || (!now.on ? now.can === null ? '關著。正在問主機能不能用…' : '關著。' : !now.paired ? relay() ? '正在連中轉站…' : own() ? '還沒連上電腦。' : '還沒配對。' : !now.up ? relays() ? '正在連中轉站…' : '正在連主機…' : now.ais?.length ? `連著。${now.ais.join('、')} 登入過，可以操作 App。` : '連著。還沒有 AI 登入。');
  const relay = () => now.way === 'relay', own = () => now.way === 'own', relays = () => relay() || own(), hide = (id, is) => { const e = $(id); if (e) e.hidden = is; }; // an app from a store has no part of the owner's host (scripts/store-page.mjs)
  const show = () => {
    const ways = now.ways || []; hide('cloud-ways', ways.length < 2); for (const w of WAYS) { const r = $(`cloud-way-${w}`); if (r) r.checked = now.way === w; }
    $('cloud-forget').hidden = !relays() || own() && !now.paired; hide('cloud-own', !own() || Boolean(now.paired)); $('cloud-forget').disabled = Boolean(now.leaving); $('cloud-forget').textContent = going ? '確定？再按一次' : '刪掉這個連線';
    card.hidden = !now.offered; $('cloud-details').hidden = !now.on;
    $('cloud-status').textContent = words(); hide('cloud-pairing', Boolean(now.paired) || relays()); $('cloud-paired').hidden = !now.paired; $('cloud-code').disabled = !now.up;
    // A whole address or none: never an empty one to copy (「這個沒辦法連」, 2026-12-25).
    const whole = now.up && /^https?:\/\/[^/]+(\/web)?\/mcp$/.test(now.url || ''); $('cloud-url').textContent = whole ? now.url : '連上後才有'; $('cloud-url-copy').disabled = !whole; if (!whole) $('cloud-url-note').textContent = '';
    $('cloud-code-text').textContent = asked && now.code ? `${now.code.slice(0, 4)}-${now.code.slice(4)}` : ''; $('cloud-code-note').hidden = $('cloud-code-copy').hidden = !(asked && now.code); if (!(asked && now.code)) $('cloud-code-copied').textContent = '';
    $('cloud-new-key').textContent = sure ? '確定？再按一次' : '全部登出、換 key'; document.body.classList.toggle('cloud-on', Boolean(now.on));
    clearTimer(timer); timer = asked && now.code ? setTimer(() => { asked = false; void tell('cloud-look'); }, (Number(now.lasts) || 300) * 1000) : null;
  };
  const tell = async (what, typed) => {
    try { now = await ask(what, typed) || {}; } catch { now = {}; }
    if (!['cloud-look', 'cloud-now'].includes(what)) onRuntime('remote', { phase: what, code: now.problem ? 'problem' : 'ok' }); show(); onState(Boolean(now.on)); watching();
  };
  /** → false: the person did not agree. */
  const open = async () => { asked = sure = going = false; if ('can' in now && !now.can) { show(); return true; } if (!await consent(document, 'can' in now ? 'host' : relays() ? now.way : '')) { show(); return false; } if (await before()) await tell('cloud-on', AGREED); else { now = { ...now, problem: NOT_SHUT }; show(); } return true; };
  for (const w of WAYS) $(`cloud-way-${w}`)?.addEventListener('change', () => { asked = sure = going = false; void tell('cloud-way', w).then(open); }); // off first, and the consent of the other: it says who gets what
  $('cloud-forget').addEventListener('click', () => { if (!going) { going = true; sure = false; show(); return; } asked = going = false; void tell('cloud-forget'); });
  $('cloud-own-form')?.addEventListener('submit', event => { event.preventDefault(); const typed = $('cloud-own-words').value.trim(); if (typed) void tell('cloud-pair', typed).then(() => { if (now.paired) $('cloud-own-words').value = ''; }); });
  $('cloud-pair')?.addEventListener('submit', event => { event.preventDefault(); const typed = $('cloud-pair-code').value.trim(); if (!typed) return; $('cloud-pair-code').value = ''; void tell('cloud-pair', typed); });
  $('cloud-url-copy').addEventListener('click', async () => { if ($('cloud-url-copy').disabled) return; $('cloud-url-note').textContent = await copy(now.url) === false ? '沒複製成，請按住網址自己複製。' : '複製好了，貼到 AI 的「新增自訂連接器」。'; });
  $('cloud-code-copy').addEventListener('click', async () => { if (!asked || !now.code) return; $('cloud-code-copied').textContent = await copy($('cloud-code-text').textContent) === false ? '沒複製成，請照著輸入。' : '複製好了，貼到 AI 打開的登入頁。'; }); // issue 2322
  $('cloud-code').addEventListener('click', () => { asked = true; $('cloud-code-copied').textContent = ''; void tell('cloud-code'); });
  $('cloud-new-key').addEventListener('click', () => { if (!sure) { sure = true; show(); return; } asked = sure = false; void tell('cloud-new-key'); });
  heard(() => void tell('cloud-now')); /* 'cloud-look' asks the host, whose answer is this event again: round and round, ten times a second */ void tell(begin);
  return { look: () => { asked = sure = going = false; return tell('cloud-look'); }, get on() { return Boolean(now.on); }, open, /** the owner's own version, not one from a store */ get offered() { return Boolean(now.offered); }, /** may it be turned on here? */ get can() { return !('can' in now) || Boolean(now.can); },
    /** Another AI mode was chosen (flow/ai-mode.js): it only ever shuts it; to open it is the person's own switch. */
    async turn(on) { asked = sure = false; if (!on && now.on) await tell('cloud-off'); },
    watch(f) { watching = f; f(); } };
}
