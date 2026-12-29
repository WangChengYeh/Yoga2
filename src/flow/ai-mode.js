// 流程層・AI 模式 (docs/REMOTE.md, issue 2338). ChengYeh, 2026-12-27: 「全部就3個AI, 手機上的AI, WiFi AI, 雲端AI, 三選一」. One of three, in the ⋯ menu:
//   local  手機上的 AI, as ever; nothing leaves the phone
//   wifi   an AI on a computer in the same Wi-Fi works the app (devices/platform/remote-switch.js); on the web page, one in this browser (web-mcp.js) in its place
//   cloud  an AI in the cloud does (cloud-switch.js), through the relay or the owner's host
// To choose one is to turn it on, after its consent; who does not agree stays with what was chosen before. The one before is really off before another is on (remote.js, asks).
// What is on is read from the ways themselves, so there is no second place that could say something else. A way this app does not have is not listed.
import { el } from '../devices/display/dom.js?v=0.20.140';

export function setupAIMode({ document, wifi = null, cloud = null, web = false, onRuntime = () => {}, picked = () => {} /* another one was chosen, or tried */ }) {
  const card = el(document, 'ai-mode'); if (!card || !(wifi || cloud)) return null;
  const NEAR = web ? 'webmcp' : 'remote', ways = { wifi: { way: wifi, box: `${NEAR}-toggle`, row: `ai-row-${web ? 'webmcp' : 'wifi'}`, card: `${NEAR}-control` }, cloud: { way: cloud, box: 'cloud-toggle', row: 'ai-row-cloud', card: 'cloud-control' } };
  let tried = null /* chosen, and it could not be turned on: it says why */, changing = false;
  const on = () => (cloud?.on ? 'cloud' : wifi?.on ? 'wifi' : null), now = () => on() ?? tried ?? 'local', has = m => Boolean(ways[m].way) && (m !== 'cloud' || cloud.offered !== false);
  const show = () => {
    if (cloud?.on && wifi?.on) void wifi.turn(false); // both, from before there were three: the cloud stays
    if (on()) tried = null; const mode = now(); card.hidden = false; el(document, 'ai-mode-local').checked = mode === 'local';
    for (const [m, { box, row, card: its }] of Object.entries(ways)) {
      const b = el(document, box), r = el(document, row); if (b) b.checked = m === mode; if (r) r.hidden = !has(m);
      el(document, its)?.classList?.toggle('of-another-mode', m !== mode); // each one's own words and settings, only while it is chosen
    }
    const outside = el(document, 'ai-mode-outside'); if (outside) outside.hidden = !has('wifi') && !has('cloud');
  };
  async function pick(mode) {
    if (changing || mode === on() || mode === now() && mode === 'local' || mode !== 'local' && !has(mode)) return show();
    changing = true;
    try {
      if (mode === 'local') { tried = null; await cloud?.turn(false); await wifi?.turn(false); }
      else { const { way } = ways[mode]; if (web) await way.look(); /* the host is asked whether it can be used, only by who chooses it */ if (await way.open() !== false && !way.on) { tried = mode; for (const m of ['wifi', 'cloud']) if (m !== mode) await ways[m].way?.turn(false); } }
      onRuntime('ai-mode', { phase: now() });
    } finally { changing = false; show(); picked(); }
  }
  el(document, 'ai-mode-local').addEventListener('change', () => pick('local')); for (const [m, { box, way }] of Object.entries(ways)) if (way) el(document, box)?.addEventListener('change', () => pick(m));
  show();
  return { show, pick, get mode() { return now(); } };
}
