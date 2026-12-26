// What this device has done, by level id (not number: levels can be added, moved or removed).
// localStorage yoga2.levels.v1 = { version: 1, done: { id: { at, inFrame, match } }, last }.
export const PROGRESS_KEY = 'yoga2.levels.v1';
const empty = () => ({ version: 1, done: {}, last: null });

export function loadProgress(storage = globalThis.localStorage) {
  try {
    const value = JSON.parse(storage?.getItem(PROGRESS_KEY) || 'null');
    if (value?.version !== 1 || typeof value.done !== 'object' || !value.done) return empty();
    return { version: 1, done: { ...value.done }, last: typeof value.last === 'string' ? value.last : null };
  } catch { return empty(); }
}
/** With what another tab has done meanwhile: a level done in either is done, by the later of the two. → what is kept now. */
export function saveProgress(progress, storage = globalThis.localStorage) {
  const done = { ...loadProgress(storage).done };
  for (const [id, mine] of Object.entries(progress.done)) if (!(String(done[id]?.at ?? '') > String(mine?.at ?? ''))) done[id] = mine;
  progress = { ...progress, done };
  try { storage?.setItem(PROGRESS_KEY, JSON.stringify(progress)); } catch { /* full or blocked: progress stays in memory */ }
  return progress;
}
// A level finished: its scores (null without the camera) and when.
export function recordDone(progress, id, { inFrame = null, match = null } = {}, at = new Date().toISOString()) {
  const round = v => (Number.isFinite(v) ? Math.round(v * 10) / 10 : null);
  return { ...progress, done: { ...progress.done, [id]: { at, inFrame: round(inFrame), match: round(match) } }, last: id };
}
/** 「下一關」 on the map: the level after the one just done, as its result said (issue 2646); null when the last one entered was not done, or was the last. */
export function justDone(progress, order, after) { const last = order.find(l => l.id === progress.last); return last && progress.done[last.id] && after(last) || null; }
