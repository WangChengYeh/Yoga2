// The apps' self-tests ask the coach's AI here (issue 2433): one check for iPhone, Mac, Windows and Android. The page asks, watches
// the app's own AI answer, and says whether the words shown are really the AI's. Used by no person: loaded only when a test calls it.

import { sourceText, tr } from '../../devices/language/index.js?v=0.20.129';
import { watchAi } from '../../devices/ai/watch.js?v=0.20.129';
import { el } from '../../devices/display/dom.js?v=0.20.129';

/** Questions no fixed rule answers (tests/ai-check.test.js holds them against the rules), so only the AI can. */
export const AI_QUESTIONS = ['瑜伽和跑步有什麼不一樣', '貓為什麼喜歡伸懶腰'];

/** Did the AI answer? Its own words are in the reply (four signs in a row at least), or it chose the command that ran. The
 *  coach's guidance, which the AI writes by itself, does not count. */
export function aiAnswered({ asked = [], reply = '', source = '' } = {}) {
  const plain = (t) => String(t ?? '').replace(/[^\p{L}\p{N}]/gu, ''), said = plain(reply);
  const gave = asked.filter((a) => a.kind !== 'guidance' && plain(a.text));
  if (!said || !gave.length) return false;
  if (source === 'ai') return true;
  return gave.some((a) => { const t = plain(a.text), n = Math.min(4, t.length); for (let i = 0; i + n <= t.length; i++) if (said.includes(t.slice(i, i + n))) return true; return false; });
}

/** Types each question as a person does and waits for the answer: [{ question, ok, reply, asked, seconds }]. */
export async function askTheAi({ win = window, limit = 90000, step = 500, now = () => performance.now(), wait = (ms) => new Promise((done) => setTimeout(done, ms)) } = {}) {
  const $ = (id) => el(win.document, id), asked = watchAi(win), found = [];
  for (const question of AI_QUESTIONS.map(tr)) {
    if (asked) asked.length = 0;
    $('voice-reply').textContent = ''; $('voice-transcript').dataset.source = '';
    $('voice-input').value = question; $('voice-form').requestSubmit();
    const began = now(); let reply = '', ok = false;
    do { await wait(step); reply = $('voice-reply').textContent; ok = aiAnswered({ asked: asked ?? [], reply, source: $('voice-transcript').dataset.source }); }
    while (!ok && !/想得太久/.test(sourceText($('voice-reply'))) && now() - began < limit);
    found.push({ question, ok, reply, asked: (asked ?? []).map((a) => ({ ...a })), seconds: Math.round((now() - began) / 100) / 10 });
    await wait(1500);
  }
  return found;
}
