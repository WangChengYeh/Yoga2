// 破屋翻修 is gkmike's game (pull request 742), and stays it (the person, 2026-12-16: 「忠於原味」「遊戲的選項、劇情要有原作」).
// fixtures/cabin-original.js is their own game, as they sent it. The same choices are made in both, and what is offered,
// what it does and where it ends must be the same.
import test from 'node:test';
import assert from 'node:assert/strict';
import { initialRenovation, chooseRenovation, applyRenovationYoga, renovationView, RENOVATION_ENDINGS, ACHIEVEMENTS } from './fixtures/cabin-original.js';
import cabin from '../src/shows/cabin.js';
import { begin, choose, choicesOf, badgesOf, scoreOf } from '../src/show-kit/play-rules.js';

const game = cabin.play, METERS = Object.keys(game.meters), plain = text => text.replace(/（?(金幣|木材)\d[，）]?|[（）]/g, ''); // the price stands beside the choice here
test('the cabin: the endings and the badges, word for word', () => {
  assert.deepEqual(new Set(game.endings.map(e => e.title + e.text)), new Set(RENOVATION_ENDINGS.map(e => e.title + e.text)));
  assert.deepEqual(game.badges.map(b => [b.icon, b.name, `觸發：${b.hint}`]), ACHIEVEMENTS.map(a => [a.icon, a.name, a.hint]));
});

test('the cabin: the same questions, choices, words, numbers, late consequences, badges and endings as the original', () => {
  let seed = 11; const chance = n => { seed = (seed * 16807) % 2147483647; return seed % n; }, met = new Set(), offered = new Set(), won = new Set();
  for (let i = 0; i < 2500; i++) {
    let was = initialRenovation(), is = begin(game), path = []; const like = ['', '🪓', '🔥', '🧘', '🐱', '💸', '🥫', '✨'][i % 8];
    while (!renovationView(was).ending) {
      const a = renovationView(was), b = choicesOf(game, is), where = path.join(' → ');
      assert.equal(game.rounds[is.round].ask, a.prompt, where);
      assert.deepEqual(b.map(c => [plain(c.choice.text), Boolean(c.lacks), Boolean(c.choice.lesson)]).sort(), a.choices.map(c => [plain(c.label), c.disabled, c.yoga]).sort(), where);
      const open = a.choices.filter(c => !c.disabled), liked = open.filter(c => like && c.label.startsWith(like)), pick = liked.length ? liked[chance(liked.length)] : open[chance(open.length)]; path.push(pick.id); offered.add(pick.id);
      const mine = b.find(c => plain(c.choice.text) === plain(pick.label)), before = was;
      was = chooseRenovation(was, pick.id); const told = was.message, line = was.line; if (was.pendingYoga) was = applyRenovationYoga(was);
      const r = choose(game, is, mine.index); is = r.state; const words = [r.choice.tells, r.choice.say, ...r.landed.map(l => l.tells)].join('');
      for (const text of [...told.split(' ').filter(t => t.length > 8 && !/^Luna$/.test(t)), line, ...(before.pendingYoga ? [was.message] : [])]) assert.ok(words.replace(/ /g, '').includes(text.replace(/ /g, '')) || words.includes(text), `${path.join(' → ')}: 「${text}」 is not told: ${words}`);
      assert.deepEqual(METERS.map(m => is.meters[m]), METERS.map(m => was[m]), path.join(' → '));
      for (const b of badgesOf(game, is)) won.add(b);
      const names = was.newAchievements.map(id => ACHIEVEMENTS.find(x => x.id === id).name); for (const n of names) assert.ok(badgesOf(game, is).includes(n), `${path.join(' → ')}: ${n}`);
    }
    const end = renovationView(was).ending; met.add(end.id);
    assert.equal(game.endings[is.ending]?.title, end.title, path.join(' → ')); assert.equal(scoreOf(game, is), end.score);
  }
  assert.equal(offered.size, 53, 'every choice of the original was made'); assert.ok(met.size >= 11, [...met].join()); assert.ok(won.size >= 11, [...won].join());
});
