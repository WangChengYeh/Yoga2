// The rules of a play (play.js): what is asked, what a choice does, which ending it comes to. Numbers and words only, no
// screen and no clock, so the checks can play it through by themselves (tests/helpers/play-check.js) and the app plays
// it by the same rules (flow/level-game.js). A building only writes lists; there are no rules of its own.
//   state: { round, meters: { id: n }, has: [...], times: { thing: how often it was set }, later: [{ due, ...effect }],
//            lesson: she has had a yoga lesson in this play, ending: index or null }
const list = x => (x == null ? [] : Array.isArray(x) ? x : [x]);
export const REFILL = .3; // a meter with `empty` that is used up: she rests, and it is this full again

/** The points of a play with `score: { warm: 7, yoga: 8 }`: so much for each of a meter, and for each time a thing was set. */
export const scoreOf = (play, state) => Math.max(0, Math.round(Object.entries(play.score || {}).reduce((sum, [id, n]) => sum + n * (state.meters[id] ?? state.times?.[id] ?? 0), 0)));
const amount = (id, state, play) => (id === 'score' && play ? scoreOf(play, state) : id === 'round' ? state.round : state.meters[id] ?? state.times?.[id] ?? 0);
const isOne = (x, state, play) => (typeof x === 'string' ? state.has.includes(x)
  : x.any ? x.any.some(y => isOne(y, state, play))
    : Object.entries(x).every(([id, n]) => { const v = amount(id, state, play); return typeof n === 'number' ? v >= n : v >= (n.least ?? -Infinity) && v <= (n.most ?? Infinity); }));
/**
 * when / unless: a thing that was set ('window'), several (all of them), { any: ['cat', 'window'] } (one of them), how
 * much of a meter there must be ({ warm: 7 }, { warm: { most: 2 } }), how often a thing was set ({ chop: 3 }), the
 * points ({ score: 90 }), how many rounds are behind her ({ round: 6 }).
 */
export function fits({ when, unless }, state, play = null) {
  const all = w => list(w).every(x => isOne(x, state, play));
  return (when == null || all(when)) && (unless == null || !all(unless));
}
const lacks = (choice, state) => Object.entries(choice.cost || {}).find(([id, n]) => state.meters[id] < n)?.[0] || null;

/** What can be chosen in this round now: [{ index, choice, lacks: the meter there is too little of, or null }]. */
export function choicesOf(play, state) {
  if (state.ending != null) return [];
  // One yoga lesson is enough for one play: after it the choices that are a lesson are not offered again, but those with
  // again: true. What is `always` there comes after the round's own; a lesson of it only where the round has none.
  const own = play.rounds[state.round].choices, open = (c, i) => fits(c, state, play) && !(c.lesson && state.lesson && !c.again);
  const here = own.map((choice, index) => ({ choice, index })).filter(x => open(x.choice)), taught = here.some(x => x.choice.lesson);
  const more = (play.always || []).map((choice, i) => ({ choice, index: own.length + i })).filter(x => open(x.choice) && !(x.choice.lesson && taught));
  return [...here, ...more].map(x => ({ ...x, lacks: lacks(x.choice, state) }));
}
// On to the next round that fits and has something to choose; after the last one, or where an ending with now: true
// fits, the first ending that fits.
function settle(play, state) {
  let round = state.round; const at = r => ({ ...state, round: r }), end = i => Object.freeze({ ...at(round), ending: i });
  const now = play.endings.findIndex(e => e.now && fits(e, state, play)); if (now >= 0) return end(now);
  while (round < play.rounds.length && !(fits(play.rounds[round], at(round), play) && choicesOf(play, at(round)).some(c => !c.lacks))) round++;
  if (round < play.rounds.length) return Object.freeze(at(round));
  const ending = play.endings.findIndex(e => fits(e, at(round), play)); return end(ending < 0 ? play.endings.length - 1 : ending);
}
export const begin = play => settle(play, { round: 0, meters: Object.fromEntries(Object.entries(play.meters).map(([id, m]) => [id, m.start])), has: [], times: {}, later: [], lesson: false, ending: null });

// What an effect does: { cost, gives, sets, clears }.
function apply(play, state, { cost, gives, sets, clears }) {
  const meters = { ...state.meters }, times = { ...state.times }, gone = list(clears);
  for (const [sign, by] of [[-1, cost], [1, gives]]) for (const [id, n] of Object.entries(by || {})) meters[id] = Math.max(play.meters[id].min ?? 0, Math.min(play.meters[id].max, meters[id] + sign * n));
  for (const thing of list(sets)) times[thing] = (times[thing] || 0) + 1;
  return { ...state, meters, times, has: [...new Set([...state.has, ...list(sets)])].filter(x => !gone.includes(x)) };
}

/**
 * One choice → { state, choice, landed: what earlier choices led to, tired: the meter she has to rest for, or null }.
 * A choice that cannot be made changes nothing (choice: null). In this order: the choice, what comes `later` and is due,
 * then what happens in `each` round. With a lesson, what it gives comes last of the two: she is back from the mat.
 */
export function choose(play, state, index) {
  const found = choicesOf(play, state).find(c => c.index === index && !c.lacks); if (!found) return { state, choice: null, landed: [], tired: null };
  const { choice } = found, round = state.round + 1; let s = { ...state, round, lesson: state.lesson || Boolean(choice.lesson) }, tired = null;
  const landed = (state.later || []).filter(l => l.due <= round), later = [...(state.later || []).filter(l => l.due > round), ...list(choice.later).map(l => ({ ...l, due: round + (l.after || 1) - 1 }))];
  const now = later.filter(l => l.due <= round); s.later = later.filter(l => l.due > round); landed.push(...now);
  const own = () => { s = apply(play, s, choice); }, due = () => { for (const l of landed) s = apply(play, s, l); };
  if (choice.lesson) { due(); own(); } else { own(); due(); }
  if (round < play.rounds.length) for (const e of play.each || []) if (fits(e, s, play)) s = apply(play, s, e);
  // Used up, with `empty`: she rests a while, and goes on.
  for (const [id, m] of Object.entries(play.meters)) if (m.empty && s.meters[id] <= 0) { s = { ...s, meters: { ...s.meters, [id]: Math.max(1, Math.round(m.max * REFILL)) } }; tired ||= id; }
  return { state: settle(play, { ...s, ending: null }), choice, landed, tired };
}

/** The badges won in this state, by name. One with `ending` is won at that ending. */
export const badgesOf = (play, state) => (play.badges || []).filter(b => (b.ending ? state.ending != null && play.endings[state.ending].title === b.ending : true) && fits(b, state, play)).map(b => b.name);
/** The act she rests in while it is asked: the first of `rests` that fits, or 'rest'. */
export const restOf = (play, state) => (play.rests || []).find(r => fits(r, state, play))?.act || 'rest';
/** The warnings of the meters that are low: { low: { at: 30, text } }. */
export const warningOf = (play, state) => Object.entries(play.meters).find(([id, m]) => m.low && state.meters[id] <= m.low.at)?.[1].low.text || '';
