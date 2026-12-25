// 流程層・AI 模式 (docs/REMOTE.md, issue 2338). The person, 2026-12-25: 「有多種模式：mcp or 導向我的LLM」. One of three, in the ⋯ menu:
//   local  手機的 AI, as ever; nothing leaves the phone
//   mcp    an outside AI works the app (devices/platform/remote-switch.js, cloud-switch.js): each way in is opened by its own switch, after the consent
//   mac    the person talks to the app, and the LLM on their own Mac answers and works it (mac-ai.js), over the cloud's line and its pairing
// Never two at once: two AIs would pull at the same app. Going to another one shuts the one before first. What is on is read from the switches
// themselves, so there is no second place that could say something else.
import { el } from '../devices/display/dom.js?v=0.20.70';
import { askConsent, AGREED } from '../devices/platform/ai-consent.js?v=0.20.70';

const SEEN = { 'remote-control': ['mcp'], 'cloud-control': ['mcp', 'mac'] /* the pairing, till it is done */, 'cloud-switch-row': ['mcp'], 'cloud-paired': ['mcp'], 'cloud-note': ['mcp'], 'mac-ai-status': ['mac'], 'mac-ai-note': ['mac'] };

export function setupAIMode({ document, wifi = null, cloud = null, mac = null, consent = askConsent, onMac = () => {} /* the outside AI is shut out: what it had turned over goes back */, onRuntime = () => {} }) {
  const card = el(document, 'ai-mode'); if (!card || !(wifi || cloud)) return null;
  const $ = id => el(document, id), MODES = ['local', 'mcp', 'mac'].filter(m => $(`ai-mode-${m}`)) /* a store's app has no my LLM in its page (scripts/store-page.mjs) */; let picked = null, changing = false;
  const now = () => (mac?.on ? 'mac' : wifi?.on || cloud?.on || picked === 'mcp' ? 'mcp' : 'local');
  const show = () => {
    const mode = now(); card.hidden = false; if (MODES.includes('mac')) $('ai-mode-mac-row').hidden = !(mac && cloud?.offered);
    for (const m of MODES) $(`ai-mode-${m}`).checked = m === mode;
    // Of the cards below only what this mode needs is seen; my LLM needs the cloud's line and its pairing, not how an outside AI logs in.
    for (const [id, modes] of Object.entries(SEEN)) el(document, id)?.classList?.toggle('of-another-mode', !modes.includes(mode) || id === 'cloud-control' && mode === 'mac' && cloud?.paired === true /* 「Claude 登入過，可以操作 App」 stood under my LLM, where it may not */);
    mac?.show();
  };
  async function pick(mode) {
    if (changing || mode === now()) return show();
    changing = true;
    try {
      if (mode === 'mac') {
        if (!mac || !cloud?.offered || !await consent(document)) return;
        await wifi?.turn(false); if (!cloud.on) await cloud.turn(true, AGREED); picked = null; mac.turn(true); onMac();
      } else {
        // The Mac's line is the one an outside AI comes in by as well: it is cut, and opened again only by its own switch.
        mac?.turn(false); await cloud?.turn(false); if (mode === 'local') await wifi?.turn(false); picked = mode;
      }
      onRuntime('ai-mode', { phase: mode });
    } finally { changing = false; show(); }
  }
  for (const m of MODES) $(`ai-mode-${m}`).addEventListener('change', () => void pick(m));
  show();
  return { show, pick, get mode() { return now(); } };
}
