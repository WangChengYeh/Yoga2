// 數字門大作戰, by gkmike: the number-gate game from the ads, played for real — but standing
// still. Only Luna is drawn on her side; her soldier count is a number (HUD, firepower, gates).
// She holds a glowing defence line and shoots non-stop; the person drags left and right to move
// her. Enemies rush in fast, in large numbers and many kinds (fast, tank, splitter, shielded,
// zigzag, spitter, bomber, healer), stronger every minute, ending with a boss. Any enemy that
// crosses the defence line ends the game at once. Number gates descend now and then (+n, −n, ×2,
// ÷2 — exact maths on the count; shooting a gate improves it). Kills earn XP; each level-up
// pauses for a choice of three weapon upgrades. A yoga lesson first doubles the count.
// This is a live show (flow/live-game.js), not a play(): the simulation below is pure and seeded,
// the venue (venues/gates.js) draws it, and the flow owns the fingers and the lesson round-trip.
import { POSES } from '../show-kit/poses.js?v=0.18.69';

export const TRACK = Object.freeze({ half: 2.2, gateX: 1.15, start: 10, depth: 38, runSeconds: 150, bossAt: 132, lineZ: 0 });
/** Big glowing bullets: radius in world units, growing with damage upgrades. */
export const BULLET = Object.freeze({ radius: .17, speed: 56, hitPad: .24 });
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const rngOf = seed => { let s = (seed >>> 0) || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };

/** What a gate does to n soldiers, and how it is written. */
export const gateMath = (gate, n) => gate.op === 'mul' ? n * gate.value + (gate.bonus || 0)
  : gate.op === 'div' ? Math.ceil(n / gate.value) : n + gate.value;
export const gateLabel = gate => gate.op === 'mul' ? `×${gate.value}${gate.bonus ? `+${gate.bonus}` : ''}`
  : gate.op === 'div' ? `÷${gate.value}` : gate.value >= 0 ? `+${gate.value}` : `−${-gate.value}`;
export const gateGood = gate => gate.op === 'mul' || (gate.op === 'add' && gate.value > 0);
/** A bullet into a gate: every few hits it gets a little kinder. Returns true when it changed. */
export function improveGate(gate) {
  gate.hits = (gate.hits || 0) + 1;
  if (gate.op === 'div') { if (gate.hits < 4) return false; gate.op = 'add'; gate.value = -5; gate.hits = 0; return true; }
  if (gate.hits < (gate.op === 'mul' ? 4 : 3)) return false;
  gate.hits = 0;
  if (gate.op === 'mul') { if ((gate.bonus || 0) >= 10) return false; gate.bonus = (gate.bonus || 0) + 2; }
  else { if (gate.value >= 40) return false; gate.value += 1; }
  return true;
}

/** The enemy kinds: when each joins, how it looks (venue) and how it behaves (sim). */
export const ENEMY_TYPES = Object.freeze({
  normal:  { name: '普通兵', icon: '👹', at: 0,   hp: 3,   speed: 2.6, scale: .62, r: .34, loss: 1, xp: 1, color: 0xe84a4a },
  fast:    { name: '疾風小兵', icon: '💨', at: 12,  hp: 2,   speed: 5.4,  scale: .42, r: .24, loss: 1, xp: 1, color: 0xff9f2e },
  zigzag:  { name: '蛇行怪', icon: '🐍', at: 25,  hp: 5,   speed: 3.4,  scale: .55, r: .3,  loss: 1, xp: 2, color: 0x9b59d0 },
  tank:    { name: '重裝坦克', icon: '🛡️', at: 38,  hp: 55,  speed: 1.3, scale: 1.35, r: .72, loss: 6, xp: 8, color: 0x8a2f3a },
  splitter:{ name: '分裂怪', icon: '🫧', at: 50,  hp: 9,  speed: 2.4, scale: .8,  r: .44, loss: 2, xp: 3, color: 0x2ec4a6 },
  shield:  { name: '護盾兵', icon: '🔰', at: 62,  hp: 10,  speed: 2.15, scale: .68, r: .38, loss: 2, xp: 4, color: 0x3e7fe8, shield: 16 },
  spitter: { name: '噴吐怪', icon: '🤢', at: 76,  hp: 11,  speed: 2.3,  scale: .66, r: .36, loss: 2, xp: 4, color: 0x7bc62e },
  bomber:  { name: '自爆怪', icon: '💣', at: 90,  hp: 7,  speed: 4.3,  scale: .58, r: .34, loss: 7, xp: 4, color: 0x333a45 },
  healer:  { name: '治療怪', icon: '💚', at: 104, hp: 14,  speed: 1.95, scale: .64, r: .36, loss: 2, xp: 6, color: 0xff6b9d },
  mini:    { name: '小分裂體', icon: '🫧', at: 1e9, hp: 4,   speed: 4.4,  scale: .38, r: .22, loss: 1, xp: 1, color: 0x63e6c8 },
});
/** Spawn pressure over time: interval shrinks, batches and HP grow. */
export const pressureAt = t => ({
  interval: Math.max(.3, 1.45 - t * .009),
  batch: 2 + Math.floor(t / 15),
  hpMult: 1 + t / 78,
  speedMult: 1 + t / 190,
});
const GATE_PAIRS = [
  [{ op: 'add', value: 10 }, { op: 'add', value: -8 }],
  [{ op: 'add', value: 14 }, { op: 'div', value: 2 }],
  [{ op: 'mul', value: 2 }, { op: 'add', value: -12 }],
  [{ op: 'add', value: 20 }, { op: 'add', value: -15 }],
  [{ op: 'mul', value: 2 }, { op: 'add', value: 8 }],
];

/** Weapon upgrades offered on level-up; stackable, applied to sim.weapon. */
export const UPGRADES = Object.freeze([
  { id: 'rate',    icon: '🔥', name: '射速提升', text: '射速 +35%', apply: w => { w.rate *= 1.35; } },
  { id: 'damage',  icon: '💥', name: '傷害提升', text: '子彈傷害 +1', apply: w => { w.damage += 1; } },
  { id: 'lanes',   icon: '🎯', name: '多重射擊', text: '彈道 +1', max: 4, apply: w => { w.lanes += 1; } },
  { id: 'pierce',  icon: '➶', name: '穿透彈', text: '子彈穿透 +1 個敵人', max: 3, apply: w => { w.pierce += 1; } },
  { id: 'blast',   icon: '🧨', name: '爆炸彈', text: '命中範圍爆炸', max: 3, apply: w => { w.blast += 1; } },
  { id: 'frost',   icon: '❄️', name: '冰凍彈', text: '命中減速敵人', max: 3, apply: w => { w.frost += 1; } },
  { id: 'chain',   icon: '⚡', name: '閃電鏈', text: '命中跳電附近敵人', max: 3, apply: w => { w.chain += 1; } },
  { id: 'reinforce', icon: '🪖', name: '士兵增援', text: '士兵 +12', apply: (w, sim) => { sim.people = Math.min(999, sim.people + 12); sim.lastGainAt = sim.time; } },
  { id: 'boots',   icon: '👟', name: '移動速度', text: '左右移動更快', max: 3, apply: w => { w.move *= 1.3; } },
]);
export const xpForLevel = level => 12 + level * 12;

/**
 * The defence itself. Coordinates: x sideways (−half..half), z = distance ahead of the squad
 * (0 at the squad, depth at spawn). step(dt) moves everything; steering is targetX.
 * Events are left in sim.events for the drawing to use.
 */
export function createGatesSim({ seed = 1, people = TRACK.start } = {}) {
  const rand = rngOf(seed);
  const sim = {
    people, x: 0, targetX: 0, vx: 0, time: 0, state: 'running',
    bullets: [], enemies: [], gates: [], spits: [], boss: null, events: [],
    kills: 0, shots: 0, score: 0, fireAcc: 0, spawnAcc: 0, gateAt: 10, gateIndex: 0,
    shake: 0, flash: 0, lastGainAt: -9, message: '', messageAt: -9,
    level: 1, xp: 0, pendingUpgrades: 0, announced: new Set(), bossSpawned: false, loseReason: '', danger: 99, warnedAt: -9,
    weapon: { rate: 1, damage: 1, lanes: 1, pierce: 0, blast: 0, frost: 0, chain: 0, move: 1, taken: {} },
  };
  let nextId = 1;
  const say = text => { sim.message = text; sim.messageAt = sim.time; };
  const formationHalf = () => Math.min(1.25, .42 + Math.sqrt(Math.max(1, sim.people)) * .075);
  sim.formationHalf = formationHalf;
  const hurt = (loss, x) => {
    if (loss <= 0 || sim.state !== 'running') return;
    sim.people -= loss; sim.shake = Math.min(1, .35 + loss * .05); sim.flash = 1;
    sim.events.push({ type: 'hurt', loss, x });
    say(`💥 損失 ${loss} 人！剩 ${Math.max(0, sim.people)} 人`);
    if (sim.people <= 0) { sim.people = 0; sim.state = 'lost'; sim.loseReason = 'people'; sim.events.push({ type: 'lost' }); }
  };
  sim.hurt = hurt;
  function spawn(type, x, z) {
    const d = ENEMY_TYPES[type], p = pressureAt(sim.time);
    const hp = Math.round(d.hp * p.hpMult * (.9 + rand() * .25));
    const e = {
      id: nextId++, type, x: x ?? (rand() * 2 - 1) * 2.05, baseX: 0, z: z ?? TRACK.depth + rand() * 3,
      hp, maxHp: hp, speed: d.speed * p.speedMult * (.88 + rand() * .3), scale: d.scale, r: d.r,
      loss: d.loss, xp: d.xp, flash: 0, wob: rand() * 6.28, slowUntil: 0, shieldHp: 0, shieldMax: 0,
      lastHitAt: -9, spitAt: 0, healAt: 0, lastBullet: 0,
    };
    e.baseX = e.x;
    if (d.shield) { e.shieldMax = Math.round(d.shield * p.hpMult); e.shieldHp = e.shieldMax; }
    sim.enemies.push(e);
    return e;
  }
  sim.spawn = spawn;
  function gainXp(n) {
    sim.xp += n;
    while (sim.xp >= xpForLevel(sim.level)) {
      sim.xp -= xpForLevel(sim.level); sim.level++; sim.pendingUpgrades++;
      sim.events.push({ type: 'levelup', level: sim.level });
      say(`⬆️ 升級！Lv.${sim.level} 選擇武器強化`);
    }
  }
  function killEnemy(e, byBullet = true) {
    if (e.hp > 0) return;
    sim.kills++; sim.score += e.xp * 10;
    sim.events.push({ type: 'boom', x: e.x, z: e.z, big: e.type === 'tank' || e.type === 'splitter', kind: e.type });
    if (byBullet) gainXp(e.xp);
    if (e.type === 'splitter') for (const s of [-1, 1]) spawn('mini', clamp(e.x + s * .45, -2.1, 2.1), e.z + .3);
  }
  function damageEnemy(e, dmg, bullet) {
    if (e.hp <= 0) return;
    e.flash = 1; e.lastHitAt = sim.time;
    if (e.shieldHp > 0) {
      e.shieldHp -= dmg;
      sim.events.push({ type: 'shieldHit', x: e.x, z: e.z });
      if (e.shieldHp <= 0) { e.shieldHp = 0; sim.events.push({ type: 'shieldBreak', x: e.x, z: e.z }); }
      return;
    }
    e.hp -= dmg;
    e.z += e.type === 'tank' ? .015 : .055; // big bullets shove them back a step
    if (sim.weapon.frost) e.slowUntil = sim.time + 1.3;
    sim.events.push({ type: e.hp <= 0 ? 'boom' : 'spark', x: e.x, z: e.z, big: e.hp <= 0, kind: e.type });
    if (sim.weapon.blast && bullet) {
      const radius = .55 + sim.weapon.blast * .4;
      sim.events.push({ type: 'blast', x: e.x, z: e.z, radius });
      for (const o of sim.enemies) {
        if (o === e || o.hp <= 0 || o.shieldHp > 0) continue;
        if (Math.hypot(o.x - e.x, o.z - e.z) < radius) { o.hp -= Math.max(1, Math.round(dmg * .6)); o.flash = 1; if (o.hp <= 0) killEnemy(o); }
      }
    }
    if (sim.weapon.chain && bullet) {
      let from = e, left = sim.weapon.chain;
      const hit = new Set([e.id]);
      while (left-- > 0) {
        let best = null, bd = 2.6;
        for (const o of sim.enemies) {
          if (o.hp <= 0 || hit.has(o.id)) continue;
          const d = Math.hypot(o.x - from.x, o.z - from.z);
          if (d < bd) { bd = d; best = o; }
        }
        if (!best) break;
        hit.add(best.id);
        sim.events.push({ type: 'chain', x1: from.x, z1: from.z, x2: best.x, z2: best.z });
        if (best.shieldHp > 0) best.shieldHp = Math.max(0, best.shieldHp - dmg);
        else { best.hp -= Math.max(1, Math.round(dmg * .7)); best.flash = 1; if (best.hp <= 0) killEnemy(best); }
        from = best;
      }
    }
    if (e.hp <= 0) killEnemy(e);
  }
  sim.damageEnemy = damageEnemy;
  function spawnWave() {
    const p = pressureAt(sim.time);
    const kinds = Object.entries(ENEMY_TYPES).filter(([k, d]) => k !== 'mini' && sim.time >= d.at);
    for (let i = 0; i < p.batch; i++) {
      if (sim.enemies.length >= 140) break;
      let roll = rand(), type = 'normal';
      const weights = kinds.map(([k]) => k === 'normal' ? 34 : k === 'fast' ? 20 : k === 'tank' ? 5 : k === 'healer' ? 4 : 9);
      const total = weights.reduce((a, b) => a + b, 0);
      roll *= total;
      for (let j = 0; j < kinds.length; j++) { roll -= weights[j]; if (roll <= 0) { type = kinds[j][0]; break; } }
      spawn(type);
    }
  }
  function spawnGatePair() {
    const pair = GATE_PAIRS[sim.gateIndex % GATE_PAIRS.length]; sim.gateIndex++;
    const flip = rand() < .5;
    pair.forEach((g, j) => {
      const gate = { ...g, bonus: 0, hits: 0, z: TRACK.depth, side: (j === 0) === flip ? -1 : 1, passed: false };
      gate.text = gateLabel(gate); gate.kind = gateGood(gate);
      sim.gates.push(gate);
    });
    say('🚪 數字門來了！站到想要的那一邊');
  }
  function spawnBoss() {
    sim.bossSpawned = true;
    const hp = 2600 + sim.people * 8;
    sim.boss = { x: 0, z: TRACK.depth + 4, hp, maxHp: hp, r: 1.55, scale: 2.6, flash: 0, spitAt: 0, chargeAt: sim.time + 6, lastBullet: 0 };
    say('👹 巨型敵人來了！集中火力！');
    sim.events.push({ type: 'boss', x: 0, z: TRACK.depth });
  }
  sim.step = dt => {
    if (sim.state !== 'running' || !(dt > 0)) return sim;
    dt = Math.min(dt, .05); sim.time += dt;
    sim.shake = Math.max(0, sim.shake - dt * 2.2); sim.flash = Math.max(0, sim.flash - dt * 2.6);
    sim.targetX = clamp(sim.targetX, -TRACK.half, TRACK.half);
    const want = clamp((sim.targetX - sim.x) * 7, -7.5, 7.5) * sim.weapon.move;
    sim.vx += (want - sim.vx) * Math.min(1, dt * 11);
    sim.x = clamp(sim.x + sim.vx * dt, -TRACK.half, TRACK.half);
    for (const [k, d] of Object.entries(ENEMY_TYPES)) {
      if (k !== 'mini' && sim.time >= d.at && !sim.announced.has(k)) {
        sim.announced.add(k);
        if (sim.time > 2) say(`${d.icon} 新敵人：${d.name}！`);
      }
    }
    sim.spawnAcc += dt;
    const interval = pressureAt(sim.time).interval * (sim.bossSpawned ? 2.6 : 1);
    while (sim.spawnAcc >= interval) { sim.spawnAcc -= interval; spawnWave(); }
    if (sim.time >= sim.gateAt && !sim.bossSpawned) { spawnGatePair(); sim.gateAt = sim.time + 26; }
    if (!sim.bossSpawned && sim.time >= TRACK.bossAt) spawnBoss();
    const w = sim.weapon;
    sim.fireAcc += dt * Math.min(27, 11 + sim.people * .18) * w.rate;
    while (sim.fireAcc >= 1 && sim.bullets.length < 300) {
      sim.fireAcc -= 1;
      for (let lane = 0; lane < w.lanes; lane++) {
        sim.shots++;
        const spread = Math.min(1.15, .16 + Math.sqrt(sim.people) * .13);
        const off = w.lanes === 1 ? (rand() * 2 - 1) * spread
          : (lane / (w.lanes - 1) - .5) * 2 * spread + (rand() * 2 - 1) * .12;
        sim.bullets.push({ id: nextId++, x: clamp(sim.x + off, -2.5, 2.5), z: .7, pierce: w.pierce, dead: false });
      }
      sim.events.push({ type: 'muzzle', x: sim.x });
    }
    if (sim.fireAcc > 3) sim.fireAcc = 3;
    for (const b of sim.bullets) {
      const was = b.z; b.z += BULLET.speed * dt;
      // Big orbs bend a little toward the nearest enemy ahead: fast foes can still be hit.
      let aim = null, aimD = 1.7;
      for (const e of sim.enemies) {
        if (e.hp <= 0 || e.z < b.z - 1) continue;
        const d = Math.abs(e.x - b.x) + Math.max(0, e.z - b.z) * .04;
        if (d < aimD) { aimD = d; aim = e; }
      }
      if (aim) b.x += clamp((aim.x - b.x) * dt * 7, -dt * 6, dt * 6);
      if (b.z > TRACK.depth + 6) { b.dead = true; continue; }
      const foe = sim.enemies.find(e => e.hp > 0 && e.lastBullet !== b.id
        && Math.abs(e.z - b.z) < .7 && Math.abs(e.x - b.x) < e.r + BULLET.hitPad);
      if (foe) {
        foe.lastBullet = b.id;
        damageEnemy(foe, w.damage + Math.floor(sim.people / 45), b);
        if (b.pierce > 0) b.pierce--; else b.dead = true;
        continue;
      }
      const gate = b.id % 5 === 0 ? sim.gates.find(g => !g.passed && was < g.z && b.z >= g.z && Math.abs(b.x - g.side * TRACK.gateX) < 1.05) : null; // only some orbs strike the gate; the rest fly through to the enemy
      if (gate) {
        b.dead = true;
        if (improveGate(gate)) { gate.text = gateLabel(gate); gate.kind = gateGood(gate); sim.events.push({ type: 'gateUp', x: gate.side * TRACK.gateX, z: gate.z, label: gateLabel(gate) }); }
        else sim.events.push({ type: 'spark', x: b.x, z: gate.z });
        continue;
      }
      const boss = sim.boss;
      if (boss && boss.hp > 0 && boss.lastBullet !== b.id && Math.abs(boss.z - b.z) < 1.1 && Math.abs(boss.x - b.x) < boss.r) {
        boss.lastBullet = b.id; boss.hp -= w.damage + Math.floor(sim.people / 45); boss.flash = 1;
        sim.events.push({ type: 'spark', x: b.x, z: boss.z, big: sim.shots % 7 === 0 });
        if (w.blast) sim.events.push({ type: 'blast', x: b.x, z: boss.z, radius: .8 + w.blast * .4 });
        if (b.pierce > 0) b.pierce--; else b.dead = true;
        if (boss.hp <= 0) {
          sim.state = 'won'; sim.shake = .8; sim.score += 1000;
          sim.events.push({ type: 'boom', x: boss.x, z: boss.z, big: true, kind: 'boss' }, { type: 'won' });
          say('🎉 巨型敵人倒下了！');
        }
      }
    }
    sim.bullets = sim.bullets.filter(b => !b.dead);
    for (const gate of sim.gates) {
      if (gate.passed) continue;
      gate.z -= 3.4 * dt;
      if (gate.z > .4) continue;
      gate.passed = true;
      if ((sim.x < 0 ? -1 : 1) !== gate.side) continue;
      const before = sim.people;
      sim.people = clamp(gateMath(gate, before), 0, 120);
      const delta = sim.people - before;
      if (delta > 0) sim.lastGainAt = sim.time;
      sim.events.push({ type: 'gate', x: gate.side * TRACK.gateX, z: 0, label: gateLabel(gate), delta, good: delta >= 0 });
      say(delta >= 0 ? `✨ ${gateLabel(gate)}！人數 ${before} → ${sim.people}` : `💔 ${gateLabel(gate)}！人數 ${before} → ${sim.people}`);
      if (sim.people <= 0) { sim.state = 'lost'; sim.loseReason = 'people'; sim.events.push({ type: 'lost' }); }
    }
    sim.gates = sim.gates.filter(g => !g.passed);
    for (const e of sim.enemies) {
      if (e.hp <= 0) continue;
      e.flash = Math.max(0, e.flash - dt * 7);
      const slowed = sim.time < e.slowUntil ? .32 : 1;
      if (e.type === 'zigzag') e.x = clamp(e.baseX + Math.sin(sim.time * 2.6 + e.wob) * .85, -2.3, 2.3);
      if (e.type === 'shield' && e.shieldHp < e.shieldMax && sim.time - e.lastHitAt > 4) e.shieldHp = Math.min(e.shieldMax, e.shieldHp + dt * 6);
      if (e.type === 'healer' && sim.time >= e.healAt) {
        e.healAt = sim.time + 1;
        for (const o of sim.enemies) if (o !== e && o.hp > 0 && o.hp < o.maxHp && Math.hypot(o.x - e.x, o.z - e.z) < 2.6) {
          o.hp = Math.min(o.maxHp, o.hp + 4);
          sim.events.push({ type: 'heal', x: o.x, z: o.z });
        }
      }
      if (e.type === 'spitter' && e.z <= 9.5) {
        if (sim.time >= e.spitAt) {
          e.spitAt = sim.time + 2.4;
          sim.spits.push({ x: e.x, z: e.z, vx: clamp((sim.x - e.x) / 1.6, -1.6, 1.6), vz: -6.2 });
          sim.events.push({ type: 'spit', x: e.x, z: e.z });
        }
      } else if (e.type === 'bomber' && e.z < 2.1) {
        e.hp = 0;
        sim.events.push({ type: 'boom', x: e.x, z: e.z, big: true, kind: 'bomber' });
        if (Math.abs(e.x - sim.x) < formationHalf() + .8) hurt(e.loss, e.x);
        else say('💨 自爆怪炸空了！');
      } else {
        e.z -= e.speed * slowed * dt;
        if (e.type !== 'zigzag') e.baseX = e.x;
      }
      // The defence line is absolute: any enemy body crossing it ends the game at once,
      // however many soldiers are left. (Spitters hold their range; bombers blow up first.)
      if (e.hp > 0 && e.z <= TRACK.lineZ) {
        sim.state = 'lost'; sim.loseReason = 'breach'; sim.shake = 1; sim.flash = 1;
        sim.events.push({ type: 'breach', x: e.x, z: 0, kind: e.type }, { type: 'lost' });
        say('🚨 敵人突破防線！');
      }
    }
    sim.enemies = sim.enemies.filter(e => e.hp > 0);
    sim.danger = sim.enemies.reduce((m, e) => Math.min(m, e.z), sim.boss?.hp > 0 ? sim.boss.z : 99);
    if (sim.state === 'running' && sim.danger < 6 && sim.time - sim.warnedAt > 2.5) {
      sim.warnedAt = sim.time; say('⚠️ 敵人快到防線了！別讓牠走到底！');
    }
    for (const s of sim.spits) {
      s.x += s.vx * dt; s.z += s.vz * dt;
      if (s.z <= .5 && Math.abs(s.x - sim.x) < formationHalf() * .8) { s.dead = true; hurt(3, s.x); }
      if (s.z < -1) s.dead = true;
    }
    sim.spits = sim.spits.filter(s => !s.dead);
    const boss = sim.boss;
    if (boss && boss.hp > 0) {
      boss.flash = Math.max(0, boss.flash - dt * 7);
      if (boss.z > 13) boss.z -= 2.2 * dt;
      else {
        boss.x = Math.sin(sim.time * .5) * 1.3;
        if (sim.time >= boss.spitAt) {
          boss.spitAt = sim.time + 1.7;
          for (const off of [-1, 0, 1]) sim.spits.push({ x: boss.x + off * .8, z: boss.z, vx: clamp((sim.x - boss.x) / 1.8, -1.6, 1.6) + off * .5, vz: -6.6 });
        }
        boss.z -= .16 * dt; // it keeps coming: kill it before it reaches the line
        if (boss.z <= TRACK.lineZ + 1) {
          sim.state = 'lost'; sim.loseReason = 'breach'; sim.shake = 1; sim.flash = 1;
          sim.events.push({ type: 'breach', x: boss.x, z: 0, kind: 'boss' }, { type: 'lost' });
          say('🚨 巨型敵人突破防線！');
        }
        if (sim.time >= boss.chargeAt) {
          boss.chargeAt = sim.time + 6;
          sim.events.push({ type: 'charge', x: boss.x, z: boss.z });
          if (Math.abs(boss.x - sim.x) < 1.6) hurt(16, boss.x); else say('💨 躲開了巨敵的衝撞！');
        }
      }
    }
    return sim;
  };
  sim.upgradeChoices = () => {
    const pool = UPGRADES.filter(u => !u.max || (sim.weapon.taken[u.id] || 0) < u.max);
    const picks = [];
    const copy = [...pool];
    while (picks.length < 3 && copy.length) picks.push(copy.splice(Math.floor(rand() * copy.length), 1)[0]);
    return picks;
  };
  sim.applyUpgrade = upgrade => {
    sim.weapon.taken[upgrade.id] = (sim.weapon.taken[upgrade.id] || 0) + 1;
    upgrade.apply(sim.weapon, sim);
    sim.events.push({ type: 'upgrade', x: sim.x, z: 0, label: `${upgrade.icon}${upgrade.name}` });
    say(`${upgrade.icon} ${upgrade.name}！${upgrade.text}`);
  };
  sim.auto = () => {
    const gate = sim.gates.filter(g => g.z < 12).sort((a, b) => a.z - b.z);
    if (gate.length) {
      const pair = gate.filter(g => Math.abs(g.z - gate[0].z) < .1);
      const best = pair.sort((a, b) => gateMath(b, sim.people) - gateMath(a, sim.people))[0];
      sim.targetX = best.side * TRACK.gateX;
      return sim;
    }
    let bestX = sim.x, bestScore = -1e9;
    for (let cx = -2; cx <= 2.01; cx += .4) {
      let score = -Math.abs(cx - sim.x) * .6;
      for (const e of sim.enemies) {
        const dz = Math.max(0, 16 - e.z);
        score += Math.max(0, 1.5 - Math.abs(e.x - cx)) * (1 + dz * .3) * (e.type === 'healer' ? 2 : e.type === 'bomber' ? 1.8 : 1);
        if (e.z < 7) score += Math.max(0, 1.6 - Math.abs(e.x - cx)) * (7 - e.z) * 1.6; // nearest to the line first
      }
      for (const s of sim.spits) if (s.z < 6 && Math.abs(s.x - cx) < .9) score -= 8;
      if (sim.boss && sim.boss.hp > 0) score += Math.max(0, 1.8 - Math.abs(sim.boss.x - cx)) * 2.4;
      if (score > bestScore) { bestScore = score; bestX = cx; }
    }
    sim.targetX = clamp(bestX, -TRACK.half, TRACK.half);
    return sim;
  };
  return sim;
}

export function createGatesGame({ lesson = () => {}, seed = 1, tour = false } = {}) {
  let sim = createGatesSim({ seed }), phase = 'ready', taught = false, speed = tour ? 2.2 : 1;
  let endedAt = null, clock = 0, choices = [];
  const start = people => { sim = createGatesSim({ seed, people }); phase = 'running'; endedAt = null; choices = []; };
  if (tour) start(TRACK.start);
  const game = {
    get sim() { return sim; }, get phase() { return phase; }, get taught() { return taught; },
    get ended() { return phase === 'won' || phase === 'lost'; },
    get endedFor() { return endedAt == null ? null : clock - endedAt; },
    choose(i) {
      if (phase === 'ready') {
        if (i === 0 && !taught) { phase = 'lesson'; lesson(); return true; }
        start(TRACK.start); return true;
      }
      if (phase === 'upgrade') {
        const upgrade = choices[i];
        if (!upgrade) return false;
        sim.applyUpgrade(upgrade);
        sim.pendingUpgrades--;
        if (sim.pendingUpgrades > 0) choices = sim.upgradeChoices();
        else { choices = []; phase = 'running'; }
        return true;
      }
      return false;
    },
    backFromLesson() { taught = true; start(TRACK.start * 2); sim.message = '🧘 瑜伽做完，人數翻倍！20 人火力守住防線！'; sim.messageAt = 0; },
    drag(dx, width) { if (phase === 'running' && width > 0) sim.targetX = clamp(sim.targetX + dx / width * 6.4, -TRACK.half, TRACK.half); },
    key(dir) { if (phase === 'running') sim.targetX = clamp(sim.targetX + dir * .55, -TRACK.half, TRACK.half); },
    hurry() { speed = speed > 1 ? 1 : 2; return speed; },
    step(dt) {
      clock += dt;
      if (phase === 'upgrade') { if (tour) game.choose(0); return; }
      if (phase !== 'running') return;
      if (tour) sim.auto();
      let left = dt * speed;
      while (left > 0 && sim.state === 'running' && sim.pendingUpgrades === 0) {
        const h = Math.min(left, 1 / 60); sim.step(h); left -= h;
      }
      if (sim.state === 'running' && sim.pendingUpgrades > 0) { phase = 'upgrade'; choices = sim.upgradeChoices(); }
      if (sim.state !== 'running' && endedAt == null) { phase = sim.state; endedAt = clock; }
    },
    view() {
      const w = sim.weapon;
      const build = UPGRADES.filter(u => w.taken[u.id]).map(u => `${u.icon}${w.taken[u.id] > 1 ? `×${w.taken[u.id]}` : ''}`).join(' ');
      const meters = [
        { id: 'people', name: '人數', value: sim.people, max: 300 },
        { id: 'xp', name: `Lv.${sim.level}`, value: sim.xp, max: xpForLevel(sim.level) },
        { id: 'boss', name: sim.boss ? '巨敵' : '擊倒', value: sim.boss ? Math.max(0, Math.round(sim.boss.hp)) : sim.kills, max: sim.boss ? sim.boss.maxHp : 300 },
      ];
      if (phase === 'ready') return { acting: false, ended: false, step: 0, steps: 1, meters, badges: [],
        ask: '敵人跑得很快，會一直衝過來！左右滑動移動 Luna，自動射擊，升級選武器，穿數字門增減人數。任何敵人走到底突破防線就直接輸！先做瑜伽，人數翻倍！',
        options: [
          { index: 0, text: '🧘 先做瑜伽（人數×2）', lesson: true },
          { index: 1, text: '🪖 直接開始（10 人）' },
        ] };
      if (phase === 'lesson') return { acting: true, meters, badges: [] };
      if (phase === 'upgrade') return { acting: false, ended: false, step: sim.level, steps: sim.level, meters, badges: [],
        ask: `⬆️ 升級 Lv.${sim.level}！選一個武器強化（目前：${build || '基本步槍'}）`,
        options: choices.map((u, i) => ({ index: i, text: `${u.icon} ${u.name}：${u.text}` })) };
      if (game.ended) {
        const won = phase === 'won';
        return { acting: false, ended: true, meters, badges: [], seen: won ? 1 : 0, of: 2,
          title: won ? (sim.people >= 60 ? '👑 數字門女王' : '🎉 防線守住了') : sim.loseReason === 'breach' ? '🚨 敵人突破防線' : '💀 全軍覆沒',
          ask: won ? `巨型敵人倒下！${sim.people} 名士兵存活，擊倒 ${sim.kills} 個敵人，武器 Lv.${sim.level}。`
            : sim.loseReason === 'breach'
              ? `敵人走到底突破了防線！撐了 ${Math.round(sim.time)} 秒、擊倒 ${sim.kills} 個敵人、剩 ${sim.people} 人也沒用。再玩一次，先做瑜伽、優先打最前面的敵人吧。`
              : `人數歸零，撐了 ${Math.round(sim.time)} 秒、擊倒 ${sim.kills} 個敵人。再玩一次，先做瑜伽吧。`,
          points: sim.score + sim.people * 2, options: [] };
      }
      const remain = Math.max(0, Math.round(TRACK.bossAt - sim.time));
      return { acting: false, ended: false, step: Math.min(9, 1 + Math.floor(sim.time / 16)), steps: 9, meters, badges: [],
        ask: `👥 ${sim.people} 人 · ⚔️ 擊倒 ${sim.kills} · Lv.${sim.level} ${build}${sim.boss ? ` · 👹 巨敵 HP ${Math.max(0, Math.round(sim.boss.hp))}` : ` · 巨敵 ${remain} 秒後`}`,
        options: [] };
    },
  };
  return game;
}

const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], L = 'Left', R = 'Right';
const arm = (s, up, fwd, bend, twist = 46) => {
  const g = s === L ? 1 : -1, a = Math.min(60, twist);
  return { [s + 'Arm']: [[X, -a], [Z, g * up], [Y, -g * fwd]], [s + 'ForeArm']: [[X, -(twist - a) * .6], [Y, -g * bend]], [s + 'Hand']: [[X, -(twist - a) * .4]] };
};
const leg = (s, fwd, knee, out = 5) => {
  const g = s === L ? 1 : -1;
  return { [s + 'UpLeg']: [[X, -fwd], [Z, g * out]], [s + 'Leg']: [[X, knee]], [s + 'Foot']: [[X, Math.max(-35, Math.min(35, fwd - knee))]] };
};
const AIM = { ...arm(L, -14, 74, 22), ...arm(R, -26, 64, 54), Spine: [[Y, 9], [X, 6]] };
const poses = {
  aim: { ...AIM, ...leg(L, 6, 8), ...leg(R, -8, 14) },
  aimL: { ...AIM, ...leg(L, 10, 16, 12), ...leg(R, -4, 8, 2), Spine: [[Y, 20], [X, 6]] },
  aimR: { ...AIM, ...leg(R, 10, 16, 12), ...leg(L, -4, 8, 2), Spine: [[Y, -2], [X, 6]] },
  cheer: { ...leg(L, 4, 6, 14), ...leg(R, 4, 6, 14), ...arm(L, 86, 12, 18), ...arm(R, 86, 12, 18), Spine: [[X, -6]] },
  sad: { ...leg(L, 2, 4), ...leg(R, 7, 14), ...arm(L, -54, 20, 66, 62), ...arm(R, -54, 20, 60, 62), Spine: [[X, 14]], Spine1: [[X, 9]] },
};

let current = null;
export const gatesLive = {
  create(options) { current = createGatesGame(options); return current; },
  get current() { return current; },
};

export default {
  id: 'gates', venue: 'gates', name: '數字門大作戰', interactive: true, live: gatesLive,
  seconds: 30, assets: Object.freeze({ audio: 'gates' }), music: Object.freeze({ mood: 'exciting' }), says: Object.freeze([]),
  async build({ rig }) {
    const Q = rig.compile({ ...POSES, ...poses });
    let last = null;
    return {
      live: true,
      frame(second, aspect) {
        const game = current || gatesLive.create({});
        const dt = last == null ? 0 : clamp(second - last, 0, .05); last = second;
        game.step(dt);
        const sim = game.sim, running = game.phase === 'running' || game.phase === 'upgrade', t = sim.time;
        let a = 'aim', yaw = 180, bob = 0;
        if (running) { a = sim.vx < -.8 ? 'aimL' : sim.vx > .8 ? 'aimR' : 'aim'; yaw = 180 - sim.vx * 3; bob = Math.abs(Math.sin(t * 7)) * .025; }
        if (game.phase === 'won') { a = 'cheer'; yaw = 0; bob = Math.abs(Math.sin(second * 5)) * .12; }
        if (game.phase === 'lost') { a = 'sad'; yaw = 12; }
        if (game.phase === 'ready') { a = 'aim'; yaw = 180 + Math.sin(second * .8) * 10; }
        rig.stand(Q, a, a, 0, sim.x, .55, yaw); rig.lift(bob);
        const sh = sim.shake * .07, sx = Math.sin(second * 61) * sh, sy = Math.cos(second * 53) * sh;
        const camera = { pos: [sx, 5.4 + sy, 9.2], look: [0, .7, -7], fov: aspect < 1 ? 60 : 48 };
        const fresh = t - sim.messageAt < 2.6 ? sim.message : '';
        const banner = running ? `👥 ${sim.people} 人 · Lv.${sim.level}` : game.phase === 'won' ? '🎉 勝利！' : game.phase === 'lost' ? (sim.loseReason === 'breach' ? '🚨 突破防線！' : '💀 全軍覆沒') : '數字門大作戰';
        const caption = fresh || (game.phase === 'upgrade' ? '⬆️ 選一個武器強化！'
          : running ? (sim.boss ? `👹 巨敵 HP ${Math.max(0, Math.round(sim.boss.hp))}，躲開毒液和衝撞！` : '左右滑動移動 Luna，別讓敵人走到底！')
          : '先做瑜伽人數翻倍，或直接開始');
        return { camera, caption, banner, venue: { t: second, has: () => false, meter: () => 0, sim, phase: game.phase } };
      },
      dispose() {},
    };
  },
};
