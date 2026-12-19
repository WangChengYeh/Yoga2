// IC設計龍頭 (gkmike): a company train at a monthly three-way fork — decision cards move
// salary/welfare/pressure/performance/funds, five employees may quit at year end, a party
// and permanent upgrade if all stay, yoga first is team yoga.
import test from 'node:test';
import assert from 'node:assert/strict';
import ic, { createIcSim, createIcGame, CARDS, EVENTS, EMPLOYEES, quitChance, benchmarkOf, cardText } from '../../src/shows/ic.js';
import { readFileSync } from 'node:fs';
import { FACADE_ARC } from '../../src/buildings/ic.js';

const playMonths = (game, months) => {
  for (let i = 0; i < months * 40 && !game.ended && game.phase !== 'upgrade'; i++) {
    if (game.phase === 'decide') { game.sim.salary = 95; game.sim.welfare = 95; game.sim.pressure = 5; game.sim.funds = 500; game.sim.employees.forEach(e => { e.mood = 98; }); game.choose(1); }
    else if (game.phase === 'upgrade') game.choose(0);
    else game.step(1 / 10);
  }
  return game;
};

test('ic: card pool is large, rarities and delayed effects exist, text is explicit', () => {
  assert.ok(CARDS.length >= 60, `${CARDS.length} cards`);
  for (const r of ['N', 'R', 'SR', 'SSR', 'EX', '☠']) assert.ok(CARDS.some(c => c.rarity === r), r);
  assert.ok(CARDS.some(c => c.later), 'delayed cards');
  assert.ok(EVENTS.length >= 6);
  assert.equal(EMPLOYEES.length, 5);
  assert.match(cardText(CARDS[0]), /薪資\+8/);
  assert.equal(ic.name, 'IC設計龍頭');
  assert.equal(benchmarkOf(1), 50); assert.equal(benchmarkOf(3), 60);
});

test('ic: month settlement pays income, charges costs, draws three cards', () => {
  const sim = createIcSim({ seed: 7 });
  assert.equal(sim.month, 1);
  assert.equal(sim.cards.length, 3);
  const funds0 = sim.funds;
  sim.chooseCard(1);
  for (let t = 0; t < 3; t += 1 / 30) sim.step(1 / 30);
  assert.equal(sim.month, 2);
  assert.equal(sim.cards.length, 3);
  assert.ok(Number.isFinite(sim.funds) && sim.funds !== funds0);
});

test('ic: card effects and delayed effects apply on schedule', () => {
  const sim = createIcSim({ seed: 3 });
  const before = { salary: sim.salary, funds: sim.funds };
  sim.cards = [CARDS[0], CARDS[0], CARDS[0]];
  sim.chooseCard(0);
  assert.equal(sim.salary, before.salary + 8);
  assert.equal(sim.funds, before.funds - 12);
  const sim2 = createIcSim({ seed: 3 });
  const grant = CARDS.find(c => c.name === '申請政府補助');
  sim2.cards = [grant, grant, grant];
  const funds2 = sim2.funds;
  sim2.chooseCard(0);
  assert.equal(sim2.delayed.length, 1);
  for (let m = 0; m < 3; m++) { for (let t = 0; t < 3; t += 1 / 30) sim2.step(1 / 30); sim2.cards = [CARDS[2], CARDS[2], CARDS[2]]; if (m < 2) sim2.chooseCard(1); }
  assert.ok(sim2.funds > funds2, `delayed subsidy landed: ${funds2} -> ${sim2.funds}`);
});

test('ic: quit chance follows mood, salary gap and each employee care', () => {
  const sim = createIcSim({ seed: 5 });
  const happy = quitChance(sim, sim.employees[0]);
  sim.salary = 30; sim.pressure = 90; sim.welfare = 5;
  sim.employees.forEach(e => { e.mood = 5; });
  const miserable = quitChance(sim, sim.employees[0]);
  assert.ok(miserable > happy + .2, `${happy} -> ${miserable}`);
  assert.ok(sim.quitRisk() > .5);
  const sim2 = createIcSim({ seed: 5 });
  sim2.salary = 90; sim2.welfare = 90; sim2.pressure = 10;
  sim2.employees.forEach(e => { e.mood = 95; });
  assert.ok(sim2.quitRisk() < .15, `risk ${sim2.quitRisk()}`);
});

test('ic: year cycle — party upgrade then harder year 2 with EX/curse and crisis month', () => {
  const game = createIcGame({ seed: 11 });
  game.choose(1);
  // Make survival near-certain, then play the year.
  game.sim.salary = 95; game.sim.welfare = 95; game.sim.pressure = 5; game.sim.funds = 500;
  game.sim.employees.forEach(e => { e.mood = 98; });
  playMonths(game, 12);
  assert.equal(game.phase, 'upgrade', `phase ${game.phase} ${game.sim.endTitle}`);
  assert.equal(game.view().options.length, 3);
  game.choose(0);
  assert.equal(game.sim.year, 2);
  assert.equal(game.phase, 'decide');
  assert.ok(game.sim.crisisMonth >= 3);
  // Crisis month: all curse.
  game.sim.month = game.sim.crisisMonth - 1;
  game.sim.beginMonth();
  assert.ok(game.sim.cards.every(c => c.rarity === '☠'), game.sim.cards.map(c => c.rarity).join(','));
});

test('ic: bankrupt at -20 and quit ending both end the run', () => {
  const sim = createIcSim({ seed: 4 });
  sim.funds = -30;
  sim.cards = [CARDS[2], CARDS[2], CARDS[2]];
  sim.chooseCard(0);
  assert.equal(sim.state, 'ended');
  assert.match(sim.endTitle, /倒閉/);
  const sim2 = createIcSim({ seed: 4 });
  sim2.salary = 0; sim2.pressure = 100; sim2.welfare = 0;
  sim2.employees.forEach(e => { e.mood = 0; });
  let quit = false;
  for (let i = 0; i < 20 && !quit; i++) { const s = createIcSim({ seed: i + 1 }); s.salary = 0; s.pressure = 100; s.welfare = 0; s.employees.forEach(e => { e.mood = 0; }); quit = s.yearEnd() === 'quit'; }
  assert.ok(quit, 'someone quits when miserable');
});

test('ic: timeout auto-picks, reroll is limited, keys choose tracks', () => {
  const game = createIcGame({ seed: 8 });
  game.choose(1);
  assert.equal(game.phase, 'decide');
  assert.ok(game.choose(3), 'reroll once');
  assert.equal(game.choose(3), false, 'no second reroll');
  game.key(-1);
  assert.equal(game.phase, 'travel');
  assert.equal(game.sim.chosen, 0);
  const game2 = createIcGame({ seed: 8 });
  game2.choose(1);
  for (let t = 0; t < 32 && game2.phase === 'decide'; t += 1 / 10) game2.step(1 / 10);
  assert.equal(game2.phase, 'travel', 'timeout auto-picked');
  assert.ok(game2.sim.chosen >= 0);
  const game3 = createIcGame({ seed: 8 });
  game3.choose(1); game3.key(0);
  assert.equal(game3.sim.chosen, 1, 'up key = straight');
});

test('ic: yoga first is team yoga through the real lesson round-trip', () => {
  let lessons = 0;
  const game = createIcGame({ seed: 6, lesson: () => lessons++ });
  assert.equal(game.view().options[0].lesson, true);
  game.choose(0);
  assert.equal(lessons, 1); assert.equal(game.phase, 'lesson');
  game.backFromLesson();
  assert.equal(game.phase, 'decide');
  assert.ok(game.sim.employees.every(e => e.mood > 62), 'mood up');
  assert.ok(game.sim.pressure < 40, 'pressure down');
  assert.ok(game.taught);
});

test('ic: collection is kept in storage and shown in the view', () => {
  const store = { data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = v; } };
  const game = createIcGame({ seed: 9, storage: store });
  game.choose(1); game.choose(0);
  assert.ok(game.sim.collected.size >= 1);
  const again = createIcGame({ seed: 10, storage: store });
  assert.ok(again.sim.collected.size >= 1, 'collection persists');
  assert.match(again.view().ask, /圖鑑/);
});

test('ic: tour auto-plays one year and ends gracefully', () => {
  const game = createIcGame({ seed: 12, tour: true });
  for (let t = 0; t < 400 && !game.ended; t += 1 / 10) game.step(1 / 10);
  assert.ok(game.ended, `tour ended, phase ${game.phase}`);
});

test('ic: venue draws HQ and train, building is curved glass without company name', () => {
  const venue = readFileSync(new URL('../../src/venues/ic.js', import.meta.url), 'utf8');
  const building = readFileSync(new URL('../../src/buildings/ic.js', import.meta.url), 'utf8');
  assert.match(venue, /curved-glass/);
  assert.match(venue, /train/);
  assert.doesNotMatch(venue + building, /聯發科|MEDIATEK/i);
  assert.match(building, /Curved facade/);
});

test('ic: HQ facade bulges outward (convex toward the street), panels tangent to the arc', () => {
  const centre = FACADE_ARC[Math.floor(FACADE_ARC.length / 2)];
  assert.ok(centre.z > FACADE_ARC[0].z + .5, `centre ${centre.z} must be well in front of the ends ${FACADE_ARC[0].z}`);
  assert.ok(centre.z > FACADE_ARC.at(-1).z + .5);
  for (let i = 1; i < FACADE_ARC.length; i++) assert.ok(FACADE_ARC[i].x > FACADE_ARC[i - 1].x, 'panels march left to right');
  const venue = readFileSync(new URL('../../src/venues/ic.js', import.meta.url), 'utf8');
  const building = readFileSync(new URL('../../src/buildings/ic.js', import.meta.url), 'utf8');
  assert.doesNotMatch(venue + building, /rotation\.y = -a|, -a,/, 'tangent rotation is +a; -a reads as concave');
  assert.match(venue, /rotation\.y = a/);
});
