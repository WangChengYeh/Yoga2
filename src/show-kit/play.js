// A show that asks (src/buildings/README.md 「互動表演」): she does something, the person chooses what next, she does that,
// to one of the endings. All of it is written as a list; the app draws the question, the choices and the meters in the
// bottom bar, goes to the yoga lesson and back, and remembers the endings seen. The rules are play-rules.js.
//   play({ id, venue, name, meters, rounds, acts, endings, poses?, props?, music? })
//   meters  { warm: { name, start, max, empty? } }   at most 3. empty: what is said when it is used up and she rests
//   rounds  [{ ask, choices, when?, unless? }]        3 to 12, asked in order; one that does not fit is passed over
//   choice  { text, act, cost?, gives?, sets?, lesson?, caption?, say?, when?, unless? }    cost / gives { warm: 2 };
//           sets 'window': it has happened, for when / unless later; lesson: a real yoga lesson, then what it gives
//   when / unless   'window', ['window', 'cat'] (all of them) or { warm: 7 } (at least)
//   acts    { hug: { keys, camera, caption?, say? } }   as in story(), 2 to 8 s from 0; the first and the last key are
//           'stand' at 0, 0 facing front, so that any act can follow any other. rest: what she does while it is asked
//   endings [{ title, text, act, when?, unless? }]     the first that fits; the last has neither
//   Longer stories (interface 1.2), all of it lists too:
//     choice  tells: the story, written out slowly before what she says; gives may take away ({ temp: -10 }, she can
//             always choose it; cost she must have); clears: what is no longer so; again: a lesson offered though she had one;
//             later: { after, act?, gives, sets, clears, tells }: what it leads to; after 1: at the end of this round, 2: of the next
//     when    { any: ['cat', 'window'] }, { warm: { most: 2 } }, { chop: 3 } how often a thing was set, { score: 90 }, { round: 6 }
//     meter   min, low: { at: 30, text }: a warning        ending  now: true: it ends there, in the middle of it
//     always  choices that are there in every round they fit      each  [{ when, gives, sets }] what every round does
//     score   { warm: 7, yoga: 8 }: points for a meter, for a thing each time      opening  { act, tells, say }
//     badges  [{ icon, name, hint, when?, unless?, ending? }] kept over all plays   rests  [{ act, when? }] while it is asked
//   props   ({ THREE, group, hand, where }) => ({ update(second, { act, at, has, meter }) {} })
import { fillKeys, at } from './story.js?v=0.17.103';
import { performer } from './perform.js?v=0.17.103';
import { POSES } from './poses.js?v=0.17.103';

export { at };
const SAY = .24, BREATH = .4; // one character said by a phone's voice, and after it
// Lines are written out slowly and stay a while (gkmike, pull request 742: 「台詞消失太快，要慢慢吐字停留一陣子再消失」).
const linesOf = lines => { let at = 0; return lines.map(({ text, say }) => { const n = [...text].length, type = Math.max(.07, Math.min(.11, .118 - n * .0016)), line = { text: [...text], say: Boolean(say), from: at, type }; at += n * type + Math.max(1.7, Math.min(2.6, 1.35 + n * .042)); return { ...line, until: at }; }); };
const REST = { keys: [at(0, 'stand'), at(2, 'stand')], camera: { at: [0, 1.5, 4.6], look: [0, .62, 0] } };

export function play({ id, venue, name, meters = {}, rounds, acts, endings, poses = {}, props = null, music = null, ...more }) {
  const POSE = Object.freeze({ ...POSES, ...poses });
  const ACTS = Object.freeze(Object.fromEntries(Object.entries({ rest: REST, ...acts }).map(([n, a]) => [n, Object.freeze({ ...a, keys: Object.freeze(fillKeys(a.keys)), seconds: a.keys.at(-1).t })])));
  const game = Object.freeze({ ...more, meters, rounds, endings, acts: ACTS });
  return {
    id, venue, name, interactive: true, seconds: 30, assets: Object.freeze({ audio: id }), music, says: Object.freeze([]),
    play: game,
    /** One act as a show of its own, for the checks that look at a show (tests/helpers/story-check.js). */
    actAsShow(n) {
      const a = ACTS[n], parts = [{ from: 0, caption: a.caption || '…', camera: a.camera }];
      return { id: n, seconds: a.seconds, story: { keys: a.keys, parts, poses: POSE }, async build({ THREE, rig }) { const on = performer({ THREE, rig, POSE, props }), frame = on.moves({ KEYS: a.keys, PARTS: parts }), now = { act: n, has: () => false, meter: m => meters[m]?.start ?? 0 }; return { frame: (t, aspect) => frame(t, aspect, [t, { ...now, at: t }]), dispose: on.dispose }; } };
    },
    async build({ THREE, rig }) {
      const on = performer({ THREE, rig, POSE, props }), frames = {};
      const frameOf = n => (frames[n] ||= on.moves({ KEYS: ACTS[n].keys, PARTS: [{ from: 0, camera: ACTS[n].camera || REST.camera }] }));
      let next = null, now = null, from = 0, rest = 'rest', saying = '', state = { has: [], meters: Object.fromEntries(Object.entries(meters).map(([k, m]) => [k, m.start ?? 0])) };
      const has = thing => state.has.includes(thing), meter = k => state.meters[k] ?? 0;
      return {
        /** The app: do this act now; caption and say take the place of the act's own. Nothing else is done until it ends. */
        act(n, { caption, say, lines } = {}) {
          if (lines?.length) { const a = ACTS[n] || ACTS.rest, L = linesOf(lines); next = { n: ACTS[n] ? n : 'rest', caption: '', lines: L, hold: a.keys.at(-2).t, lasts: Math.max(a.seconds, L.at(-1).until + .45, ...L.filter(l => l.say).map(l => l.from + l.text.length * SAY + BREATH)) }; return ''; }
          const a = ACTS[n] || ACTS.rest, words = say ?? a.say ?? ''; next = { n: ACTS[n] ? n : 'rest', caption: caption ?? a.caption ?? '', say: words, lasts: Math.max(a.seconds, words ? [...words].length * SAY + BREATH : 0) };
          return words;
        },
        get acting() { return Boolean(next || now); },
        /** The act is cut short (快一點). */
        finish() { next = now = null; saying = ''; },
        /** The line that begins now and is spoken, once; '' otherwise. */
        toSay() { const w = saying; saying = ''; return w; },
        /** What has happened and how full the meters are: the place and her things change with it. */
        know(s, r = 'rest') { state = s; rest = ACTS[r] ? r : 'rest'; },
        frame(second, aspect) {
          if (next) { now = next; next = null; from = second; }
          if (now && second - from >= now.lasts) { now = null; from = second; }
          const n = now?.n || rest, a = ACTS[n], e = second - from;
          // With lines to read she stays in the act's last pose until they are read, and then stands again.
          const line = now?.lines?.findLast(l => e >= l.from); if (line?.say && !line.said) { line.said = true; saying = line.text.join(''); }
          const t = now?.lines ? Math.min(a.seconds - 1e-3, e < now.hold ? Math.max(0, e) : now.hold + Math.max(0, e - (now.lasts - a.seconds + now.hold))) : now ? Math.min(Math.max(0, second - from), a.seconds - 1e-3) : Math.max(0, second - from) % a.seconds;
          const f = frameOf(n)(t, aspect, [second, { act: now?.n || null, at: t, has, meter }]);
          return { ...f, caption: line ? line.text.slice(0, Math.ceil((e - line.from) / line.type)).join('') : now?.caption || '', banner: '', venue: { t: second, act: now?.n || null, at: t, has, meter } };
        },
        dispose: on.dispose,
      };
    },
  };
}
