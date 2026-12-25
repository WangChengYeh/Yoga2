// 流程層・用我的 Mac 當 AI (docs/REMOTE.md): what the rules do not know goes to the LLM on the owner's own Mac, over the line the phone already has to
// its host (devices/platform/cloud-switch.js; report-server/mac_llm.py). It answers with what she says and which commands to run; each is run here
// through the one list an outside AI has (remote-commands.js), checked as theirs are, so it can do no more than they can: the camera stays the person's.
// Off until the person chooses it (ai-mode.js) and agrees that everything goes to an outside LLM. No answer, too late, or the use is up: null, and why in words;
// the caller goes on with the phone's own AI.
import { el } from '../devices/display/dom.js?v=0.20.71';
import { AGREED } from '../devices/platform/ai-consent.js?v=0.20.71';
import { REMOTE_TOOLS } from './remote-commands.js?v=0.20.71';

export const MAC_KEY = `yoga2.mac.ai.${AGREED}`, LONGEST = 24000, REST = 60000; // ms for one answer (the Mac gives up at 20 s); how long it is left alone after it could not
const TALK = 8, WORDS = 500;
/** She says the answer herself, and what only looks is sent with the question. Those that turn off the ears or the mouth of the app are no answer to a sentence. */
const NOT_HERE = new Set(['say', 'set_microphone', 'set_local_ai', 'camera_off']);
const USED = REMOTE_TOOLS.filter(t => !t.annotations.readOnlyHint && !NOT_HERE.has(t.name));
const wants = s => Object.entries(s.properties || {}).map(([name, p]) => `${name}${(s.required || []).includes(name) ? '' : '?'}: ${p.enum ? p.enum.join('|') : p.type || 'any'}`).join(', ');
export const COMMAND_LIST = USED.map(t => `${t.name}(${wants(t.inputSchema)})：${t.description}`).join('\n');
/** The camera's picture goes only with a sentence that is about what is seen: it makes the question longer and slower, and 「想去看海」 or 「看起來好好玩」 is not about the person: the card says it goes when one asks about the pose or how one looks. */
const SEEN = /(?:你|妳|教練|教练|幫我|帮我|再)(?:可以|能|來|来|再|先|幫我|帮我)*看|看(?:看|一下|得到|得見|得见|不到|不見|不见|到|見|见)*(?:我|這樣|这样)|我看起[來来]|看得[到見见]嗎|樣子|对吗|對嗎|對不對|姿勢|姿势|動作對|歪|直不直|我做得(?!到)|我的(?:手|腳|脚|背|腰|膝|肩|頭|头|身體|身体)(?!.{0,3}(?:痛|痠|酸|麻|緊|紧|傷|伤|不好))/;
/** The same asked without 「看」 or 「我的」: 「背有直嗎」, 「我蹲得夠低嗎」, 「這樣可以嗎」, 「哪裡做錯了」, 「我站太遠了嗎」, 「我穿什麼顏色」. One that hurts is no question of how it looks. */
const ASKS = /(?:手|腳|脚|腿|膝|背|腰|肩|頭|头|屁股|臀|髖|髋|身體|身体|蹲|站|舉|举|抬).{0,8}(?:直|彎|弯|低|高|平|塌|聳|耸|鬆|松|寬|宽|開|开|好|對|对|正|腳尖|脚尖|下去).{0,3}[嗎吗]|有沒有(?:挺|伸|站|蹲|打)|(?:這樣|这样)(?:可以|行|夠|够|好|有對|正確|正确)?.{0,2}[嗎吗]|哪[裡里](?:不對|不对|做錯|做错|要改|要調|要调|沒做|没做)|(?:做|作)(?:對|对|錯|错)|(?:標準|标准|正確|正确)[嗎吗]|駝背|驼背|(?:站|離|离).{0,3}(?:遠|远|近|後面|后面)|拍得到|我.{0,3}穿(?:什麼|什么)|我(?:現在|现在)?在做什[麼么]/, HURTS = /痛|痠|酸|麻|傷|伤|不舒服/;
const seen = text => SEEN.test(text) || ASKS.test(text) && !HURTS.test(text);
const WHY = { away: '現在連不到 Mac', off: 'Mac 上沒有開這個功能', slow: 'Mac 想得太久', limit: 'Mac 上的 AI 額度用完了', login: 'Mac 上的 AI 要重新登入', busy: 'Mac 還在答上一句', error: 'Mac 上的 AI 出了問題' };

/** Why nothing was done, for the person: the list's own words are for an AI (「先用 start_lesson。」, 「沒有「warrior」這堂課。用 list_lessons 看有哪些。」), and she read them out. */
const forPerson = ({ why, error }) => (why && why !== 'now' ? '' : (String(error || '').match(/[^。]+。?/g) || []).filter(part => !/[a-z]+_[a-z]+|camera/.test(part)).join('')) || '這個我沒做成，換個說法再試一次。';
/** ask(what, typed): the native bridge; commands: remote-commands.js; look(): what the app and the person are doing now; talk(): the last sentences;
 *  picture(): the camera's, or null; line(): is the host there, and does it have an LLM. */
export function createMacAI({ document, ask, commands, look, talk = () => [], picture = () => null, line = () => ({ up: false }), storage = globalThis.localStorage, onRuntime = () => {}, now = () => Date.now(), setTimer = (f, ms) => setTimeout(f, ms), clearTimer = id => clearTimeout(id) }) {
  const $ = id => el(document, id); let rested = -Infinity, asking = false, why = '';
  const read = () => { try { return storage?.getItem(MAC_KEY) === 'on'; } catch { return false; } }; let on = read();
  const show = () => {
    const says = $('mac-ai-status'); if (!says) return;
    says.textContent = !on ? '關著。' : !line().up ? '開著，但現在連不到 Mac。先用手機的 AI。' : !line().mac ? '開著，但 Mac 上沒有開這個功能。先用手機的 AI。' : now() - rested < REST ? `${why}，先用手機的 AI。` : '開著。固定口令之外的話，由 Mac 上的 AI 回答。';
  };
  const set = value => { on = value; rested = -Infinity; try { if (on) storage?.setItem(MAC_KEY, 'on'); else storage?.removeItem(MAC_KEY); } catch { /* storage off: for this visit */ } onRuntime('mac-ai', { phase: on ? 'on' : 'off' }); show(); };
  const could = () => Boolean(on && line().up && line().mac && now() - rested >= REST), whyNot = () => (!on || could() ? '' : !line().up ? WHY.away : !line().mac ? WHY.off : why) /* also when nothing was sent: the Mac asleep, she answered with the phone's own and said nothing of it */, fail = code => { why = WHY[code] || WHY.error; if (!['busy', 'slow', 'away' /* the line says itself when it is back: a rest of its own kept her from the Mac for a minute more */].includes(code)) { rested = now(); setTimer(show, REST + 100); /* the words of the card would have stood there after it */ } onRuntime('mac-ai', { phase: 'failed', code }); show(); return { ok: false, why }; };
  show();
  return {
    show, turn: set /* the AI mode (ai-mode.js), which asked for the consent */, get on() { return on; }, get ready() { return could(); }, get why() { return whyNot(); },
    /** → { ok, text, ran } (ran: the commands that were done), or { ok: false, why }. stands(): is the question still the last one? Nothing is run after it is not. */
    async answer(text, stands = () => true, hands = f => f() /* each command is run through it (voice-panel.js) */) {
      if (!could()) return { ok: false, why: whyNot() };
      if (asking) return fail('busy');
      asking = true; let timer; const began = now();
      try {
        const words = String(text).slice(0, WORDS), image = seen(words) ? picture() : null;
        const asked = JSON.stringify({ text: words, commands: COMMAND_LIST, context: JSON.stringify({ ...look(), talk: talk().slice(-TALK).map(m => `${m.who === 'person' ? '使用者' : '教練'}：${m.text}`), picture: image ? '附上相機現在的畫面：使用者本人' : '沒有附圖' }), ...(image ? { picture: image.base64 } : {}) });
        const said = await Promise.race([ask('cloud-ask', asked), new Promise(r => { timer = setTimer(() => r({ failed: 'slow' }), LONGEST); })]);
        if (!said || said.failed || typeof said.say !== 'string') return fail(said?.failed || 'error');
        onRuntime('mac-ai', { phase: 'answered', code: `${now() - began} ms` }); if (!stands()) return { ok: true, text: null, ran: [] };
        const ran = []; let wrong = null;
        for (const step of Array.isArray(said.steps) ? said.steps.slice(0, 4) : []) {
          if (!USED.some(t => t.name === step?.name)) { onRuntime('mac-ai', { phase: 'refused', code: String(step?.name).slice(0, 40) }); continue; }
          const done = await hands(() => commands.call(step.name, step.arguments || {})); if (done.ok) ran.push(step.name); else wrong = done;
        }
        // It said it would, and nothing was done: what the app says to that is the truth.
        return { ok: true, text: wrong && !ran.length ? forPerson(wrong) : said.say || '好。', ran };
      } catch { return fail('error'); } finally { asking = false; clearTimer(timer); }
    },
  };
}
