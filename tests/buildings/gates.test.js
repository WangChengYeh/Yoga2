// 數字門大作戰 (gkmike): a real-time defence — tiny soldiers hold a fixed spot, drag left/right,
// shoot non-stop, enemies walk in in large numbers in many kinds, weapon upgrades on level-up,
// number gates descend, a boss ends it, yoga first doubles the soldiers.
import test from 'node:test';
import assert from 'node:assert/strict';
import gates, {
  createGatesSim, createGatesGame, gateMath, gateLabel, improveGate,
  ENEMY_TYPES, UPGRADES, pressureAt, xpForLevel, TRACK, BULLET,
} from '../../src/shows/gates.js';
import { createLiveGame } from '../../src/flow/live-game.js';
import { readFileSync } from 'node:fs';
import { onLiveInput } from '../../src/devices/touch/live-input.js';

const run = (game, seconds, steer) => {
  for (let t = 0; t < seconds && !game.ended; t += 1 / 30) {
    if (game.phase === 'upgrade') { game.choose(0); continue; }
    steer?.(game); game.step(1 / 30);
  }
  return game;
};
const stepSim = (sim, seconds) => {
  for (let t = 0; t < seconds && sim.state === 'running'; t += 1 / 60) { sim.pendingUpgrades = 0; sim.step(1 / 60); }
  return sim;
};

test('gates: gate maths is exact, including ×2 and ÷2 rounding up', () => {
  assert.equal(gateMath({ op: 'add', value: 15 }, 10), 25);
  assert.equal(gateMath({ op: 'add', value: -8 }, 10), 2);
  assert.equal(gateMath({ op: 'mul', value: 2 }, 13), 26);
  assert.equal(gateMath({ op: 'div', value: 2 }, 13), 7);
  assert.equal(gateLabel({ op: 'add', value: -8 }), '−8');
  assert.equal(gateLabel({ op: 'mul', value: 2, bonus: 4 }), '×2+4');
  const minus = { op: 'add', value: -8, hits: 0 };
  for (let i = 0; i < 3; i++) improveGate(minus);
  assert.equal(minus.value, -7);
});

test('gates: yoga first doubles the soldiers through the real lesson round-trip', () => {
  let lessons = 0;
  const game = createGatesGame({ seed: 5, lesson: () => lessons++ });
  assert.equal(game.view().options[0].lesson, true);
  assert.ok(game.choose(0));
  assert.equal(lessons, 1); assert.equal(game.phase, 'lesson');
  game.backFromLesson();
  assert.equal(game.phase, 'running'); assert.equal(game.sim.people, 20); assert.ok(game.taught);
  const direct = createGatesGame({ seed: 5 });
  direct.choose(1);
  assert.equal(direct.sim.people, 10);
});

test('gates: dragging slides the formation and clamps; keys nudge; the squad does not run forward', () => {
  const game = createGatesGame({ seed: 5 }); game.choose(1);
  game.drag(10000, 400); assert.equal(game.sim.targetX, TRACK.half);
  game.drag(-10000, 400); assert.equal(game.sim.targetX, -TRACK.half);
  game.key(1); assert.ok(game.sim.targetX > -TRACK.half);
  run(game, 3);
  assert.ok(Math.abs(game.sim.x) <= TRACK.half);
  assert.equal(game.sim.dist, undefined, 'no forward running: the field is stationary');
});

test('gates: enemies keep walking in, in large numbers, and pressure grows', () => {
  const early = pressureAt(5), late = pressureAt(120);
  assert.ok(late.interval < early.interval && late.batch > early.batch && late.hpMult > early.hpMult);
  const sim = createGatesSim({ seed: 3, people: 200 });
  let peak = 0;
  for (let t = 0; t < 100 && sim.state === 'running'; t += 1 / 30) {
    sim.pendingUpgrades = 0; sim.auto(); sim.step(1 / 30);
    peak = Math.max(peak, sim.enemies.length);
  }
  assert.ok(peak > 25, `peak on screen ${peak}`);
  assert.ok(sim.kills > 200, `kills ${sim.kills}`);
});

test('gates: every enemy kind behaves its own way', () => {
  const kinds = Object.keys(ENEMY_TYPES).filter(k => k !== 'mini');
  assert.ok(kinds.length >= 7, kinds.join(','));
  // Fast outruns normal; tank is huge and slow.
  assert.ok(ENEMY_TYPES.fast.speed > ENEMY_TYPES.normal.speed * 1.8);
  assert.ok(ENEMY_TYPES.tank.hp > ENEMY_TYPES.normal.hp * 10 && ENEMY_TYPES.tank.speed < ENEMY_TYPES.normal.speed);
  // Zigzag sways sideways as it comes.
  const sim = createGatesSim({ seed: 9, people: 50 });
  const zig = sim.spawn('zigzag', 0, 20);
  const xs = new Set();
  for (let t = 0; t < 2; t += 1 / 60) { sim.pendingUpgrades = 0; sim.step(1 / 60); xs.add(Math.round(zig.x * 10)); }
  assert.ok(xs.size > 3, 'zigzag sways');
  // Splitter bursts into two minis on death.
  const sim2 = createGatesSim({ seed: 9, people: 50 });
  const sp = sim2.spawn('splitter', 0, 15);
  sim2.damageEnemy(sp, 999, null);
  assert.equal(sim2.enemies.filter(e => e.type === 'mini' && e.hp > 0).length, 2);
  // Shield absorbs first, breaks, then the body takes damage.
  const sim3 = createGatesSim({ seed: 9, people: 50 });
  const sh = sim3.spawn('shield', 0, 15);
  const hp0 = sh.hp;
  sim3.damageEnemy(sh, 5, null);
  assert.equal(sh.hp, hp0); assert.ok(sh.shieldHp < sh.shieldMax);
  sim3.damageEnemy(sh, 999, null);
  assert.equal(sh.shieldHp, 0);
  sim3.damageEnemy(sh, 3, null);
  assert.ok(sh.hp < hp0);
  // Spitter stops at range and spits projectiles that can be dodged.
  const sim4 = createGatesSim({ seed: 9, people: 50 });
  sim4.spawn('spitter', 0, 12);
  stepSim(sim4, 6);
  assert.ok(sim4.events.length >= 0 && sim4.spits.length + sim4.people <= 52);
  const sim4b = createGatesSim({ seed: 9, people: 50 });
  const spitter = sim4b.spawn('spitter', 0, 9);
  for (let t = 0; t < 3 && !sim4b.spits.length; t += 1 / 60) { sim4b.pendingUpgrades = 0; sim4b.step(1 / 60); }
  assert.ok(sim4b.spits.length > 0, 'spitter spits');
  assert.ok(spitter.z > 8, 'spitter holds its range');
  // Bomber explodes near the formation for heavy loss; far away it wastes itself.
  const sim5 = createGatesSim({ seed: 9, people: 50 });
  sim5.spawn('bomber', 0, 1.8);
  sim5.step(1 / 60);
  assert.ok(sim5.people <= 50 - ENEMY_TYPES.bomber.loss + 1, `people ${sim5.people}`);
  const sim5b = createGatesSim({ seed: 9, people: 50 });
  sim5b.x = -2; sim5b.targetX = -2;
  sim5b.spawn('bomber', 2, 1.8);
  sim5b.step(1 / 60);
  assert.equal(sim5b.people, 50);
  // Healer mends its neighbours.
  const sim6 = createGatesSim({ seed: 9, people: 50 });
  sim6.spawn('healer', 2, 26);
  const hurt = sim6.spawn('tank', 1.4, 26);
  hurt.hp = 10;
  let healed = false;
  for (let t = 0; t < 2.2; t += 1 / 60) {
    sim6.pendingUpgrades = 0; sim6.step(1 / 60);
    if (sim6.events.splice(0).some(e => e.type === 'heal')) healed = true;
  }
  assert.ok(healed, 'healer mends a neighbour');
});

test('gates: enemies rush fast, and any one crossing the defence line loses at once', () => {
  assert.ok(ENEMY_TYPES.normal.speed >= 2.4, 'normal enemies are fast');
  assert.ok(ENEMY_TYPES.fast.speed >= 5, 'fast enemies are very fast');
  assert.ok(ENEMY_TYPES.tank.speed >= 1.2, 'even the tank is brisk');
  // A lone enemy walking past the flank to the line: instant loss, however many people.
  const sim = createGatesSim({ seed: 9, people: 200 });
  sim.x = -2; sim.targetX = -2;
  sim.spawn('normal', 2, .3);
  for (let t = 0; t < 2 && sim.state === 'running'; t += 1 / 60) { sim.pendingUpgrades = 0; sim.step(1 / 60); }
  assert.equal(sim.state, 'lost');
  assert.equal(sim.loseReason, 'breach');
  assert.ok(sim.people > 100, 'lost by breakthrough, not by running out of people');
  assert.ok(sim.events.some(e => e.type === 'breach'));
  // Standing still: the swarm breaks through quickly.
  const idle = createGatesSim({ seed: 1, people: 10 });
  stepSim(idle, 120);
  assert.equal(idle.state, 'lost');
  assert.equal(idle.loseReason, 'breach');
  assert.ok(idle.time < 60, `idle broke through at ${idle.time}s`);
});

test('gates: bullets are big, and only Luna is drawn on her side (no soldier figures)', () => {
  assert.ok(BULLET.radius >= .15, `bullet radius ${BULLET.radius}`);
  const venue = readFileSync(new URL('../../src/venues/gates.js', import.meta.url), 'utf8');
  assert.ok(!/soldierBody|SOLDIERS|soldierHome/.test(venue), 'no friendly soldier figures in the venue');
  assert.ok(/aura|defence line|barrier/i.test(venue), 'Luna aura and defence line are drawn');
});

test('gates: kills earn XP, level-up pauses for three upgrade choices, upgrades stack', () => {
  const game = createGatesGame({ seed: 5 }); game.choose(1);
  // Feed kills until the first level-up.
  for (let t = 0; t < 90 && game.phase === 'running'; t += 1 / 30) { game.sim.auto(); game.step(1 / 30); }
  assert.equal(game.phase, 'upgrade');
  const view = game.view();
  assert.equal(view.options.length, 3);
  const before = JSON.stringify(game.sim.weapon);
  assert.ok(game.choose(0));
  assert.notEqual(JSON.stringify(game.sim.weapon), before);
  assert.equal(game.phase, 'running');
  // Each upgrade applies and stacks; caps are respected in the choice pool.
  const sim = createGatesSim({ seed: 1, people: 10 });
  const byId = id => UPGRADES.find(u => u.id === id);
  sim.applyUpgrade(byId('damage')); sim.applyUpgrade(byId('damage'));
  assert.equal(sim.weapon.damage, 3);
  sim.applyUpgrade(byId('lanes')); assert.equal(sim.weapon.lanes, 2);
  sim.applyUpgrade(byId('pierce')); assert.equal(sim.weapon.pierce, 1);
  sim.applyUpgrade(byId('blast')); assert.equal(sim.weapon.blast, 1);
  sim.applyUpgrade(byId('frost')); assert.equal(sim.weapon.frost, 1);
  sim.applyUpgrade(byId('chain')); assert.equal(sim.weapon.chain, 1);
  const rate0 = sim.weapon.rate;
  sim.applyUpgrade(byId('rate')); assert.ok(sim.weapon.rate > rate0);
  sim.applyUpgrade(byId('reinforce')); assert.equal(sim.people, 22);
  for (let i = 0; i < 5; i++) sim.applyUpgrade(byId('lanes'));
  assert.ok(!sim.upgradeChoices().some(u => u.id === 'lanes'), 'capped upgrades leave the pool');
  assert.ok(xpForLevel(2) > xpForLevel(1));
});

test('gates: upgraded weapons pierce, blast, freeze and chain', () => {
  const sim = createGatesSim({ seed: 9, people: 10 });
  const a = sim.spawn('normal', 0, 10), b = sim.spawn('normal', .5, 10.4), c = sim.spawn('normal', 1.4, 10.8);
  sim.weapon.blast = 2; sim.weapon.chain = 1; sim.weapon.frost = 1;
  const hpB = b.hp, hpC = c.hp;
  sim.damageEnemy(a, 2, { id: 999 });
  assert.ok(b.hp < hpB, 'blast splashes');
  assert.ok(c.hp < hpC || sim.events.some(e => e.type === 'chain'), 'chain jumps');
  assert.ok(a.slowUntil > sim.time || a.hp <= 0, 'frost slows');
  assert.ok(sim.events.some(e => e.type === 'blast'));
});

test('gates: a descending gate applies exactly to the side she stands on', () => {
  const sim = createGatesSim({ seed: 9, people: 20 });
  sim.gates.push(
    { op: 'mul', value: 2, bonus: 0, hits: 0, z: .45, side: -1, passed: false, text: '×2', kind: true },
    { op: 'add', value: -12, bonus: 0, hits: 0, z: .45, side: 1, passed: false, text: '−12', kind: false },
  );
  sim.x = -1.15; sim.targetX = -1.15;
  sim.step(1 / 30);
  assert.equal(sim.people, 40);
  assert.ok(sim.events.some(e => e.type === 'gate' && e.delta === 20));
});

test('gates: an auto-played defence usually beats the boss; standing still with no upgrades loses', () => {
  let wins = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const game = createGatesGame({ seed }); game.choose(1);
    run(game, 300, g => g.sim.auto());
    if (game.phase === 'won') wins++;
    assert.ok(game.ended, `seed ${seed} ended (${game.phase})`);
  }
  assert.ok(wins >= 4, `wins ${wins}/6`);
  const idle = createGatesSim({ seed: 1, people: 10 });
  stepSim(idle, 300);
  assert.equal(idle.state, 'lost');
});

test('gates: the show is a live show, and the Tour plays, upgrades and ends by itself', () => {
  assert.equal(gates.interactive, true);
  assert.ok(gates.live?.create);
  let ended = 0;
  const live = createLiveGame({ document: null, ended: () => ended++, seed: () => 2 });
  live.start(gates, 'gates', { tour: true });
  assert.ok(live.on);
  assert.equal(live.view.options.length, 0, 'the Tour does not wait for a choice');
  const game = gates.live.current;
  run(game, 300);
  assert.ok(game.ended);
  game.step(2);
  live.step();
  assert.equal(ended, 1);
  live.stop(); assert.equal(live.on, false);
});

test('gates: live input drags and keys, ignores buttons, and removes itself', () => {
  const listeners = new Map();
  const doc = {
    documentElement: { clientWidth: 400 },
    addEventListener: (type, fn) => listeners.set(type, fn),
    removeEventListener: type => listeners.delete(type),
  };
  const seen = [];
  const off = onLiveInput(doc, { drag: dx => seen.push(['drag', dx]), key: d => seen.push(['key', d]) });
  listeners.get('pointerdown')({ pointerId: 1, clientX: 100, target: {} });
  listeners.get('pointermove')({ pointerId: 1, clientX: 140 });
  listeners.get('pointerup')({ pointerId: 1 });
  listeners.get('pointerdown')({ pointerId: 2, clientX: 0, target: { closest: () => ({}) } });
  listeners.get('pointermove')({ pointerId: 2, clientX: 90 });
  listeners.get('keydown')({ key: 'ArrowRight' });
  assert.deepEqual(seen, [['drag', 40], ['key', 1]]);
  off();
  assert.equal(listeners.size, 0);
});
// The app's own: the panel's names follow the run (it stayed at 「Lv.1」), and the level has music like the others.
test('gates: the meters are named anew as the run goes on, and the show brings its music', async () => {
  const { default: show } = await import('../../src/shows/gates.js'), { readFileSync, existsSync } = await import('node:fs');
  assert.equal(show.assets.audio, 'gates'); assert.ok(existsSync(new URL('../../public/shows/gates/audio.mp3', import.meta.url)));
  const game = show.live.create({ seed: 3 }); game.choose(1); assert.equal(game.view().meters[1].name, 'Lv.1'); game.sim.level = 7; assert.equal(game.view().meters[1].name, 'Lv.7');
  assert.match(readFileSync(new URL('../../src/devices/bars/index.js', import.meta.url), 'utf8'), /name\.textContent = m\.name/);
});
