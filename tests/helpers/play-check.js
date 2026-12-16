// What can be told of a show that asks (show-kit/play.js) without a person playing it: every way through it is walked by
// the app's own rules (play-rules.js), and every act is looked at like a show (story-check.js). Told in words a person
// understands; scripts/building.mjs prints them and tests/buildings.test.js asks that there are none.
import { begin, choose, choicesOf, fits, scoreOf } from '../../src/show-kit/play-rules.js';
import { checkStory } from './story-check.js';

export const LIMIT = Object.freeze({ meters: 6, meterName: 4, rounds: [3, 12], ask: 60, choices: [2, 5], choice: 22, caption: 16, say: 30, tells: 90, act: [2, 8], title: 16, text: 70, badges: 16, badge: 10, hint: 30, opening: 60, idle: 20, states: 20000 });
const len = s => [...String(s || '')].length, list = x => (x == null ? [] : Array.isArray(x) ? x : [x]);

/** → { wrong: [what must be changed], ways: { title: share of 4,000 plays with any choice } } */
export async function checkPlay(show) {
  const { meters, rounds, endings, acts } = show.play, wrong = [], say = text => { if (!wrong.includes(text)) wrong.push(text); }, M = Object.keys(meters), L = LIMIT;
  const words = (where, text, most, what) => { if (!len(text)) say(`${where}: no ${what}`); else if (len(text) > most) say(`${where}: 「${text}」 is too long for a phone: ${most} characters at most, it has ${len(text)}`); };
  if (M.length > L.meters) say(`${M.length} meters: ${L.meters} at most, a phone has no room for more`);
  for (const [k, m] of Object.entries(meters)) {
    words(`meter ${k}`, m.name, L.meterName, 'name'); if (!(m.max > 0 && m.start >= 0 && m.start <= m.max)) say(`meter ${k}: start ${m.start} must be from 0 to max ${m.max}`);
    if (m.empty != null) words(`meter ${k}, empty`, m.empty, L.caption, 'words');
  }
  if (rounds.length < L.rounds[0] || rounds.length > L.rounds[1]) say(`${rounds.length} rounds: ${L.rounds.join(' to ')}`);
  const { always = [], each = [], opening = null, badges = [], rests = [], score = null } = show.play, every = [...rounds.flatMap(r => r.choices), ...always];
  const set = new Set([...every, ...each, ...every.flatMap(c => list(c.later))].flatMap(c => list(c.sets)));
  const amounts = (where, o, below = false) => { for (const [k, n] of Object.entries(o || {})) { if (!meters[k]) say(`${where}: there is no meter 「${k}」`); else if (below ? !n || !Number.isFinite(n) : !(n > 0)) say(`${where}: ${k}: ${n}: ${below ? 'a number, over or under 0' : 'a number over 0'}`); } };
  const cond = (where, o) => { for (const w of [...list(o.when), ...list(o.unless)]) { if (typeof w === 'string') { if (!set.has(w)) say(`${where}: waits for 「${w}」, which no choice sets`); } else if (w.any) cond(where, { when: w.any });
    else for (const [k, n] of Object.entries(w)) { if (!meters[k] && !set.has(k) && k !== 'round' && !(k === 'score' && score)) say(`${where}: 「${k}」 is no meter and nothing a choice sets${k === 'score' ? ': score: { … } is not written' : ''}`); else if (typeof n !== 'number' && n.least == null && n.most == null) say(`${where}: ${k}: a number (at least), or { least, most }`); } } };
  const leads = (where, o) => { amounts(where, o.gives, true); if (o.tells) words(where, o.tells, L.tells, 'words (tells)'); for (const x of list(o.clears)) if (!set.has(x)) say(`${where}: clears 「${x}」, which nothing sets`); };
  const doing = (where, o) => { if (!acts[o.act]) say(`${where}: there is no act 「${o.act}」; there are ${Object.keys(acts).join(', ')}`); if (o.caption != null) words(where, o.caption, L.caption, 'caption'); if (o.say) words(where, o.say, L.say, 'words'); };
  let lessons = 0;
  const choice = (at, c) => {
    const where = `${at} 「${c.text}」`; words(where, c.text, L.choice, 'text'); cond(where, c); doing(where, c); amounts(where, c.cost); leads(where, c);
    if (c.back) { if (!c.lesson) say(`${where}: back is for after a yoga lesson (lesson: true)`); words(`${where}, back`, c.back.tells, L.tells, 'words (tells)'); if (c.back.say) words(`${where}, back`, c.back.say, L.say, 'words'); }
    for (const l of list(c.later)) { if (!(l.after >= 1)) say(`${where}, later: after: 1 is the end of this round, 2 of the next`); leads(`${where}, later`, l); if (l.act && !acts[l.act]) say(`${where}, later: there is no act 「${l.act}」`); if (!l.tells) say(`${where}, later: tells what happened, or nobody knows why`); }
    // Yoga always helps: this is a yoga app, and what she teaches is meant.
    if (c.lesson) { lessons++; if (c.cost) say(`${where}: a yoga lesson costs nothing`); if (!Object.values(c.gives || {}).some(n => n > 0)) say(`${where}: a yoga lesson always helps: give it gives: { … }`); }
  };
  always.forEach(c => choice('always', c)); each.forEach((e, i) => { cond(`each ${i + 1}`, e); leads(`each ${i + 1}`, e); });
  if (opening) { doing('opening', { ...opening, say: null }); if (opening.say) words('opening', opening.say, L.opening, 'words'); leads('opening', opening); }
  for (const r of rests) { cond(`rests 「${r.act}」`, r); if (!acts[r.act]) say(`rests: there is no act 「${r.act}」`); }
  for (const k of Object.keys(score || {})) if (!meters[k] && !set.has(k)) say(`score: 「${k}」 is no meter and nothing a choice sets`);
  if (badges.length > L.badges) say(`${badges.length} badges: ${L.badges} at most`);
  for (const b of badges) { const at = `badge 「${b.name}」`; words(at, b.name, L.badge, 'name'); words(at, b.hint, L.hint, 'hint'); cond(at, b); if (b.ending && !endings.some(e => e.title === b.ending)) say(`${at}: there is no ending 「${b.ending}」`); if (!b.ending && b.when == null) say(`${at}: when, or ending: it is won for nothing`); }
  for (const [k, m] of Object.entries(meters)) if (m.low) words(`meter ${k}, low`, m.low.text, L.say, 'text');
  rounds.forEach((r, i) => {
    const at = `round ${i + 1}`; words(at, r.ask, L.ask, 'question (ask)'); cond(at, r); if (r.choices.length < L.choices[0]) say(`${at}: ${r.choices.length} choice: at least ${L.choices[0]}`);
    r.choices.forEach(c => choice(at, c));
  });
  if (!lessons) say('no choice is a yoga lesson: give at least one lesson: true');
  if (endings.length < 2) say('one ending: at least 2, or choosing makes no difference');
  endings.forEach((e, i) => { const at = `ending ${i + 1}`; words(at, e.title, L.title, 'title'); words(at, e.text, L.text, 'text'); cond(at, e); doing(at, e); if (i === endings.length - 1 && (e.when || e.unless)) say('the last ending is for everybody else: no when or unless'); });
  for (const [n, a] of Object.entries(acts)) {
    const K = a.keys, at = `act 「${n}」`; if (a.say) words(at, a.say, L.say, 'words'); if (a.caption) words(at, a.caption, L.caption, 'caption');
    // What she does while it is asked goes round and is cut off by the choice: it may be longer.
    const most = rests.length && (n === 'rest' || rests.some(r => r.act === n)) ? L.idle : L.act[1]; if (a.seconds < L.act[0] || a.seconds > most) say(`${at}: ${a.seconds} s: ${L.act[0]} to ${most} s, the person is waiting to choose`);
    for (const [k, which] of [[K[0], 'first'], [K.at(-1), 'last']]) if (k.pose !== 'stand' || k.x || k.z || k.on || ((k.face % 360) + 360) % 360) say(`${at}: its ${which} key must be 'stand' at x 0, z 0, on 0, face 0, so that any act can follow any other`);
  }
  if (wrong.length) return { wrong, ways: {} };

  // Every way through it.
  const seen = new Set(), ended = new Set(), key = s => JSON.stringify([s.round, s.meters, [...s.has].sort(), s.lesson, s.ending, s.times, s.later]), todo = [begin(show.play)];
  while (todo.length && seen.size < L.states) {
    const s = todo.pop(), k = key(s); if (seen.has(k)) continue; seen.add(k);
    if (s.ending != null) { ended.add(s.ending); continue; }
    const open = choicesOf(show.play, s); if (open.length > L.choices[1]) say(`round ${s.round + 1}: ${open.length} choices at once (${open.map(c => c.choice.text).join(', ')}): ${L.choices[1]} at most`);
    for (const c of open) if (!c.lacks) todo.push(choose(show.play, s, c.index).state);
  }
  // By chance too: how often each ending comes (and, in a very large play, the endings not met yet above).
  const ways = Object.fromEntries(endings.map(e => [e.title, 0])); let seed = 7; const chance = n => { seed = (seed * 16807) % 2147483647; return seed % n; };
  for (let i = 0; i < 4000; i++) { let s = begin(show.play); while (s.ending == null) { const open = choicesOf(show.play, s).filter(c => !c.lacks); s = choose(show.play, s, open[chance(open.length)].index).state; } ways[endings[s.ending].title] += 1 / 4000; ended.add(s.ending); }
  // An ending that is hard to come to is looked for: many plays go on together, kept the more the more of its when is true.
  const near = (e, s) => list(e.when).reduce((sum, w) => sum + (fits({ when: w }, s, show.play) ? 1 : typeof w === 'object' && !w.any ? -Object.entries(w).reduce((d, [k, n]) => { const v = k === 'score' ? scoreOf(show.play, s) : s.meters[k] ?? s.times[k] ?? 0, least = n.least ?? (typeof n === 'number' ? n : -Infinity), most = n.most ?? Infinity; return d + Math.max(0, least - v, v - most) / 100; }, 0) : 0), 0);
  endings.forEach((e, i) => {
    if (ended.has(i)) return; let herd = [begin(show.play)];
    for (let round = 0; round < rounds.length && !ended.has(i); round++) {
      const next = new Map(); for (const s of herd) for (const c of choicesOf(show.play, s)) if (!c.lacks) { const n = choose(show.play, s, c.index).state; if (n.ending != null) ended.add(n.ending); else next.set(key(n), n); }
      herd = [...next.values()].map(s => [near(e, s) + chance(100) / 400, s]).sort((a, b) => b[0] - a[0]).slice(0, 300).map(x => x[1]);
    }
  });
  endings.forEach((e, i) => { if (!ended.has(i)) say(`no way through leads to the ending 「${e.title}」: an ending before it takes its place, or its when cannot come true`); });
  for (const n of Object.keys(acts)) {
    if (n !== 'rest' && opening?.act !== n && !rests.some(r => r.act === n) && !every.some(c => c.act === n || list(c.later).some(l => l.act === n)) && !endings.some(e => e.act === n)) say(`act 「${n}」 is never done`);
    for (const p of await checkStory(show.actAsShow(n))) say(`act 「${n}」: ${p}`);
  }
  return { wrong, ways };
}
