// One pause for everything the coach does (issue 578, the person: 「暫停應該是一個模組，menu 開啟時就要通知暫停，
// 所有的事情都可以暫停」「教練就是暫停」). Whoever needs her to stand still holds the pause under a name
// (the menu: 'menu'); each thing that moves or sounds registers how it stops and how it goes on. While at
// least one name holds it, everything is paused; when the last lets go, everything goes on from where it stood.
//
// A part pauses only what was running and remembers it itself, so resume() puts back exactly that.
// Parts resume in the opposite order they paused. A part that throws is recorded and the others still run.
export function createPause({ onChange = () => {}, onError = () => {}, now = () => performance.now() } = {}) {
  const reasons = new Set(), parts = new Map();
  let paused = false, since = null, total = 0;
  const run = (name, part, what) => { try { part[what]?.(); } catch (error) { onError(name, what, error); } };
  function apply() {
    const want = reasons.size > 0;
    if (want === paused) return false;
    paused = want;
    const list = [...parts];
    if (paused) { since = now(); for (const [name, part] of list) run(name, part, 'pause'); }
    else { total += now() - since; since = null; for (const [name, part] of list.reverse()) run(name, part, 'resume'); }
    onChange(paused, [...reasons]);
    return true;
  }
  return {
    /** A thing that can stand still: { pause(), resume() }. Registered while paused, it is paused at once. Returns its removal. */
    register(name, part) {
      parts.set(name, part);
      if (paused) run(name, part, 'pause');
      return () => { if (parts.get(name) === part) parts.delete(name); };
    },
    /** `reason` wants everything paused. The same reason twice counts once. */
    hold(reason) { reasons.add(String(reason)); return apply(); },
    /** `reason` no longer needs it; the pause ends when nobody holds it. */
    release(reason) { reasons.delete(String(reason)); return apply(); },
    get paused() { return paused; },
    get reasons() { return [...reasons]; },
    get parts() { return [...parts.keys()]; },
    /** How long everything has stood still in all, in ms: clocks that ran on (a show's end time) are moved by it. */
    get pausedMs() { return total + (since == null ? 0 : now() - since); },
  };
}
