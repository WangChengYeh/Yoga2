// 流程層・關卡 (docs/MODULES.md): a show that asks (show-kit/play.js), played on the screen: the question, the person's
// choice, the act, the yoga lesson in the middle and back, the ending. It owns where the game is; the rules are
// show-kit/play-rules.js, the acting is the show's, the drawing is level-panel.js's and devices/bars'.
import { english, isChinese, tr } from '../devices/language/index.js?v=0.20.135';
import { named } from '../show-kit/name.js?v=0.20.135';
import { begin, choose, choicesOf, scoreOf, badgesOf, restOf, warningOf } from '../show-kit/play-rules.js?v=0.20.135';

// { level id: [endings seen] } and { level id: [badges won] }, on this device.
const KEY = 'yoga2.endings.v1', BADGES = 'yoga2.badges.v1';

/** A choice as it is said: no pictures, arrows, numbers in a ring (③送出) or what stands in brackets. */
export const sayable = text => String(text).replace(/（[^）]*）|\([^)]*\)/g, '').replace(/\p{Extended_Pictographic}|\uFE0F|\u200D|[\u2190-\u21FF\u2460-\u2473]/gu, '').replace(/[。！？!?…\s]+$/, '').trim() || String(text);

/** What is told, a sentence at a time. In English the whole is made English first and then cut: a story has its English as a whole, half of one has none (level 14's captions stayed Chinese). */
export const sentencesOf = text => { const said = tr(String(text || '')); return said.split(english() && !isChinese(said) ? /(?<=[.!?…][”’]?)\s+(?=[“‘A-Z0-9])/ : /(?<=[。！？…])(?![。！？…」])/).map(x => x.trim()).filter(Boolean); };

/**
 * stage() → the show on screen ({ act, finish, know, acting }) or null; say(text) → its state (voice-panel.js sayInTurn): in turn, after what she is saying;
 * more(): more of the story's lines are coming (each frame while one is told); speaking() → she is talking; hush(): she stops talking, and what was to be said is dropped; changed(): draw the bars again; lesson(): to the mat now, start() follows when she is back;
 * ended(): the Tour is at the ending and goes on. start(…, { tour }): tour() says each time whether the Tour plays it: stopped in the middle, the game is the person's.
 */
const ASKED_MS = 2500, READ_MS = 250; // a question stands at least so long in the Tour, and, with her voice off, a quarter of a second for each of its characters
export function createLevelGame({ stage, say: tellHer = () => {}, more = () => {}, speaking = () => false, hush = () => {}, changed = () => {}, lesson = () => {}, ended = () => {}, storage = null, onRuntime = () => {}, now = () => performance.now() }) {
  const say = (text, how) => tellHer(named(text), how); // who the coach is now (show-kit/name.js)
  let play = null, id = null, state = null, busy = false, waiting = null, shown = false, tour = () => false, then = null /* what follows when her acts are done */, taught = false, opened = false, told = false, mood = '', fresh = [], read = null /* the question that was read out: the state it belongs to */;
  const kept = key => { try { return JSON.parse(storage?.getItem(key) || '{}') || {}; } catch { return {}; } };
  const mine = (key, of) => { const s = kept(key)[id]; return Array.isArray(s) ? s.filter(n => of.some(x => (x.title || x.name) === n)) : []; };
  function keep(key, of, names) { const all = kept(key); all[id] = [...new Set([...mine(key, of), ...names])]; try { storage?.setItem(key, JSON.stringify(all)); } catch { /* a full or closed storage: the game goes on */ } }
  const toOpen = () => Boolean(play.opening && !opened); // nothing is asked before the opening
  const badges = () => play.badges || [], tell = () => stage()?.know(state, restOf(play, state), mood), endingOf = () => (state.ending == null ? null : play.endings[state.ending]);
  const price = c => Object.entries(c.cost || {}).filter(([k, n]) => !c.text.includes(`${play.meters[k].name}${n}`)).map(([k, n]) => `${play.meters[k].name} −${n}`).join(' ');
  // What was won by this step is kept, and told at the end of her act.
  function won() { const had = mine(BADGES, badges()), now = badgesOf(play, state).filter(n => !had.includes(n)); if (now.length) { keep(BADGES, badges(), now); fresh.push(...now); } }
  // Her act with what it tells, in the bar's one line: what earlier choices led to, this one, what she says, what was won.
  const sentences = (text, who) => sentencesOf(text).map(text => ({ text, who }));
  const story = (choice, landed) => [...landed.map(l => l.tells), choice.tells].filter(Boolean).map(tr).join(' ');
  // A line on the screen is said as it is written, one by one (issue 778, 「語音與文字對不起來」): one list, one order.
  const voice = text => say(text, { keep: 60000 });
  // The question is read out, and what can be chosen (the person, 2026-12-23: 「唸出來」): by the words on the buttons, which are what one says to choose.
  function readOut() {
    read = state; const { ask, options } = game.view, words = options.filter(o => !o.lacks).map(o => sayable(o.text));
    voice(ask); if (words.length) voice(english() ? `You can choose: ${words.map(tr).join('. Or: ')}.` : `可以選：${words.join('。或是：')}。`); // no choice stands alone in it: heard back, it is not an answer (devices/mic/echo.js)
  }
  function tale(choice, landed) {
    const first = landed.filter(l => !l.act), acts = []; mood = choice.mood || ''; told = Boolean(choice.tells);
    if (told) { acts.push({ act: choice.act, lines: [...sentences(story(choice, first)), ...([...(choice.say || '')].length > 30 ? sentences(choice.say, 'luna') : choice.say ? [{ text: choice.say, who: 'luna' }] : [])] }); }
    else { acts.push({ act: choice.act, caption: choice.caption, say: choice.say }); if (first.length) acts.push({ act: 'rest', lines: first.flatMap(l => sentences(l.tells)) }); }
    for (const l of landed) if (l.act) acts.push({ act: l.act, lines: sentences(l.tells) });
    const news = fresh.map(n => badges().find(b => b.name === n)).map(b => ({ text: `解鎖成就：${b.icon || ''}${b.name}`, silent: true })); fresh = [];
    if (news.length) { const last = acts.at(-1); if (last.lines) last.lines.push(...news); else acts.push({ act: 'rest', lines: news }); }
    return acts;
  }
  // What she does now, one after another: her act, a rest if she is worn out, the ending.
  let acts = [], asked = 0, heard = false;
  function nextAct() {
    const a = acts.shift(), her = stage(); if (!a || !her) { const next = then; busy = false; then = null; if (next) next(); else changed(); return; }
    busy = true; if (a.ending) keep(KEY, play.endings, [a.ending]);
    tell(); const words = her.act(a.act, { ...named(a), voice }); if (words) say(words); changed();
  }
  function perform({ choice, landed, tired }) {
    acts = tale(choice, landed); const e = endingOf();
    if (tired) acts.push({ act: 'rest', caption: play.meters[tired].empty, say: play.meters[tired].empty });
    // The last choice of a told story is told in the ending's own act.
    if (e && choice.tells) acts = [{ act: e.act, lines: acts.flatMap(a => a.lines || []), ending: e.title }];
    else if (e) acts.push({ act: e.act, caption: e.title, say: e.title, ending: e.title });
    nextAct();
  }
  const game = {
    /** The show of this level begins: from the first question, or after the lesson from where it was. */
    start(show, levelId, { tour: walking = () => false } = {}) {
      if (!show?.play) { this.stop(); return; }
      if (waiting && play === show.play) { const r = waiting; waiting = null; shown = false; taught = true; hush(); perform(r.choice.back ? { ...r, landed: [], choice: { ...r.choice, ...r.choice.back } } : r); return; } // back: the rest was said before it
      play = show.play; id = levelId; waiting = null; shown = false; tour = walking; onRuntime('game', { phase: 'start', code: id }); this.again();
    },
    stop() { play = null; state = read = null; busy = false; acts = []; waiting = then = null; },
    get on() { return Boolean(play); },
    /** The yoga lesson of this play is done: after the ending there is no second one. */
    get taught() { return Boolean(play && taught); },
    /** For the panel: null outside a game. */
    get view() {
      if (!play) return null;
      const meters = Object.entries(play.meters).map(([k, m]) => ({ id: k, name: m.name, value: state.meters[k], max: m.max, min: m.min ?? 0 }));
      if (busy || waiting || toOpen()) return { acting: true, meters };
      const e = endingOf(), had = mine(BADGES, badges()), list = badges().map(b => ({ name: `${b.icon || ''}${b.name}`, hint: b.hint, won: had.includes(b.name) }));
      if (e) return { acting: false, ended: true, title: e.title, ask: e.text || '', points: play.score ? scoreOf(play, state) : null, meters, options: [], seen: mine(KEY, play.endings).length, of: play.endings.length, badges: list };
      return { acting: false, ended: false, step: state.round + 1, steps: play.rounds.length, ask: play.rounds[state.round].ask, warning: warningOf(play, state), meters, badges: list,
        options: choicesOf(play, state).map(({ index, choice, lacks }) => ({ index, text: choice.text, side: price(choice), lacks: lacks ? `${play.meters[lacks].name}不夠` : '', lesson: Boolean(choice.lesson) })) };
    },
    choose(index) {
      if (!play || busy || waiting || toOpen() || !stage()) return false;
      const r = choose(play, state, index); if (!r.choice) return false;
      if (r.choice.tells || read === state) hush(); // what was still to be said belongs to the choice before, or is the question itself
      state = r.state; won(); onRuntime('game', { phase: 'choice', code: `${id}:${index}` });
      if (r.choice.lesson) {
        const toMat = () => { waiting = r; changed(); lesson(); }; // told while the lesson begins, the words were cut: a show's lines are over with it
        if (r.choice.back) { then = toMat; acts = tale({ ...r.choice, act: 'rest' }, r.landed); nextAct(); } else toMat();
        return true;
      }
      perform(r); return true;
    },
    /** 快一點: one tap goes on to the next question, or to the ending: not the rest of the act, the line or the rest after it (issue 751). */
    hurry() { if (!busy || !stage()) return false; acts = acts.filter(a => a.ending); stage().finish(); hush(); nextAct(); return true; },
    again() { if (!play) return false; state = begin(play); busy = false; acts = []; fresh = []; waiting = then = null; taught = opened = told = false; mood = play.opening?.mood || ''; tell(); changed(); return true; },
    /** Each frame: an act that is over, and said to its end, is followed by the next thing. */
    step() {
      if (!play || !stage()) return;
      // The first frame with the show on stage: the bar can be drawn.
      if (!shown) { shown = true; tell(); changed(); }
      if (!opened) { opened = true; if (play.opening && !busy) { acts = tale(play.opening, []); nextAct(); } }
      if (busy && stage().acting) more();
      if (busy && !stage().acting && (told || !speaking())) nextAct();
      // The Tour walks on by itself: it asks, or the story makes no sense (「他拿刀去傷人怎麼辦？」), and takes the first thing there is, to the ending.
      else if (!busy && !waiting && tour()) {
        if (endingOf()) { tour = () => false; ended(); return; }
        const c = this.view.options.find(o => !o.lacks && !o.lesson); if (c && read !== state) { read = state; asked = now(); heard = false; voice(this.view.ask); changed(); return; }
        if (c) { const speaks = speaking(); heard ||= speaks; if (speaks || now() - asked < (heard ? ASKED_MS : Math.max(ASKED_MS, READ_MS * this.view.ask.length))) return; } if (c) this.choose(c.index); else ended();
      } else if (!busy && !waiting && !toOpen() && !endingOf() && read !== state) readOut();
    },
  };
  return game;
}
