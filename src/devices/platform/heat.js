// 平台・手機多熱 (docs/MODULES.md; issue 2262; ChengYeh, 2026-12-25: 「手機偏熱app 會知道嗎？」「現在就加上去」). The apps ask the system and hand its
// level to the page: window.__yoga2Heat, and the event app-heat when it changes (iPhone, Mac: mac/Yoga2/HeatBridge.swift; Android: its own). A
// web page cannot read it: there it is null, not known, and nothing here says otherwise.
export const LEVELS = Object.freeze(['normal', 'fair', 'serious', 'critical']);
const known = level => (LEVELS.includes(level) ? level : null);
/** → { level, at(listener) → stop, diagnostics }; the listener gets the level there is at once, and each new one. */
export function createHeat({ window = globalThis, now = () => new Date().toISOString() } = {}) {
  let level = known(window.__yoga2Heat); const listeners = new Set(), history = level ? [{ at: now(), level }] : [];
  const heard = event => {
    const next = known(event?.detail?.level); if (!next || next === level) return;
    level = next; history.push({ at: now(), level }); if (history.length > 32) history.shift();
    for (const listener of listeners) listener(level);
  };
  window.addEventListener?.('app-heat', heard);
  return {
    get level() { return level; },
    on(listener) { listeners.add(listener); if (level) listener(level); return () => listeners.delete(listener); },
    get diagnostics() { return { level, known: level !== null, history: history.map(e => ({ ...e })) }; },
    dispose() { window.removeEventListener?.('app-heat', heard); listeners.clear(); },
  };
}
/** What she says of it: once while the phone is too hot, and again only after it had cooled down (fair or less). */
export const TOO_HOT = '手機很熱了，我先把畫面調省一點，課程照常。可以的話，休息一下讓它涼一涼。';
export function heatWords({ mac = false } = {}) {
  let said = false;
  return level => { if (level === 'normal' || level === 'fair') said = false; if (level !== 'critical' || said) return null; said = true; return mac ? TOO_HOT.replace('手機', '電腦') : TOO_HOT; };
}
