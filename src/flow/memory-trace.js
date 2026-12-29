// 流程層・3D 被收走時的記憶體 (docs/DEBUGGING.md 「3D 被收走時」). ChengYeh, 2026-12-29: 「所以 debug trace 沒有 memory 的資訊？」. The report of issue 2940 had none of
// that moment: the samples go back five minutes, and it was sent half an hour later. So what is known at the moment itself is kept with the failure, across restarts.
// Numbers and states only: no name, no word, no picture. A report becomes a public issue.
export const KEPT = 6, EVERY = 4000;
const MB = b => (Number.isFinite(b) ? Math.round(b / 1e6) : null);

/**
 * card(): bytes.js's list. step(): 'town', 'hall', 'show:beach-1' … media(): { camera, microphone } as booleans. ai(): { phase, bytes } of the phone's own AI, or null.
 * free(): bytes the phone still has, or null. counts(): { textures, geometries } as three.js counts them.
 */
export function createMemoryTrace({ card, step, media = () => ({}), ai = () => null, free = () => null, counts = () => null, hidden = () => false, now = () => Date.now() }) {
  let samples = [], turned = null /* { to: 'back' | 'away', at }: the last change */, took = -Infinity;
  const clock = at => new Date(at).toISOString().slice(11, 19), last = () => samples.slice(-KEPT);
  return {
    front: { away() { turned = { to: 'away', at: now() }; }, back() { turned = { to: 'back', at: now() }; } },
    /** Every few seconds: one short line, 「21:43:25 card:222 free:512 show:beach-1」. */
    sample() { const at = now(); if (at - took < EVERY) return; took = at; samples = [...last(), `${clock(at)} card:${MB(card()?.bytes) ?? '?'} free:${MB(free()) ?? '?'} ${step()}`].slice(-KEPT); },
    /** The 3D was taken away: all there is to say of this moment. */
    lost() {
      const was = card()?.lost, own = ai(), c = counts();
      return { step: step(), away: hidden(), ...(turned ? { turned: turned.to, turnedSecondsAgo: Math.round((now() - turned.at) / 1000) } : {}), ...media(),
        cardMB: MB(was?.bytes), peakMB: MB(was?.peak), byOwnerMB: Object.fromEntries(Object.entries(was?.by || {}).map(([who, b]) => [who, MB(b)])), textures: c?.textures ?? was?.textures ?? null, geometries: c?.geometries ?? null,
        phoneAI: own ? own.phase : null, phoneAIMB: own && ['loading', 'ready', 'busy'].includes(own.phase) ? MB(own.bytes) : 0, phoneFreeMB: MB(free()), before: last() };
    },
  };
}
