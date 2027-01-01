// 顯示卡 (docs/MODULES.md, issue 584): there is one graphics card, and the 3D, the AI model and the pose model all
// use it. How large a picture may be, what is on the card now, whether it has finished what it was given, and the
// system taking the 3D away and giving it back are this group's.
//   textures.js    how large a picture the 3D gets on this screen (issue 585)
//   bytes.js, memory.js, tracker.js   what is on the card: the 3D's textures and buffers, the AI's
//   completion.js  has the card finished? (so the AI and a frame do not pile up)
//   scheduler.js, budget.js, policy.js   who goes first, and how much of the card each may use
//   drawn.js       the pictures the program draws itself, put back after the system took the 3D away
//   ledger         who has asked for how much, against what this device can give (reserve / release)
//   rest.js, owners.js   what is not needed now is let go; whose is what on the card
export { rest } from './rest.js?v=0.21.19';
export { createOwners, ownersLine } from './owners.js?v=0.21.19';
export { createDrawnPictures } from './drawn.js?v=0.21.19';
export { TEXTURE_LIMITS, textureLimit, texturesMax, fittedSize, textureBytes, fitModelTextures, groupTextureBytes } from './textures.js?v=0.21.19';

/**
 * The system took the 3D away (lost) or gave it back (restored). late: it did not come back within waitMs with the app in
 * front (`front`: devices/display/front.js); said once, and it is still waited for: whenever it comes, restored is told (report 2999: it came 19 s after
 * it was given up, and the app stayed shut behind 「重新載入」). In the background nothing is counted: a browser gives the 3D back only to a page that
 * is seen. Returns the removal of the listeners.
 */
export function onContext(canvas, { lost = () => {}, restored = () => {}, late = () => {}, front = null, waitMs = 45000 /* a hot iPhone gave it back after 37 s (report 2999) */, setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = id => clearTimeout(id) } = {}) {
  let away = false, timer = null; // away: the 3D is with the system, and nobody was told yet that it is late
  const rest = () => { clearTimer(timer); timer = null; }, count = () => { rest(); if (away && !front?.away) timer = setTimer(() => { away = false; late(); }, waitMs); };
  const unwatch = front?.on({ away: rest, back: count });
  const gone = event => { event.preventDefault?.(); lost(event); away = true; count(); }, back = event => { away = false; rest(); restored(event); };
  canvas.addEventListener('webglcontextlost', gone); canvas.addEventListener('webglcontextrestored', back);
  return () => { rest(); unwatch?.(); canvas.removeEventListener('webglcontextlost', gone); canvas.removeEventListener('webglcontextrestored', back); };
}

/**
 * Who has asked for how much of the card. reserve(who, bytes) says whether it fits in what is left and records
 * it either way (a second reserve by the same name replaces the first); release(who) gives it back.
 * `limit` is what this device can give in all (Infinity: not known, everything fits).
 */
/**
 * How much of the graphics card the page may plan to hold. An iPhone / iPad, its web page and its app alike (issue 1189:
 * the app had no limit and Gemma took the card): the 3D and the AI share about 1.5 GB before the system takes the 3D (issue 372). Elsewhere half of what the browser says the device has
 * (navigator.deviceMemory, GB); a browser that does not say has no limit here.
 */
export function ledgerLimit({ ios = false, deviceMemoryGB = null } = {}) {
  if (ios) return 1.5e9;
  return Number.isFinite(deviceMemoryGB) && deviceMemoryGB > 0 ? deviceMemoryGB * 1e9 / 2 : Infinity;
}

export function createLedger({ limit = Infinity, onChange = () => {} } = {}) {
  const held = new Map();
  const used = () => [...held.values()].reduce((sum, bytes) => sum + bytes, 0);
  return {
    reserve(who, bytes) {
      const others = used() - (held.get(who) || 0), fits = others + bytes <= limit;
      held.set(who, Math.max(0, Number(bytes) || 0)); onChange({ who, bytes: held.get(who), fits, used: used(), limit });
      return fits;
    },
    release(who) { if (held.delete(who)) onChange({ who, bytes: 0, fits: true, used: used(), limit }); },
    get used() { return used(); },
    get limit() { return limit; },
    get free() { return Math.max(0, limit - used()); },
    get holders() { return Object.fromEntries(held); },
  };
}
