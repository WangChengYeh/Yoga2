// 流程層・關卡 (docs/MODULES.md): a show that asks (show-kit/play.js), played on the screen: the question, the person's
// choice, the act, the yoga lesson in the middle and back, the ending. It owns where the game is; the rules are
// show-kit/play-rules.js, the acting is the show's, the drawing is level-panel.js's and devices/bars'.
import { begin, choose, choicesOf } from '../show-kit/play-rules.js?v=0.17.103';

const KEY = 'yoga2.endings.v1'; // { level id: [endings seen] }, on this device

/**
 * stage() → the show on screen ({ act, finish, know, acting }) or null; say(text): in turn, after what she is saying;
 * speaking() → she is talking; hush(): she stops talking, and what was to be said is dropped; changed(): draw the bars again; lesson(): to the mat now, start() follows when she is back;
 * ended(): the Tour is at the ending and goes on.
 */
export function createLevelGame({ stage, say = () => {}, speaking = () => false, hush = () => {}, changed = () => {}, lesson = () => {}, ended = () => {}, storage = null, onRuntime = () => {} }) {
  let play = null, id = null, state = null, busy = false, waiting = null, shown = false, tour = false;
  const seenAll = () => { try { return JSON.parse(storage?.getItem(KEY) || '{}') || {}; } catch { return {}; } };
  const seen = () => { const s = seenAll()[id]; return Array.isArray(s) ? s : []; };
  function remember(title) { const all = seenAll(); all[id] = [...new Set([...seen(), title])]; try { storage?.setItem(KEY, JSON.stringify(all)); } catch { /* a full or closed storage: the game goes on */ } }
  // What she does now, one after another: her act, a rest if she is worn out, the ending.
  let acts = [];
  function nextAct() {
    const a = acts.shift(), on = stage(); if (!a || !on) { busy = false; changed(); return; }
    busy = true; if (a.ending) remember(a.ending.title);
    on.know(state); const words = on.act(a.act, a); if (words) say(words); changed();
  }
  function perform(choice, tired) {
    acts = [{ act: choice.act, caption: choice.caption, say: choice.say }];
    if (tired) acts.push({ act: 'rest', caption: play.meters[tired].empty, say: play.meters[tired].empty });
    if (state.ending != null) { const e = play.endings[state.ending]; acts.push({ act: e.act, caption: e.title, say: e.title, ending: e }); }
    nextAct();
  }
  return {
    /** The show of this level begins: from the first question, or after the lesson from where it was. */
    start(show, levelId, { tour: walking = false } = {}) {
      if (!show?.play) { this.stop(); return; }
      if (waiting && play === show.play) { const { choice, tired } = waiting; waiting = null; shown = false; perform(choice, tired); return; }
      play = show.play; id = levelId; state = begin(play); busy = false; acts = []; waiting = null; shown = false; tour = walking;
      stage()?.know(state); onRuntime('game', { phase: 'start', code: id }); changed();
    },
    stop() { play = null; state = null; busy = false; acts = []; waiting = null; },
    get on() { return Boolean(play); },
    /** The yoga lesson of this play is done: after the ending there is no second one. */
    get taught() { return Boolean(play && state?.lesson); },
    /** For the panel: null outside a game. */
    get view() {
      if (!play) return null;
      const meters = Object.entries(play.meters).map(([k, m]) => ({ id: k, name: m.name, value: state.meters[k], max: m.max }));
      if (busy || waiting) return { acting: true, meters };
      if (state.ending != null) { const e = play.endings[state.ending]; return { acting: false, ended: true, title: e.title, ask: e.text || '', meters, options: [], seen: seen().length, of: play.endings.length }; }
      return { acting: false, ended: false, step: state.round + 1, steps: play.rounds.length, ask: play.rounds[state.round].ask, meters,
        options: choicesOf(play, state).map(({ index, choice, lacks }) => ({ index, text: choice.text, lesson: Boolean(choice.lesson), cost: Object.entries(choice.cost || {}).map(([k, n]) => `${play.meters[k].name} −${n}`).join(' '), lacks: lacks ? `${play.meters[lacks].name}不夠` : '' })) };
    },
    choose(index) {
      if (!play || busy || waiting || state.ending != null || !stage()) return false;
      const r = choose(play, state, index); if (!r.choice) return false;
      state = r.state; onRuntime('game', { phase: 'choice', code: `${id}:${index}` });
      if (r.choice.lesson) { waiting = { choice: r.choice, tired: r.tired }; changed(); lesson(); return true; }
      perform(r.choice, r.tired); return true;
    },
    /** 快一點: one tap goes on to the next question, or to the ending: not the rest of the act, the line or the rest after it (issue 751). */
    hurry() { if (!busy || !stage()) return false; acts = acts.filter(a => a.ending); stage().finish(); hush(); nextAct(); return true; },
    again() { if (!play) return false; state = begin(play); busy = false; acts = []; waiting = null; stage()?.know(state); changed(); return true; },
    /** Each frame: an act that is over, and said to its end, is followed by the next thing. */
    step() {
      if (!play || !stage()) return;
      // The first frame with the show on stage: the bar can be drawn.
      if (!shown) { shown = true; stage().know(state); changed(); }
      if (busy && !stage().acting && !speaking()) nextAct();
      // The Tour walks on by itself: it takes the first thing there is, to the ending.
      else if (tour && !busy && !waiting) {
        if (state.ending != null) { tour = false; ended(); return; }
        const open = choicesOf(play, state).filter(x => !x.lacks), c = open.find(x => !x.choice.lesson); if (c) this.choose(c.index); else ended();
      }
    },
  };
}
