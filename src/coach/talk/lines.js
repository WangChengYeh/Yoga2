// What she says on her own, in turn (a show's announcer, a told story, the end of a lesson): one queue, one line at a
// time. voice-panel.js had three ways of waiting for the line before; this is the only one.
//   - A line waits until she has finished the one before; one that has waited longer than its `keep` is dropped.
//   - Everything paused (hold): the line she was saying is kept and said again from its start when it goes on, with
//     the ones after it. It used to be cut for good: its words stood on the screen without a voice.
//     The same while the person talks (rule 3, devices/mic/rules.js): the line they cut is said again after her answer.
//   - clear(): what was to be said belongs to something that is over (a choice made, a level left); stop: the line she is on too.
// current(): the sentence she is on, the same one while it is tried again; cut(): the one the person's words just stopped.
// stands: a line what goes on stands for (an AI's, flow/her-line.js): comes() is told before it is said, `standing` while it waits or is said.
export function createLines({ comes = () => {}, speak, busy, current, cut = () => null, stop = () => {}, hidden = () => false, now = () => globalThis.performance.now(), setTimer = (f, ms) => setTimeout(f, ms), clearTimer = id => clearTimeout(id), every = 150 }) {
  let queue = [], line = null, timer = null, held = false;
  const later = () => { if (queue.length && !timer) timer = setTimer(() => { timer = null; pump(); }, every); };
  const saying = l => Boolean(l && l === line && l.said && current() === l.said);
  function pump() {
    if (held) return;
    // Nobody hears a line said in the background, and the phone never says it has ended: they wait for the person.
    if (hidden()) { for (const l of queue) l.at += every; return later(); }
    while (queue.length && now() - queue[0].at > queue[0].keep) queue.shift();
    if (!queue.length) return;
    if (busy()) return later();
    line = queue.shift(); line.went = true; speak(line.text); line.said = current(); later();
  }
  return {
    /** → the line: state 'waiting' (not heard yet), 'speaking' or 'over' (said, dropped, or not to be heard: voice off);
     *  drop(): nobody waits for it any more (the words went on without it). */
    say(text, { keep = 6000, stands = false } = {}) {
      if (!text) return null;
      const l = { text, keep, stands, at: now(), said: null, went: false }; queue.push(l); if (stands) comes(); pump();
      return {
        get state() { return l.went ? (saying(l) ? (busy() === 'speaking' ? 'speaking' : 'waiting') : 'over') : queue.includes(l) ? 'waiting' : 'over'; },
        drop() { if (saying(l)) stop(); queue = queue.filter(x => x !== l); },
      };
    },
    /** → whether it was this call that held them. */
    hold() { if (held) return false; held = true; if (saying(line) || (line?.said && cut() === line.said)) { line.went = false; line.said = null; queue.unshift(line); } line = null; clearTimer(timer); timer = null; return true; },
    go() { if (!held) return; held = false; for (const l of queue) l.at = now(); pump(); },
    /** others: all but the lines that what goes on stands for: an AI's is not a show's. */
    clear({ stop: cutIt = false, others = false } = {}) { const stays = l => others && Boolean(l?.stands); if (cutIt && saying(line) && !stays(line)) stop(); queue = queue.filter(stays); if (!stays(line)) line = null; clearTimer(timer); timer = null; later(); },
    get standing() { return line?.stands && saying(line) ? 'said' : queue.some(l => l.stands) ? 'waits' : false; },
    get waiting() { return queue.length; }, get texts() { return queue.map(l => l.text); },
  };
}
