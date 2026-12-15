// One pause for everything the coach does (issue 578, the person: 「暫停應該是一個模組，menu 開啟時就要通知暫停，
// 所有的事情都可以暫停」「教練就是暫停」). Whoever needs her to stand still holds the pause under a name
// (the menu: 'menu'); each thing that moves or sounds registers how it stops and how it goes on. While at
// least one name holds it, everything is paused; when the last lets go, everything goes on from where it stood.
//
// A part pauses only what was running and remembers it itself, so resume() puts back exactly that.
// Parts resume in the opposite order they paused. A part that throws is recorded and the others still run.
//
// A part may be left out of a reason: register(name, part, { except: ['hearing'] }). While the person is talking
// (the microphone holds 'hearing', devices/mic/rules.js) everything stops except her voice, which has to answer.
export function createPause({ onChange = () => {}, onError = () => {}, now = () => performance.now() } = {}) {
  const reasons = new Set(), parts = new Map(); // name → { part, except, paused }
  let paused = false, since = null, total = 0;
  const run = (name, part, what) => { try { part[what]?.(); } catch (error) { onError(name, what, error); } };
  const wanted = entry => [...reasons].some(reason => !entry.except.has(reason));
  function apply() {
    const want = reasons.size > 0, was = paused;
    if (want && !was) since = now();
    if (!want && was) { total += now() - since; since = null; }
    paused = want;
    const list = [...parts], stop = list.filter(([, e]) => wanted(e) && !e.paused), go = list.filter(([, e]) => !wanted(e) && e.paused).reverse();
    for (const [name, e] of stop) { e.paused = true; run(name, e.part, 'pause'); }
    for (const [name, e] of go) { e.paused = false; run(name, e.part, 'resume'); }
    if (want !== was || stop.length || go.length) onChange(paused, [...reasons]);
    return want !== was;
  }
  return {
    /** A thing that can stand still: { pause(), resume() }. Registered while paused, it is paused at once. Returns its removal. */
    register(name, part, { except = [] } = {}) {
      const entry = { part, except: new Set(except), paused: false };
      parts.set(name, entry);
      if (wanted(entry)) { entry.paused = true; run(name, part, 'pause'); }
      return () => { if (parts.get(name) === entry) parts.delete(name); };
    },
    /** `reason` wants everything paused. The same reason twice counts once. */
    hold(reason) { reasons.add(String(reason)); return apply(); },
    /** `reason` no longer needs it; the pause ends when nobody holds it. */
    release(reason) { reasons.delete(String(reason)); return apply(); },
    get paused() { return paused; },
    /** Is this part standing still now? (A part left out of every reason that holds is not.) */
    isPaused(name) { return Boolean(parts.get(name)?.paused); },
    get reasons() { return [...reasons]; },
    get parts() { return [...parts.keys()]; },
    /** How long everything has stood still in all, in ms: clocks that ran on (a show's end time) are moved by it. */
    get pausedMs() { return total + (since == null ? 0 : now() - since); },
  };
}
