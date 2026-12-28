// 裝置・讓雲端的 AI 操作的開關 (docs/REMOTE.md, issue 2297): in the ⋯ menu, beside the one for the Wi-Fi (remote-switch.js), over the same bridge:
//   { do: 'cloud-look' (asks the relay again) | 'cloud-now' (what the app knows, nobody asked) | 'cloud-on' | 'cloud-off' | 'cloud-pair' (typed) | 'cloud-scan' (the app's own camera reads the computer's QR code, then pairs) | 'cloud-allow' (typed: 'id number') | 'cloud-refuse' (typed: id) | 'cloud-seen' | 'cloud-code' | 'cloud-new-key' | 'cloud-way' (typed: 'relay' | 'own') | 'cloud-forget' }
//     → { scan (it can read a QR code), ask: { id, ai, local, back, numbers, lasts } (a sign-in page waits for this phone, MCPTunnelKit docs/PROTOCOL.md 4), asked (what the last answer came to, in words), offered, way ('relay': the developer's, on Cloudflare; 'own': the person's, on a computer of their own, which has to be paired), ways, on, paired, up, url (what the AI's connector is given, from the host), ais: [who is logged in], problem, code, lasts (seconds) }
// and the app sends the event 'app-cloud' when something changed by itself (the relay answered, the line broke).
// On the web page the same is answered by devices/net/web-line.js (issue 2784), which also says whether it can be used here (can, cannot). The codes stand here only while the person looks, and go to no log and no report.
import { el } from '../display/dom.js?v=0.20.138';
import { askConsent, AGREED } from './ai-consent.js?v=0.20.138';
import { copyText } from '../display/copy-text.js?v=0.20.138';
import { remoteNative, NOT_SHUT } from './remote-switch.js?v=0.20.138';

const WAYS = ['relay', 'own'];
/** The documented link that opens Claude's 「Add custom connector」 with both filled in (claude.com/docs/connectors/building/directory-vs-custom): the person still presses Add. */
export const claudeLink = (name, url) => `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=${encodeURIComponent(name)}&connectorUrl=${encodeURIComponent(url)}`;
export function setupCloudSwitch({ document, win = document.defaultView, ask = remoteNative(win), consent = askConsent, before = async () => true, copy = copyText, begin = 'cloud-look', heard = f => win?.addEventListener?.('app-cloud', f), onState = () => {}, onRuntime = () => {}, setTimer = (f, ms) => setTimeout(f, ms), clearTimer = id => clearTimeout(id) }) {
  const card = el(document, 'cloud-control'); if (!card || !ask) return null;
  const $ = id => el(document, id); let now = {}, asked = false, sure = false, going = false, timer = null, watching = () => {};
  const words = () => (now.leaving && '正在刪掉…') || (!now.on && now.cannot) || now.problem || (!now.on ? '關著。' : !now.paired ? relay() ? '正在連中轉站…' : '還沒連上電腦。' : !now.up ? '正在連中轉站…' : now.ais?.length ? `連著。${now.ais.join('、')} 登入過，可以操作 App。` : '連著。還沒有 AI 登入。');
  const relay = () => now.way === 'relay', own = () => now.way === 'own', hide = (id, is) => { const e = $(id); if (e) e.hidden = is; };
  const show = () => {
    const ways = now.ways || []; hide('cloud-ways', ways.length < 2); hide('cloud-own-install', !now.offered || !ways.includes('own')) /* #2930: wherever there is a personal relay, switch on or off, paired or not */; for (const w of WAYS) { const r = $(`cloud-way-${w}`); if (r) r.checked = now.way === w; }
    $('cloud-forget').hidden = own() && !now.paired; hide('cloud-own', !own() || Boolean(now.paired)); $('cloud-forget').disabled = Boolean(now.leaving); $('cloud-forget').textContent = going ? '確定？再按一次' : '刪掉這個連線';
    card.hidden = !now.offered; $('cloud-details').hidden = !now.on;
    $('cloud-status').textContent = words(); $('cloud-paired').hidden = !now.paired; $('cloud-code').disabled = !now.up;
    // A whole address or none: never an empty one to copy (「這個沒辦法連」, 2026-12-25).
    const whole = now.up && /^https?:\/\/[^/]+(\/web)?\/mcp$/.test(now.url || ''); $('cloud-url').textContent = whole ? now.url : '連上後才有'; $('cloud-url-copy').disabled = !whole; if (!whole) $('cloud-url-note').textContent = '';
    $('cloud-code-text').textContent = asked && now.code ? `${now.code.slice(0, 4)}-${now.code.slice(4)}` : ''; $('cloud-code-note').hidden = $('cloud-code-copy').hidden = !(asked && now.code); if (!(asked && now.code)) $('cloud-code-copied').textContent = '';
    $('cloud-new-key').textContent = sure ? '確定？再按一次' : '全部登出、換 key'; document.body.classList.toggle('cloud-on', Boolean(now.on));
    hide('cloud-own-scan', !now.scan); const add = $('cloud-claude'); if (add) { add.hidden = !whole; if (whole) add.href = claudeLink(document.body.classList.contains?.('on-web') ? $('cloud-name').textContent.trim() : 'Yoga 3D City', now.url); }
    asking();
    clearTimer(timer); timer = asked && now.code ? setTimer(() => { asked = false; void tell('cloud-look'); }, (Number(now.lasts) || 300) * 1000) : null;
  };
  // 「允許 Claude 操作？」: the sign-in page shows a number, the phone three; the same one is a yes. No yes without a number, nothing remembered; one at a time, the line's order.
  let shown = null, ends = null;
  const asking = () => {
    const box = $('signin-ask'); if (!box) return; const one = now.ask?.id && now.ask, told = !one && now.asked;
    clearTimer(ends); ends = one ? setTimer(() => void tell('cloud-now'), (Number(one.lasts) || 300) * 1000 + 500) : null;
    if (!one && !told) { shown = null; if (box.open) box.close?.(); box.removeAttribute?.('open'); box.hidden = true; return; }
    $('signin-ask-title').textContent = one ? `允許 ${one.ai} 操作？` : told; hide('signin-ask-body', !one); hide('signin-ask-ok', Boolean(one));
    if (one) { $('signin-ask-back').textContent = one.back; hide('signin-ask-local', !one.local); (one.numbers || []).slice(0, 3).forEach((n, i) => { const b = $(`signin-ask-n${i}`); if (b) { b.textContent = String(n); b.disabled = false; } }); }
    shown = one ? one.id : null; box.hidden = false; if (!box.open) { if (box.showModal) box.showModal(); else box.setAttribute?.('open', ''); }
  };
  const tell = async (what, typed) => {
    try { now = await ask(what, typed) || {}; } catch { now = {}; }
    if (!['cloud-look', 'cloud-now'].includes(what)) onRuntime('remote', { phase: what, code: now.problem ? 'problem' : 'ok' }); show(); onState(Boolean(now.on)); watching();
  };
  /** → false: the person did not agree. */
  const open = async () => { asked = sure = going = false; if ('can' in now && !now.can) { show(); return true; } if (!await consent(document, now.way)) { show(); return false; } if (await before()) await tell('cloud-on', AGREED); else { now = { ...now, problem: NOT_SHUT }; show(); } return true; };
  for (const w of WAYS) $(`cloud-way-${w}`)?.addEventListener('change', () => { asked = sure = going = false; void tell('cloud-way', w).then(open); }); // off first, and the consent of the other: it says who gets what
  $('cloud-forget').addEventListener('click', () => { if (!going) { going = true; sure = false; show(); return; } asked = going = false; void tell('cloud-forget'); });
  $('cloud-own-form')?.addEventListener('submit', event => { event.preventDefault(); const typed = $('cloud-own-words').value.trim(); if (typed) void tell('cloud-pair', typed).then(() => { if (now.paired) $('cloud-own-words').value = ''; }); });
  $('cloud-own-scan')?.addEventListener('click', () => void tell('cloud-scan'));
  for (let i = 0; i < 3; i++) $(`signin-ask-n${i}`)?.addEventListener('click', () => { const n = Number($(`signin-ask-n${i}`).textContent); if (!shown || !now.ask?.numbers?.includes(n)) return; for (let j = 0; j < 3; j++) { const b = $(`signin-ask-n${j}`); if (b) b.disabled = true; } void tell('cloud-allow', `${shown} ${n}`); });
  $('signin-ask-no')?.addEventListener('click', () => { if (shown) void tell('cloud-refuse', shown); });
  $('signin-ask-ok')?.addEventListener('click', () => void tell('cloud-seen'));
  // The personal relay's download page, shown whatever the switch is and whether paired (#2930): opened here, or its address copied to the computer it goes on.
  $('cloud-own-link-copy')?.addEventListener('click', async () => { const note = $('cloud-own-link-note'); if (note) note.textContent = await copy($('cloud-own-download').href) === false ? '沒複製成，請按住「下載個人中轉站」自己複製。' : '複製好了，傳到要裝的電腦上打開。'; });
  $('cloud-url-copy').addEventListener('click', async () => { if ($('cloud-url-copy').disabled) return; $('cloud-url-note').textContent = await copy(now.url) === false ? '沒複製成，請按住網址自己複製。' : '複製好了，貼到 AI 的「新增自訂連接器」。'; });
  $('cloud-code-copy').addEventListener('click', async () => { if (!asked || !now.code) return; $('cloud-code-copied').textContent = await copy($('cloud-code-text').textContent) === false ? '沒複製成，請照著輸入。' : '複製好了，貼到 AI 打開的登入頁。'; }); // issue 2322
  $('cloud-code').addEventListener('click', () => { asked = true; $('cloud-code-copied').textContent = ''; void tell('cloud-code'); });
  $('cloud-new-key').addEventListener('click', () => { if (!sure) { sure = true; show(); return; } asked = sure = false; void tell('cloud-new-key'); });
  heard(() => void tell('cloud-now')); /* 'cloud-look' asks the host, whose answer is this event again: round and round, ten times a second */ void tell(begin);
  return { look: () => { asked = sure = going = false; return tell('cloud-look'); }, get on() { return Boolean(now.on); }, open, get offered() { return Boolean(now.offered); }, /** may it be turned on here? */ get can() { return !('can' in now) || Boolean(now.can); },
    /** Another AI mode was chosen (flow/ai-mode.js): it only ever shuts it; to open it is the person's own switch. */
    async turn(on) { asked = sure = false; if (!on && now.on) await tell('cloud-off'); },
    watch(f) { watching = f; f(); } };
}
