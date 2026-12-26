// 流程層・AI 模式 (docs/REMOTE.md, issue 2338). One of two, in the ⋯ menu:
//   local  手機的 AI, as ever; nothing leaves the phone
//   mcp    an outside AI works the app (devices/platform/remote-switch.js, cloud-switch.js): each way in is opened by its own switch, after the consent
// On the web page (issue 2784) the ways are WebMCP (devices/platform/web-mcp.js, in wifi's place) and the host, one on at a time.
// Going back to the phone's own shuts both ways in. What is on is read from the switches themselves, so there is no second place that could say something else.
import { el } from '../devices/display/dom.js?v=0.20.117';

const OF_MCP = ['remote-control', 'webmcp-control', 'cloud-control'], MODES = ['local', 'mcp'];

export function setupAIMode({ document, wifi = null, cloud = null, chosen = () => {} /* MCP was chosen by hand */, stays = false /* the web page: MCP stays chosen when its ways are shut one for the other */, onRuntime = () => {} }) {
  const card = el(document, 'ai-mode'); if (!card || !(wifi || cloud)) return null;
  const $ = id => el(document, id); let picked = null, changing = false;
  const now = () => (wifi?.on || cloud?.on || picked === 'mcp' ? 'mcp' : 'local');
  const show = () => {
    const mode = now(); card.hidden = false; if (stays && mode === 'mcp') picked = mode;
    for (const m of MODES) $(`ai-mode-${m}`).checked = m === mode;
    for (const id of OF_MCP) el(document, id)?.classList?.toggle('of-another-mode', mode !== 'mcp'); // the cards below are its own
  };
  async function pick(mode) {
    if (changing || mode === now()) return show();
    changing = true;
    try { if (mode === 'local') { await cloud?.turn(false); await wifi?.turn(false); } picked = mode; if (mode === 'mcp') chosen(); onRuntime('ai-mode', { phase: mode }); }
    finally { changing = false; show(); }
  }
  for (const m of MODES) $(`ai-mode-${m}`).addEventListener('change', () => void pick(m));
  show();
  return { show, pick, get mode() { return now(); } };
}
