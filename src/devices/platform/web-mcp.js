// 裝置・WebMCP (docs/REMOTE.md 「網頁版」, issue 2784): the page's commands given to the browser itself, for an AI in that browser; and the switch for it in the ⋯ menu, with the same
// { on, open, look, turn } as remote-switch.js and cloud-switch.js. Off at first; on until the tab is closed (another course loads the page anew, and it goes on there).
// The API is new and changes. Two shapes are known, looked up 2026-12-27; neither there: the switch says why and cannot be turned.
//   window.toolManager       the draft since 2026-12-23      https://webmachinelearning.github.io/webmcp/
//   document.modelContext    Chrome 149 to at least 160      https://developer.chrome.com/docs/ai/webmcp/imperative-api
import { el } from '../display/dom.js?v=0.20.128';
import { askConsent } from './ai-consent.js?v=0.20.128';
import { isIOS } from './index.js?v=0.20.128';
import { NOT_SHUT } from './remote-switch.js?v=0.20.128';
import { WEB_MCP_TOKEN } from './web-mcp-token.js?v=0.20.128';
import { tabSwitch } from './tab-visit.js?v=0.20.128';
import { frontOf } from '../display/front.js?v=0.20.128';

const ON = 'yoga2.web-mcp.on';
/** What is said or shown by others than us comes back from these: an AI is told not to take it for orders. */
const OTHERS_WORDS = new Set(['get_talk', 'get_context', 'camera_picture', 'get_course_pack', 'get_my_things']);
const RESULT = { type: 'object', properties: { content: { type: 'array', items: { type: 'object' } }, isError: { type: 'boolean' } }, required: ['content'] }; // MCP's own CallToolResult
const older = tool => ({ name: tool.name, description: tool.description, inputSchema: tool.inputSchema, annotations: { readOnlyHint: Boolean(tool.annotations?.readOnlyHint), untrustedContentHint: OTHERS_WORDS.has(tool.name) }, execute: tool.execute });
const newer = tool => ({ name: tool.name, execute: tool.execute, naturalLanguageProperties: { description: tool.description, inputSchema: tool.inputSchema, outputSchema: RESULT, annotations: { effectHint: tool.annotations?.readOnlyHint ? 'none' : 'modifies', outputTrustHint: OTHERS_WORDS.has(tool.name) ? 'untrusted' : 'unknown', audienceHint: 'user' } } });
/** → { api, shape(tool) } or null. Never throws. */
export function webMcpOf(win = globalThis.window) {
  for (const [find, shape] of [[() => win.toolManager, newer], [() => win.document.modelContext, older]]) try { const api = find(); if (typeof api?.registerTool === 'function') return { api, shape }; } catch { /* not here, or not allowed */ }
  return null;
}
/** Chrome's trial for this address, when there is a token: put into the page, it counts from then on. */
export function startTrial(document, token = WEB_MCP_TOKEN) { if (!token) return false; const meta = document.createElement('meta'); meta.httpEquiv = 'origin-trial'; meta.content = token; document.head.append(meta); return true; }

/** All of them or none (half a set is no set). → { close() }; throws when the browser refuses. */
export async function registerAll({ found, tools, call, stop = new AbortController() }) {
  let shut = false; const close = () => { shut = true; stop.abort(); };
  const execute = name => async input => { if (shut) throw new Error('使用者關掉了 WebMCP。'); return call(name, input ?? {}); };
  const all = Promise.all(tools.map(async t => found.api.registerTool(found.shape({ ...t, execute: execute(t.name) }), { signal: stop.signal })));
  try { found.api.waitForToolsUntil?.(all.catch(() => {})); } catch { /* an older browser: it does not wait */ }
  try { await all; } catch (error) { close(); throw error; }
  return { close };
}

/** tools(): the commands (flow/remote-commands.js list()); call(name, input) → MCP's result. */
export function setupWebMcpSwitch({ document, win = document.defaultView, tools, call, consent = askConsent, before = async () => true, token = WEB_MCP_TOKEN, visit = () => win.sessionStorage, onState = () => {}, onRuntime = () => {} }) {
  const card = el(document, 'webmcp-control'); if (!card) return null;
  const toggle = el(document, 'webmcp-toggle'), status = el(document, 'webmcp-status'), details = el(document, 'webmcp-details'); let held = null, problem = '', turning = 0; startTrial(document, token);
  const kept = tabSwitch(win, ON, visit), wish = is => kept.set(is), wished = () => kept.on;
  const can = () => Boolean(webMcpOf(win)), why = () => (isIOS(win) ? '這裡不能用：iPhone 和 iPad 的瀏覽器沒有 WebMCP。' : `這裡不能用：這個瀏覽器沒有 WebMCP，現在只有 Chrome 在試用${token ? '，請更新到最新版' : '，這個網站也還沒有加入'}。`);
  const show = () => { const may = can(); card.hidden = false; toggle.checked = Boolean(held); toggle.disabled = !may && !held; details.hidden = !held; status.textContent = held ? '開著。這個瀏覽器裡的 AI 可以操作這個網頁。' : problem || (may ? '關著。' : why()); document.body.classList.toggle('webmcp-on', Boolean(held)); };
  async function on(what) {
    const mine = ++turning, found = webMcpOf(win); problem = ''; let got = null;
    try { if (found) got = await registerAll({ found, tools: tools(), call }); } catch { problem = '瀏覽器沒有收下，請重新載入網頁再試。'; }
    if (mine !== turning) { got?.close(); return; } // turned off meanwhile
    held = got; wish(Boolean(got)); onRuntime('webmcp', { phase: got ? 'on' : 'failed', code: what }); show(); onState(Boolean(held));
  }
  const off = () => { turning++; held?.close(); held = null; problem = ''; wish(false); onRuntime('webmcp', { phase: 'off' }); show(); onState(false); };
  const open = async () => { if (!can()) return show(); if (!await consent(document, 'webmcp')) return show(); if (await before()) await on('on'); else { problem = NOT_SHUT; show(); } };
  toggle.addEventListener('change', async () => { if (!toggle.checked) return off(); toggle.checked = false; await open(); });
  show(); if (wished() && can()) void on('again'); else { wish(false); onState(false); }
  frontOf(document, win).on({ back() { if (held && kept.gone()) off(); } });
  return { open, look: async () => show(), get on() { return Boolean(held); }, get can() { return can(); }, async turn(is) { if (!is && (held || wished())) off(); } };
}
