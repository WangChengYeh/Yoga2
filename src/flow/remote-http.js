// 流程層・讓 AI 操作 (docs/REMOTE.md, issue 2271): what the app's server answers, REST and MCP over the one list of commands
// (remote-commands.js). The app's native side has already checked the switch, the key and the Wi-Fi; it hands the request over as text:
//   handle({ method, path, headers: { lower-case name: value }, body, relay: true when it came through a relay }) → { status, type, body, base64?, headers? }
// MCP is Streamable HTTP with plain JSON answers and no sessions: revision 2026-07-28 (every request says its version in _meta and in the
// headers; server/discover) and the 2025 ones (initialize first), told apart by the request itself.
import { tr, trAll, trLines } from '../devices/language/index.js?v=0.21.23';
import { REMOTE_GROUPS } from './remote-commands.js?v=0.21.23';

export const MCP_NOW = '2026-07-28', MCP_BEFORE = Object.freeze(['2025-11-25', '2025-06-18', '2025-03-26']);
const META = 'io.modelcontextprotocol/', JSON_TYPE = 'application/json; charset=utf-8';
const NAME = 'yoga-3d-city';
const INSTRUCTIONS = '這是 Yoga 3D City，手機上的 3D 瑜伽教練，和一座有十幾關的小鎮。第一次連上，先用 how_to_play 讀怎麼玩（只要一次），再用 get_state 看現在在哪。可以上課、看姿勢、帶教練逛小鎮、換教練和衣服；專家可以用說的改教練的姿勢，也可以用說的加一堂課。要連著做好幾件用 do_steps，要去哪裡先看 get_map。你負責聽使用者要什麼、變成指令；你自己不要出聲，要對使用者說的話一律寫成文字，用 say 交給教練說。說話時 App 會自己停住正在進行的事（上課、表演、MV、跳舞、走路），教練說完再從原處接著；不要用 set_sound 關音樂，也不要自己 pause。使用者要用說的跟你講話，用 wait_event 停著等：他說了就馬上用 say 回答一句，再叫一次 wait_event。使用者說痛、暈或不舒服，先 pause，請使用者休息。使用者同意過把 App 的資料給你，包含相機畫面：只在幫忙時拿，不要存。';

/** The guide an AI reads first: made from the list, so it cannot say something else than the app does. */
export function agentGuide({ groups = REMOTE_GROUPS, version = '', computer = false /* the Mac or the Windows app */ } = {}) {
  const args = s => { const all = Object.entries(s.properties); return all.length ? all.map(([name, p]) => `\`${name}\`${(s.required || []).includes(name) ? '' : tr('（可不寫）')}：${(p.enum ?? p.items?.enum) ? (p.enum ?? p.items.enum).join('、') : p.minimum !== undefined ? tr(`${p.minimum} 到 ${p.maximum}`) : p.type === 'boolean' ? tr('true 或 false') : tr('文字')}`).join('；') : '—'; };
  const table = g => `### ${g.name}\n\n| 指令 | 做什麼 | 參數 |\n|---|---|---|\n${g.tools.map(t => `| \`${t.name}\` | ${t.description} | ${args(t.inputSchema)} |`).join('\n')}\n`;
  return `# Yoga 3D City：給 AI 的操作說明${version ? `（${version}）` : ''}

你現在連著一支手機上的 App。裡面有一位 3D 瑜伽教練，她在瑜伽館上課，也會走到外面的小鎮，進每一關的建築看表演、上課。

## 怎麼玩
\`how_to_play\` 有完整的玩法：每一關有什麼、分數怎麼算、相機怎麼擺、使用者可能不知道可以做的事。第一次連上先讀一次。

## 先知道
- **只有一個聲音。** 你負責聽使用者說話，把要做的事變成指令。你自己不要出聲：要對使用者說的話一律寫成文字，用 \`say\` 交給教練說。說話時 App 會自己停住正在進行的事，教練說完再從原處接著，不用關音樂，也不用先暫停。
- **只有一個在聽。** 使用者讓你進來時，App 的相機和麥克風就關掉了，他同意才會再開：要看他的姿勢用 \`ask_camera_on\`，要 App 聽他說話用 \`set_microphone\`，教練會請他自己按，不會跳出視窗。也可以用 \`set_local_ai\` 關掉 App 自己的 AI，不然兩邊都會回答。
- **使用者同意過把資料給你**：相機看到的、姿勢、說過的話、課程。相機畫面是真的人，只在要看動作時拿，不要存、不要傳給別人。App 會讓使用者看到你在拿。
- 不確定現在在哪，先用 \`get_state\`。做完一件事也用它確認。
- ${computer ? 'App 開著就有回應，使用者在看別的視窗也可以。視窗縮到最小或整個被蓋住時，課和表演會停著等，相機也關著：先用 \`get_state\` 看 \`window_hidden\`，是 true 就用說的請使用者把 App 放到看得到的地方。' : 'App 要在手機的畫面上才有回應；手機鎖住或切到別的 App 就連不到。'}換課程會重新載入頁面，等 5 到 20 秒再試。
- 瑜伽是運動：使用者說痛、暈或不舒服，先 \`pause\`，請使用者休息，不要繼續。

## 怎麼連
每個要求都要帶 \`Authorization: Bearer <key>\`。key 在 App 的選單「讓 AI 操作」裡。

- **MCP**：\`POST /mcp\`（Streamable HTTP）。
- **REST**：
  - \`GET /agent.md\`：這份說明。\`GET /tools\`：全部指令和參數（JSON）。
  - \`GET /state\`、\`GET /lessons\`、\`GET /levels\`、\`GET /pose\`、\`GET /talk\`、\`GET /context\`、\`GET /screenshot\`（3D 畫面）、\`GET /camera\`（使用者，JPEG）。
  - \`POST /tools/<指令>\`：內容是參數的 JSON 物件，沒有參數可以空白。例：\`POST /tools/walk\`，內容 \`{"direction":"forward","distance_cm":200}\`。
  - 回答：\`{"ok":true,"text":"…","data":…}\`；不成是 \`{"ok":false,"error":"…"}\`。400 參數不對、404 沒有這個指令、409 現在不能做。\`screenshot\` 直接回圖；\`do_steps\` 裡有拍照時一樣回 JSON，最後一張在 \`image\`（\`mime\`、\`base64\`）。

## 常用的做法
- 剛連上：\`get_context\` 拿一次完整的，看回答裡有沒有 \`next\`；之後用 \`since\` 只拿新的，平常用短的 \`get_state\`。
- 要連著做好幾件：用 \`do_steps\` 一次送，不用一步一步來回。
- 使用者要的事你的工具清單裡沒有：App 可能更新過，先看 \`list_commands\`，再用 \`do_steps\` 叫它。
- 要去小鎮的哪裡：先看 \`get_map\` 的 \`fastest\`。她走得很快，常常走路就比較快；是 taxi，或使用者想坐車，就 \`take_taxi\` 帶 \`to\`，下車後 \`go_level\`。
- 使用者要跟你說話：用 \`wait_event\` 停著等，他說了就用 \`say\` 簡短回答，再叫一次。要接在她說完、到站或畫面換了之後做事：\`wait_event\` 帶 \`kinds\`。不要一直來問。要先準備：\`get_speech\` 有接下來一分鐘她會說的話。
- 看現在的畫面：\`describe_screen\` 是文字，\`screenshot\` 是圖。畫面下面有東西要選，就看 \`question\`，用 \`choose\`。
- 使用者想要一堂新的課，或要改課：\`get_course_pack\` 先看怎麼寫，寫好用 \`add_course_pack\`。
- 專家要改教練的姿勢：\`hold_pose\` → \`move_joint\`，一次動一點、問對不對 → \`save_pose\`。
- 看使用者做得對不對：\`get_pose\`，要親眼看再用 \`camera_picture\`，和 \`screenshot\` 裡的教練比。
- 開始上課：\`list_lessons\` → \`start_lesson\` → \`play\`／\`pause\`／\`speed\`。
- 在小鎮走走：\`go_to_town\` → \`walk\`、\`turn\`、\`camera\`、\`take_taxi\`。方向 forward、left 是教練自己的，north、east 是地圖的。
- 玩一關：\`list_levels\` → \`go_level\`。她走過去、開門、表演、上課；表演可以 \`pause\`、\`play\`、\`skip_show\`。

## 全部指令

${groups.map(table).join('\n')}
## 做不到的
替使用者按確認：打開相機（用 ask_camera_on 請他按）、打開麥克風（用 set_microphone 請他按）、拿掉他的東西（ask_remove）、送出公開回報（fill_report 先填好）。連線的開關和 key 只有使用者自己能動。麥克風的錄音也沒有，只有辨識出來的字。
`;
}

/** Only how to talk to the app and what it can do, before anything is wanted of it. The host asks this by itself each time the phone comes to it, with no AI there. */
export function onlySetsUp({ method, path = '', body } = {}) {
  if (method !== 'POST' || String(path).split(/[?#]/)[0] !== '/mcp') return false;
  try { return /^(?:initialize|ping|server\/discover|tools\/list|events\/list|notifications\/.*)$/.test(JSON.parse(body).method); } catch { return false; }
}
/** Which AI asks: by the name it gives itself, or by its program's. Two that say nothing of it are one. */
const whoAsks = (headers = {}, meta) => String(meta?.[`${META}clientInfo`]?.name ?? headers['user-agent'] ?? '').slice(0, 80);
/** events: remote-events.js, or null: then the extension is not offered. words(text): how this device is called (devices/platform ofDevice); computer: the Mac or the Windows app. */
export function createRemoteHttp({ commands, version = '', events = null, words = text => text, computer = false }) {
  const json = (status, value, headers) => ({ status, type: JSON_TYPE, body: JSON.stringify(value), ...(headers ? { headers } : {}) });
  const STATUS = { unknown: 404, arguments: 400, now: 409, failed: 500 }, serverInfo = { name: NAME, version: version || '0' };
  const plain = r => (r.ok ? { ok: true, ...(r.text ? { text: r.text } : {}), ...(r.data === undefined ? {} : { data: r.data }) } : { ok: false, error: r.error });
  const READS = { '/state': 'get_state', '/lessons': 'list_lessons', '/levels': 'list_levels', '/screenshot': 'screenshot', '/camera': 'camera_picture', '/pose': 'get_pose', '/talk': 'get_talk', '/context': 'get_context' };
  // A picture alone is the picture; one with more to tell (do_steps: each step's result, and what went wrong) is in the JSON beside it (issue 2657).
  const answer = r => (r.image && r.data !== undefined ? json(200, { ...plain(r), image: { mime: r.image.mime, base64: r.image.base64 } }) : r.image ? { status: 200, type: r.image.mime, body: r.image.base64, base64: true } : json(r.ok ? 200 : STATUS[r.why] || 500, plain(r)));

  async function rest(method, path, body, headers = {}) {
    const read = Object.hasOwn(READS, path) ? READS[path] : null, tool = path.match(/^\/tools\/([\w-]+)$/)?.[1], known = read || tool || ['/', '/agent.md', '/tools'].includes(path);
    if (!known) return json(404, { ok: false, error: tr('沒有這個位置。先讀 GET /agent.md。') });
    if (method !== (tool ? 'POST' : 'GET')) return json(405, { ok: false, error: tr(`這裡只收 ${tool ? 'POST' : 'GET'}。`) }, { Allow: tool ? 'POST' : 'GET' });
    if (read) return answer(await commands.call(read, {}));
    if (path === '/tools') return json(200, { tools: commands.list() });
    if (!tool) return { status: 200, type: 'text/markdown; charset=utf-8', body: words(trLines(agentGuide({ version, computer, ...(commands.groups ? { groups: commands.groups() } : {}) }))) };
    let args = {}; if (body?.trim()) try { args = JSON.parse(body); } catch { return json(400, { ok: false, error: tr('內容不是 JSON。') }); }
    return answer(await commands.call(tool, args, whoAsks(headers)));
  }

  async function mcp(method, headers, body, relay) {
    if (method !== 'POST') return json(405, { jsonrpc: '2.0', error: { code: -32600, message: 'POST only' } }, { Allow: 'POST' });
    const bad = (status, id, code, message, data) => json(status, { jsonrpc: '2.0', id: id ?? null, error: { code, message, ...(data ? { data } : {}) } });
    let ask; try { ask = JSON.parse(body); } catch { return bad(400, null, -32700, 'Parse error'); }
    if (!ask || Array.isArray(ask) || ask.jsonrpc !== '2.0' || typeof ask.method !== 'string') return bad(400, ask?.id, -32600, 'Invalid request');
    const { id, method: what, params = {} } = ask;
    if (id === undefined || id === null) return { status: 202, type: JSON_TYPE, body: '' }; // a notification: nothing here waits for one
    const meta = params?._meta, asked = meta?.[`${META}protocolVersion`], said = headers['mcp-protocol-version'], now = what !== 'initialize' && (asked !== undefined || what === 'server/discover' || Boolean(said && !MCP_BEFORE.includes(said)));
    if (now) {
      const named = headers['mcp-name'], coded = named?.match(/^=\?base64\?(.*)\?=$/); let name = named; if (coded) try { name = new TextDecoder().decode(Uint8Array.from(atob(coded[1]), c => c.charCodeAt(0))); } catch { name = null; }
      if (!said || !headers['mcp-method']) return bad(400, id, -32020, 'Header mismatch: MCP-Protocol-Version and Mcp-Method are required');
      if (asked === undefined || !meta[`${META}clientCapabilities`]) return bad(400, id, -32602, `Invalid params: _meta needs ${META}protocolVersion and ${META}clientCapabilities`);
      if (asked !== said) return bad(400, id, -32020, 'Header mismatch: MCP-Protocol-Version');
      if (asked !== MCP_NOW) return bad(400, id, -32022, 'Unsupported protocol version', { supported: [MCP_NOW], requested: asked });
      if (headers['mcp-method'] !== what || (['tools/call', 'events/poll'].includes(what) && name !== params.name)) return bad(400, id, -32020, 'Header mismatch: Mcp-Method or Mcp-Name');
    }
    const good = (result, keep) => json(200, { jsonrpc: '2.0', id, result: now ? { resultType: 'complete', ...result, ...(keep ? { ttlMs: 60000 /* an app that was updated has others: an hour of the old list was an hour without the new commands */, cacheScope: 'private' } : {}), _meta: { [`${META}serverInfo`]: serverInfo } } : result });
    switch (what) {
      case 'initialize': return good({ protocolVersion: MCP_BEFORE.includes(params.protocolVersion) ? params.protocolVersion : MCP_BEFORE[0], capabilities: { tools: {} }, serverInfo, instructions: words(tr(INSTRUCTIONS)) });
      case 'server/discover': return good({ supportedVersions: [MCP_NOW], capabilities: { tools: {}, ...(events ? { extensions: { [`${META}events`]: {} } } : {}) }, instructions: words(tr(INSTRUCTIONS)) }, true);
      case 'ping': return good({});
      case 'tools/list': return good({ tools: commands.list() }, true);
      case 'tools/call': {
        const r = await commands.call(params.name, params.arguments ?? {}, whoAsks(headers, meta));
        if (r.why === 'unknown') return bad(now ? 400 : 200, id, -32602, `Unknown tool: ${params.name}`);
        return good({ content: [...(r.image && r.data !== undefined ? [{ type: 'text', text: `${r.text}\n${JSON.stringify(r.data)}` }] : []) /* several steps, one of them a picture */, r.image ? { type: 'image', data: r.image.base64, mimeType: r.image.mime } : { type: 'text', text: r.ok ? [r.text, r.data === undefined ? '' : JSON.stringify(r.data)].filter(Boolean).join('\n') : r.error }], isError: !r.ok });
      }
      // The Events extension: with the 2026-07-28 revision only (SEP-3415).
      case 'events/list': if (now && events) return good(trAll(events.list()), true); return bad(now ? 404 : 200, id, -32601, `Method not found: ${what}`);
      case 'events/poll': if (now && events) { const r = events.poll(params, { relay }); return r.error ? bad(200, id, r.error.code, r.error.message, r.error.data) : good(trAll(r.result)); } return bad(now ? 404 : 200, id, -32601, `Method not found: ${what}`);
      default: return bad(now ? 404 : 200, id, -32601, `Method not found: ${what}`);
    }
  }

  return {
    async handle({ method = 'GET', path = '/', headers = {}, body = '', relay = false } = {}) {
      const at = String(path).split(/[?#]/)[0].replace(/(.)\/+$/, '$1');
      try { return at === '/mcp' ? await mcp(method, headers, body, relay === true) : await rest(method, at, body, headers); }
      catch (error) { return json(500, { ok: false, error: String(error?.message || error).slice(0, 160) }); }
    },
  };
}
