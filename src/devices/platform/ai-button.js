// 裝置・AI 圖示 (docs/REMOTE.md 「AI 圖示」, issue 2781). ChengYeh, 2026-12-27: 「需要一個AI icon 表示AI 是開/關」: whether an outside AI may work the app, beside the camera, the
// microphone and the sound and drawn as they are. It reads the switches themselves (remote-switch.js, cloud-switch.js) and keeps nothing of its own but which way was on last.
//   off   crossed out; pressed: the consent, then the way that was on last opens (the same Wi-Fi the first time)
//   on    an AI may come in, none is here; live: one is. Pressed: every way in is shut at once
import { el } from '../display/dom.js?v=0.20.118';
const LAST = 'yoga2.remote.last-way';
const WORDS = { off: '外部 AI（關著）', on: '外部 AI（開著，還沒有 AI 連進來）', live: '外部 AI（開著，正連著）' };
/** wifi, cloud: the switches, or null; here(): is an AI working the app now? opened(): the person has just turned it on here. → { show, get look } or null */
export function setupAIButton({ document, wifi = null, cloud = null, here = () => false, choose = null /* the web page: no way was on yet, or it cannot be used now: the person picks one in the menu */, opened = () => {}, storage = globalThis.localStorage, onRuntime = () => {} }) {
  const button = el(document, 'ai-toggle'); if (!button || !(wifi || cloud)) return null; let changing = false, look = 'off';
  const last = () => { try { return storage?.getItem(LAST) === 'cloud' && cloud?.offered ? cloud : wifi ?? cloud; } catch { return wifi ?? cloud; } };
  const known = () => { try { return Boolean(storage?.getItem(LAST)); } catch { return false; } };
  const show = () => {
    const any = Boolean(wifi?.on || cloud?.on); look = any ? (here() ? 'live' : 'on') : 'off'; button.hidden = false;
    button.dataset.look = look; button.setAttribute('aria-pressed', String(any)); button.setAttribute('aria-label', WORDS[look]); button.title = WORDS[look];
    if (any) try { const way = cloud?.on && !wifi?.on ? 'cloud' : 'wifi'; if (storage?.getItem(LAST) !== way) storage?.setItem(LAST, way); } catch { /* storage off */ }
  };
  button.addEventListener('click', async event => {
    if (changing || event?.isTrusted === false) return; // a press made by a program is nobody's
    changing = true;
    try { if (wifi?.on || cloud?.on) { await cloud?.turn(false); await wifi?.turn(false); onRuntime('ai-button', { phase: 'off' }); } else { const way = last(); if (choose) { await way.look(); if (!known() || way.can === false) return choose(); } await way.open(); if (way.on) { onRuntime('ai-button', { phase: 'on' }); opened(); } } }
    finally { changing = false; show(); }
  });
  show();
  return { show, get look() { return look; } };
}
