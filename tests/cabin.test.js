// 破屋翻修 is gkmike's game (pull request 742), and stays it (the person, 2026-12-16: 「忠於原味」「遊戲的選項、劇情要有原作」).
// fixtures/cabin-original.js is their own game, as they sent it. The same choices are made in both, and what is offered,
// what it does and where it ends must be the same.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initialRenovation, chooseRenovation, applyRenovationYoga, renovationView, RENOVATION_ENDINGS, ACHIEVEMENTS } from './fixtures/cabin-original.js';
import { renovationActFor, RENOVATION_ACTS } from './fixtures/cabin-original.js';
import { renovationActFrame, RENOVATION_ACT_POSES } from './fixtures/cabin-original-show.js';
import cabin from '../src/shows/cabin.js';
import { begin, choose, choicesOf, badgesOf, scoreOf } from '../src/show-kit/play-rules.js';

const game = cabin.play, METERS = Object.keys(game.meters);
test('the cabin: the endings and the badges, word for word', () => {
  assert.deepEqual(new Set(game.endings.map(e => e.title + e.text)), new Set(RENOVATION_ENDINGS.map(e => e.title + e.text)));
  assert.deepEqual(game.badges.map(b => [b.icon, b.name, b.hint]), ACHIEVEMENTS.map(a => [a.icon, a.name, a.hint]));
});

test('the cabin: the same questions, choices, words, numbers, late consequences, badges and endings as the original', () => {
  let seed = 11; const chance = n => { seed = (seed * 16807) % 2147483647; return seed % n; }, met = new Set(), offered = new Set(), won = new Set();
  for (let i = 0; i < 2500; i++) {
    let was = initialRenovation(), is = begin(game), path = []; const like = ['', '🪓', '🔥', '🧘', '🐱', '💸', '🥫', '✨'][i % 8];
    while (!renovationView(was).ending) {
      const a = renovationView(was), b = choicesOf(game, is), where = path.join(' → ');
      assert.equal(game.rounds[is.round].ask, a.prompt, where);
      assert.deepEqual(b.map(c => [c.choice.text, Boolean(c.lacks), Boolean(c.choice.lesson)]).sort(), a.choices.map(c => [c.label, c.disabled, c.yoga]).sort(), where);
      const open = a.choices.filter(c => !c.disabled), liked = open.filter(c => like && c.label.startsWith(like)), pick = liked.length ? liked[chance(liked.length)] : open[chance(open.length)]; path.push(pick.id); offered.add(pick.id);
      const mine = b.find(c => c.choice.text === pick.label);
      was = chooseRenovation(was, pick.id); const told = was.message, line = was.line; if (was.pendingYoga) was = applyRenovationYoga(was);
      const r = choose(game, is, mine.index); is = r.state;
      // What is told and when: what earlier choices led to, then this one; with a yoga lesson that before it, and after it its own.
      assert.equal([...r.landed.map(l => l.tells), r.choice.tells].join(' '), told, where); assert.equal(r.choice.say, line, where);
      if (r.choice.lesson) { assert.equal(r.choice.back.tells, was.message); assert.equal(r.choice.back.say, was.line); assert.equal(r.choice.back.mood, was.mood); } else assert.equal(r.choice.mood, was.mood, where);
      assert.deepEqual(METERS.map(m => is.meters[m]), METERS.map(m => was[m]), path.join(' → '));
      for (const b of badgesOf(game, is)) won.add(b);
      const names = was.newAchievements.map(id => ACHIEVEMENTS.find(x => x.id === id).name); for (const n of names) assert.ok(badgesOf(game, is).includes(n), `${path.join(' → ')}: ${n}`);
    }
    const end = renovationView(was).ending; met.add(end.id);
    assert.equal(game.endings[is.ending]?.title, end.title, path.join(' → ')); assert.equal(scoreOf(game, is), end.score);
  }
  assert.equal(offered.size, 53, 'every choice of the original was made'); assert.ok(met.size >= 11, [...met].join()); assert.ok(won.size >= 11, [...won].join());
});

// 「不能做到一樣？」 (the person, 2026-12-16): her acting too. Each act goes through their poses, heights and turns at their
// times, after the .6 s it takes her to come to it from standing.
test('the cabin: each act is the original one, and each choice and ending has the act it had', () => {
  const used = Object.keys(game.acts).filter(n => RENOVATION_ACT_POSES.includes(n)); assert.ok(used.length >= 26);
  for (const n of used) for (const k of game.acts[n].keys.slice(1, -1)) { const u = (k.t - .6) / (RENOVATION_ACTS[n].durationMs / 1000), f = renovationActFrame(n, u + 1e-4); assert.equal(k.pose, f.k < .01 ? f.a : f.b, `${n} ${k.t} s`); assert.ok(Math.abs(k.on - f.lift) < .003 && Math.abs(k.face - f.yaw) < .3, `${n} ${k.t} s: ${k.on} ${k.face}`); }
  for (const e of game.endings) assert.equal(e.act, renovationActFor('', 'joy', RENOVATION_ENDINGS.find(x => x.title === e.title)), e.title);
  for (const s of [initialRenovation(), { ...initialRenovation(), flags: { windowFixed: true, cat: true, grandma: true } }]) for (let step = 0; step < 12; step++) for (const c of renovationView({ ...s, step }).choices) {
    const mine = game.rounds[step].choices.find(x => x.text === c.label); assert.equal(mine.act, c.yoga ? 'yoga-glow' : renovationActFor(c.id), c.label);
  }
});
test('the cabin: her poses are the original ones, degree for degree', () => {
  const text = f => readFileSync(new URL(f, import.meta.url), 'utf8'), of = (t, from) => t.slice(t.indexOf(from) + from.length).split('\n};')[0], help = t => t.slice(t.indexOf('const arm = (s, up'), t.indexOf('const face =')); const a = text('./fixtures/cabin-original-show.js'), b = text('../src/shows/cabin.js');
  assert.equal(of(b, 'const poses = {'), of(a, 'const POSE = {')); assert.equal(help(b), help(a));
});

test('the cabin: the place knows what she is doing and how she feels, and is quiet in the lesson', async () => {
  const THREE = await import('three'), { place } = await import('../src/show-kit/place.js'); let got = null;
  const p = place({ THREE, name: 'x' }).done({ sky: 0, update: (second, now) => { got = now; } });
  p.update({ t: 1, act: 'joy', at: .5, mood: 'joy', part: .2, has: () => true, meter: () => 3 }); assert.deepEqual([got.act, got.mood, got.part, got.has('cat')], ['joy', 'joy', .2, true]);
  p.update({ idle: 2 }); assert.deepEqual([got.act, got.part, got.has('cat'), got.meter('warmth')], [null, 0, true, 3]);
});
