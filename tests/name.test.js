// Issue 915: whoever is the coach is named in the shows, by one module (src/show-kit/name.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { named, coachName } from '../src/show-kit/name.js';
import { SHOWS } from '../src/levels/index.js';
import { createLevelGame } from '../src/flow/level-game.js';

// The same copy of the module as the app's files load: with the version behind it.
const { callCoach } = await import(`../src/coach/model/coaches.js?v=${JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8')).version}`);
const as = (kept, run) => { callCoach(kept); try { return run(); } finally { callCoach(null); } };

test('issue 915: Luna: not a letter changes; another coach: the name, and the spaces as they belong', () => {
  const story = { ask: '我 Luna 又活過來了！', list: ['LUNA 89　97　84 NOVA'] };
  assert.equal(named(story), story); assert.equal(coachName(), 'Luna');
  as('阿橘', () => {
    assert.equal(coachName(), '阿橘');
    assert.deepEqual(named(story), { ask: '我阿橘又活過來了！', list: ['阿橘 89　97　84 NOVA'] });
    assert.equal(named('LUNA  對  ROXY'), '阿橘  對  ROXY'); assert.equal(named('Luna：「火！」'), '阿橘：「火！」'); assert.equal(named('左右滑動移動 Luna，別讓敵人走到底！'), '左右滑動移動阿橘，別讓敵人走到底！'); assert.equal(named('Lunar'), 'Lunar');
    const f = () => {}; assert.equal(named({ f }).f, f); assert.equal(named(null), null); assert.equal(named(3), 3);
  });
  as('mine.glb', () => assert.equal(named('冠軍，Luna！'), '冠軍，教練！'));
});

test('issue 915: a show that asks: what is told and said names the coach of now; what is kept stays as written', async () => {
  const show = (await import('./fixtures/story-show.js')).default, said = [], lines = [], had = new Map();
  as('阿中', () => {
    const her = { acting: false, know() {}, finish() {}, act(n, w) { lines.push(...(w.lines || []).map(l => l.text)); return w.say || ''; } };
    const game = createLevelGame({ stage: () => her, say: t => said.push(t), storage: { getItem: k => had.get(k) ?? null, setItem: (k, v) => had.set(k, v) } });
    game.start(show, 'cabin'); for (let i = 0; i < 400 && !game.view.ended; i++) { game.step(); const v = game.view; const o = v.options?.find(o => !o.lacks && !o.lesson); if (o) game.choose(o.index); }
    assert.ok(game.view.ended); assert.ok(lines.some(l => l.includes('阿中')), 'the story names him'); assert.ok(![...lines, ...said].some(l => /luna/i.test(l)));
  });
  assert.ok(Object.keys(SHOWS).length > 5);
});

test('issue 915: what a show tells goes out through named(): the captions, the host\'s words, the board, the signs', async () => {
  const read = f => readFile(new URL(`../src/${f}`, import.meta.url), 'utf8'), player = await read('coach/show/player.js');
  assert.match(player, /slots\.caption\.set\(named\(/); assert.doesNotMatch(player, /sayInTurn\((?!named)/);
  assert.match(await read('flow/play-levels.js'), /game: named\(cur\(\)\.view\)/);
  assert.match(await read('venues/arena.js'), /named\(ATHLETE\)/); assert.match(await read('show-kit/place.js'), /text = named\(text\)/);
  assert.match(await read('venues/cosplay.js'), /c\.name[^\n]*asWritten: true/, 'on the stands each has their own name, whoever is the coach (the sign over Luna read 阿中)');
});
test('issue 2055: 「女子摔角」 is Luna\'s: with 阿中 or 阿橘 the match is 「摔角冠軍賽」', async () => {
  const show = (await import('../src/shows/wrestle.js')).default; assert.equal(named(show.says[0][1]), '女子摔角冠軍賽');
  for (const who of ['阿中', '阿橘']) as(who, () => { assert.equal(named(show.says[0][1]), '摔角冠軍賽'); assert.equal(named(show.name), '摔角'); assert.equal(named('女子的房間'), '女子的房間'); });
});
