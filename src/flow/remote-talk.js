// 流程層・跟外面的 AI 說話 (docs/REMOTE.md 「wait_event」, issue 2477). ChengYeh, 2027-01-01: 「LLM 就是call blocking wait_event, MCP 有event 才會沒event 就讓LLM 等」,
// 「我說話，就應該暫停，然後等AI 回答完再繼續」, 「減少call llm 次數，但是event 資訊不能省，幾點幾分幾秒發生什麼事都要知道」, 「Wait event 可以拿到上次call 到這次call 中間的event」.
// One command that waits. What the person says to the AI ends it at once; everything else only comes along, each on its line with the second it happened.
// The person's words are a sentence of the app's own conversation (coach/talk/voice-panel.js): everything stands still from their first word, the AI outside is
// in the place of the app's own AI, its `say` is the answer, and when she has said it all goes on. An AI that says nothing holds nobody up: everything goes
// on when it waits again without an answer, or after a while.
import { tr } from '../devices/language/index.js?v=0.21.40';
export const MOST_SECONDS = 20 /* the relay waits 25 s for the phone, the app's own server 30 s */, LISTENS = 60000 /* ms: an AI that waited so lately is at its answer, and comes back */,
  GIVEN = 30000 /* ms it has for its answer once it has the words */, NOT_GIVEN = 25000 /* ms the words wait to be fetched */, OLD = 60000 /* ms: what was asked before that is told, and no longer waited for */,
  LATE = 24000 /* ms: the relay's 25 s are as good as over, and nobody takes the answer */, GONE = 31000 /* and the app's own server's 30 s */,
  LINES = 120, LETTERS = 6000 /* at most in one answer; the rest with the next */;
/** What else can end the wait, when it is asked for. */
export const ENDS = Object.freeze({
  speech_end: '教練說完了，也沒有話排著', speech: '教練開始說下一句', arrived: '她走到了，或下車了', lesson: '課程開始、停下、換動作或上完', screen: '到了別的地方、表演開始或結束、換歌、問題或選項變了',
});
const two = n => String(n).padStart(2, '0');
/** 12:27:04, as the clock of the device says. */
export const clockOf = at => { const d = new Date(at); return `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`; };
/** 「不聊了」: the talk is over when this is answered. */
const BYE = /^(?:好了?|那|嗯|我們|我)*(?:不聊了?|先?不用聊了?|先?不要聊了?|停止聊天|結束聊天|聊到這裡?|先聊到這裡?|下次再聊|掰掰|拜拜|再見)[吧了啦喔哦囉]*$|^(?:stop|end) (?:talking|chatting|the chat)$|^(?:good)?bye(?: bye)?$/i;

/** events: remote-events.js; talks: remote-speech.js. reloaded: an AI was here on the page before this one (another course was opened). */
export function createRemoteTalk({ events, talks, reloaded = false, away = () => false /* the page is not in front: its line is down, and an answer reaches nobody */, clock = () => Date.now(), after = (f, ms) => setTimeout(f, ms), every = 100 }) {
  const gaveTo = new Map(); // how far each AI that is connected has been given
  const stood = new Map(); // what is so and has been told to that AI: told again only after it was otherwise (an AI that asks for it again and again would never wait)
  let leaves = 0, unsure = null; // unsure: { who, n }: a question given after the time the other side waits, so perhaps to nobody: an answer to it says that it did arrive
  let waiting = 0, last = -Infinity, over = false, question = null, mine = []; // question: { n, at, given, waits(), done(words or null), bye }
  const settle = words => { const q = question; question = null; if (q?.bye) over = true; q?.done(words); };
  const watch = () => { if (!question) return; if (!question.waits()) question = null; else if (clock() - (question.given ?? question.at) > (question.given ? GIVEN : NOT_GIVEN)) settle(null); else after(watch, 500); };
  const asked = n => events.after(n).list.filter(e => e.asks && clock() - e.at < OLD);
  const look = () => { for (const k of Object.keys(talks.is)) if (!talks.is[k]()) for (const told of stood.values()) told.delete(k); };
  const talk = {
    /** Twice a second: what has ended since it was told. */
    look,
    /** An AI waits for the person's words, or did a moment ago. */
    get listens() { return waiting > 0 || (!over && clock() - last < LISTENS); },
    /** What the person said is the AI's to answer. waits(): is it still waited for. → Promise: the words to say, or null (nothing came: everything goes on). */
    hears(words, waits = () => true) {
      const bye = BYE.test(String(words).replace(/[，。！？,.!?\s]+$/g, '').replace(/[，。！？]/g, '')); settle(null);
      return new Promise(done => { question = { n: events.note('said', `使用者：「${words}」`, { asks: words, said: words }), at: clock(), given: null, waits, done, bye }; after(watch, 500); });
    },
    /** What the person said that did not stand still for the AI. by: 'app', the app did it or answered it itself; 'held', said while the AI was at its answer; 'nobody'. */
    heard(words, by) { events.note('said', by === 'app' ? `使用者：「${words}」（App 已處理）` : by === 'ai' ? `使用者：「${words}」（App 自己的 AI 回答）` : `使用者：「${words}」`, { said: words, ...(by === 'held' || by === 'nobody' ? { asks: words } : {}) }); },
    /** What she begins to say. The AI's own words are not given back to it. */
    coach(words) { const i = mine.indexOf(words); if (i >= 0) mine.splice(i, 1); events.note('speech', i >= 0 ? '教練說出你的話' : `教練：「${words}」`); },
    /** The AI's `say`. → true: it is the answer that is waited for, and is said as such; else it is a line like any other. */
    says(words) { mine.push(words); if (mine.length > 20) mine.shift(); if (unsure) gaveTo.set(unsure.who, unsure.n); unsure = null; if (!question?.waits()) { question = null; return false; } settle(words); return true; },
    /** wait_event. → { ask?, happened?, events, more?, lost?, cursor }. who: which AI asks, as far as it can be told. */
    async wait({ kinds = [], cursor, seconds = MOST_SECONDS } = {}, who = '') {
      const began = clock(), known = gaveTo.has(who), from = cursor !== undefined ? events.at(cursor) : known ? { n: gaveTo.get(who), lost: false } : reloaded ? { n: 0, lost: true } : { n: Math.min(events.count, (asked(0)[0]?.n ?? Infinity) - 1), lost: false };
      // It had the words and waits again without an answer: there is none. (With an older cursor the answer with the words was lost on its way: they are given again.)
      if (question?.given && from.n >= question.n) settle(null);
      waiting++; over = false; if (!stood.has(who)) stood.set(who, new Set()); const told = stood.get(who); const left = leaves; unsure = null;
      const happened = () => { const k = kinds.find(k => (talks.is[k] ? !told.has(k) && talks.is[k]() : events.after(from.n).list.some(e => e.kind === k))); return k ?? null; };
      try {
        for (;;) {
          look();
          const ask = asked(from.n), did = ask.length ? null : happened(), all = events.after(from.n);
          if (!ask.length && !did && clock() - began < seconds * 1000) { await new Promise(done => after(done, every)); continue; }
          let letters = 0; const some = []; for (const e of all.list) { const line = `${clockOf(e.at)} ${tr(e.line)}`; if (some.length && (some.length >= LINES || (letters += line.length) > LETTERS)) break; some.push([e.n, line]); }
          const n = some.length < all.list.length ? some.at(-1)[0] : events.count;
          // Did it reach anybody? Not with the page put away meanwhile (its line was down), nor after the other side has stopped waiting. A page that was only busy has its line.
          const gone = away() || leaves !== left, took = clock() - began, lost = gone || took > LATE; if (lost && !gone && took < GONE && ask.length) unsure = { who, n };
          if (!lost) { gaveTo.set(who, n); if (did) told.add(did); } else if (!known) gaveTo.set(who, from.n); /* the line broke meanwhile: the next call is given it again */ if (!lost && question && ask.some(e => e.n === question.n)) question.given ??= clock();
          return { ...(ask.length ? { ask: ask.map(e => e.asks) } : {}), ...(did ? { happened: did } : {}), events: some.map(([, line]) => line), ...(some.length < all.list.length ? { more: all.list.length - some.length } : {}),
            ...(from.lost ? { lost: '頁面重新載入過，那之前還沒拿的事沒有了。' } : all.lost ? { lost: '太久沒拿，最早的幾件已經不在了。' } : {}), cursor: events.cursor(n) };
        }
      } finally { waiting--; last = clock(); }
    },
    /** The page goes away: the line is down, and what is on its way reaches nobody, also if the page sleeps and is back before it looks. */
    left() { leaves++; },
    /** The AI is gone, or the switch is off. */
    end() { unsure = null; settle(null); gaveTo.clear(); stood.clear(); last = -Infinity; over = false; mine = []; },
  };
  return talk;
}
