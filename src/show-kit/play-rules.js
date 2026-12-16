// The rules of a play (play.js): what is asked, what a choice does, which ending it comes to. Numbers and words only, no
// screen and no clock, so the checks can play it through by themselves (tests/helpers/play-check.js) and the app plays
// it by the same rules (flow/level-game.js).
//   state: { round, meters: { id: n }, has: [...], lesson: her yoga lesson of this play is done, ending: index or null }
const list = x => (x == null ? [] : Array.isArray(x) ? x : [x]);
export const REFILL = .3; // a meter with `empty` that is used up: she rests, and it is this full again

/** when / unless: a thing that was set ('window'), several, or how much of a meter there must be ({ warm: 7 }). */
export function fits({ when, unless }, state) {
  const all = w => list(w).every(x => (typeof x === 'string' ? state.has.includes(x) : Object.entries(x).every(([id, n]) => state.meters[id] >= n)));
  return (when == null || all(when)) && (unless == null || !all(unless));
}
const lacks = (choice, state) => Object.entries(choice.cost || {}).find(([id, n]) => state.meters[id] < n)?.[0] || null;

/** What can be chosen in this round now: [{ index, choice, lacks: the meter there is too little of, or null }]. */
export function choicesOf(play, state) {
  if (state.ending != null) return [];
  // One yoga lesson is enough for one play: after it the choices that are a lesson are not offered again.
  return play.rounds[state.round].choices.map((choice, index) => ({ choice, index })).filter(({ choice }) => fits(choice, state) && !(choice.lesson && state.lesson)).map(x => ({ ...x, lacks: lacks(x.choice, state) }));
}
// On to the next round that fits and has something to choose; after the last one, the first ending that fits.
function settle(play, state) {
  let round = state.round; const at = r => ({ ...state, round: r });
  while (round < play.rounds.length && !(fits(play.rounds[round], state) && choicesOf(play, at(round)).some(c => !c.lacks))) round++;
  if (round < play.rounds.length) return Object.freeze(at(round));
  const ending = play.endings.findIndex(e => fits(e, state));
  return Object.freeze({ ...at(round), ending: ending < 0 ? play.endings.length - 1 : ending });
}
export const begin = play => settle(play, { round: 0, meters: Object.fromEntries(Object.entries(play.meters).map(([id, m]) => [id, m.start])), has: [], lesson: false, ending: null });

/**
 * One choice → { state, choice, tired: the meter she has to rest for, or null }. A choice that cannot be made changes
 * nothing (choice: null). With a lesson, what it gives comes at once; the app shows it when she is back.
 */
export function choose(play, state, index) {
  const found = choicesOf(play, state).find(c => c.index === index && !c.lacks); if (!found) return { state, choice: null, tired: null };
  const { choice } = found, meters = { ...state.meters }; let tired = null;
  for (const [sign, by] of [[-1, choice.cost], [1, choice.gives]]) for (const [id, n] of Object.entries(by || {})) meters[id] = Math.max(0, Math.min(play.meters[id].max, meters[id] + sign * n));
  // Nobody is hurt in this town: used up means she rests a while, and goes on.
  for (const [id, m] of Object.entries(play.meters)) if (m.empty && meters[id] <= 0) { meters[id] = Math.max(1, Math.round(m.max * REFILL)); tired ||= id; }
  const has = [...new Set([...state.has, ...list(choice.sets)])];
  return { state: settle(play, { round: state.round + 1, meters, has, lesson: state.lesson || Boolean(choice.lesson), ending: null }), choice, tired };
}
