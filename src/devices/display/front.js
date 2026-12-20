// 在前面還是在背景 (docs/MODULES.md「一件事一套邏輯」, issue 907): is the app in front of the person? The one place that listens
// for it. Eleven files did, each for its own choice of visibilitychange, pagehide and pageshow, and some were told twice.
// Who needs to know says what it does:
//   away()   the app went to the background      back()   it is in front again (both once for each change)
//   gone()   the page itself is leaving (closed, reloaded, or kept by the browser); away() was called before it
//   focus() / blur()   the window got or lost the keyboard: the system's own question does that too, so it is no away() or back()
// Reading document.hidden is open to everybody.
const fronts = new WeakMap(); // document → its front
/** on(part) → its removal. Parts are told in the order they came; one that throws does not stop the others. */
export function frontOf(document, window = globalThis) {
  if (fronts.has(document)) return fronts.get(document);
  const parts = new Set(); let gone = false, away = false;
  const tell = (what, event) => { for (const part of [...parts]) { try { part[what]?.(event); } catch (error) { setTimeout(() => { throw error; }); } } };
  const look = () => { const now = gone || Boolean(document.hidden); if (now === away) return; away = now; tell(away ? 'away' : 'back'); };
  const events = [[document, 'visibilitychange', look], [window, 'pagehide', event => { gone = true; look(); tell('gone', event); }], [window, 'pageshow', () => { gone = false; look(); }],
    [window, 'focus', () => tell('focus')], [window, 'blur', () => tell('blur')]];
  const front = {
    get away() { return gone || Boolean(document.hidden); },
    on(part) {
      if (!parts.size) { away = front.away; for (const [at, name, fn] of events) at?.addEventListener?.(name, fn); }
      parts.add(part);
      return () => { if (parts.delete(part) && !parts.size) for (const [at, name, fn] of events) at?.removeEventListener?.(name, fn); };
    },
  };
  fronts.set(document, front); return front;
}
