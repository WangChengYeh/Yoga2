import test from 'node:test';
import assert from 'node:assert/strict';
import { TEMPOS, HITS, danceTime, danceHits } from '../src/devices/sound-out/dance-time.js';
import { CHEERS, cheerScore } from '../src/devices/sound-out/cheer.js';
import { danceAt, moveAt, MANNERS } from '../src/coach/roam/dance/choreo.js';
import { MOVES } from '../src/coach/roam/dance/moves.js';
import { DANCES, LIMITS } from '../src/coach/talk/coach-tools.js';

// docs/DANCE.md: her dances and their music are written on one plan (dance-time.js). These run the real choreography, every dance, every coach.
const STYLES = Object.keys(TEMPOS), WHO = Object.keys(MANNERS), LENGTHS = [2, 3, 5, 8, 10, 13, 20, 30], DEG = 180 / Math.PI;

test('issue 227: every dance that can be asked for has a plan, moves and music', () => {
  assert.deepEqual([...STYLES].sort(), [...DANCES].sort()); assert.deepEqual(Object.keys(CHEERS).sort(), [...DANCES].sort());
  for (const style of STYLES) {
    const names = [...new Set(TEMPOS[style].moves.map(m => m.replace('~', '')))]; assert.ok(names.length >= 6, `${style}: at least six different moves`);
    for (const name of [...names, 'fill', 'end']) { assert.ok(MOVES[style][name], `${style} ${name}`); assert.ok(HITS[style][name], `${style} ${name}: what is heard with it`); }
  }
});

test('issue 227: a dance is whole at any length: counts of four, an ending on the last beats, the beat hardly stretched', () => {
  for (const style of STYLES) for (let seconds = LIMITS.seconds[0]; seconds <= LIMITS.seconds[1]; seconds++) {
    const { parts, beats, beat } = danceTime(style, seconds); assert.ok(Math.abs(beats * beat - seconds) < 1e-9); assert.equal(parts.at(-1).name, 'end'); assert.equal(parts.at(-1).at + parts.at(-1).counts, beats);
    parts.slice(1).forEach((p, i) => assert.equal(p.at, parts[i].at + parts[i].counts, 'one after another'));
    if (seconds > 2) { const off = 60 / beat / TEMPOS[style].bpm; assert.ok(off > .86 && off < 1.18, `${style} ${seconds} s at ${Math.round(60 / beat)} BPM`); }
  }
});

test('issue 227: she begins and ends standing at her place, facing as she did', () => {
  for (const style of STYLES) for (const seconds of LENGTHS) for (const who of WHO) for (const t of [0, seconds]) {
    const d = danceAt(style, seconds, t, who), say = `${style} ${seconds} s ${who} at ${t}`; assert.ok(d.on < 1e-9, say); assert.ok(d.hop < 1e-6, say);
    if (t) { assert.ok(Math.abs(Math.sin(d.yaw)) < 1e-3 && Math.cos(d.yaw) > .99, `${say}: ${d.yaw * DEG}°`); for (const [side, x] of [['left', .12], ['right', -.12]]) assert.ok(Math.hypot(d.feet[side].x - x, d.feet[side].z) < .01 && d.feet[side].y < .01, `${say}: ${side} foot home`); }
  }
});

test('issue 227: nothing jumps: from one frame to the next no part goes farther than a body can', () => {
  const FAST = { place: 8 /* leg lengths a second */, turn: 1700 /* degrees */ };
  for (const style of STYLES) for (const who of WHO) { let was = null; const dt = 1 / 60;
    for (let t = 0; t <= 30; t += dt) { const d = danceAt(style, 30, t, who), now = { place: [d.x, d.y, d.z, d.hop, ...['left', 'right'].flatMap(s => [d.feet[s].x, d.feet[s].y, d.feet[s].z])], turn: [d.yaw, ...Object.values(d.pelvis), ...Object.values(d.chest), ...Object.values(d.head), ...['left', 'right'].flatMap(s => [d.feet[s].yaw, d.feet[s].pitch])].map(v => v * DEG) };
      if (was) for (const k of ['place', 'turn']) now[k].forEach((v, i) => { if (Math.abs(v - was[k][i]) / dt < FAST[k]) return; /* the words only when it is wrong: half this test's time went into them */ assert.fail(`${style} ${who} ${k} ${i} at ${t.toFixed(2)} s (${JSON.stringify(moveAt(style, 30, t))}): ${(Math.abs(v - was[k][i]) / dt).toFixed(1)} a second`); }); was = now; } }
});

test('issue 227: weight: a foot moves only when her weight is off it, and her pelvis goes over the foot she stands on', () => {
  for (const style of STYLES) for (const who of WHO) { let was = null; const dt = 1 / 60, wrong = [];
    for (let t = .5; t < 29; t += dt) { const d = danceAt(style, 30, t, who), at = moveAt(style, 30, t); if (was && d.hop < .001 && was.hop < .001) for (const [side, other] of [['left', 'right'], ['right', 'left']]) {
      const f = d.feet[side], g = d.feet[other], moves = Math.hypot(f.x - was.feet[side].x, f.z - was.feet[side].z) / dt > .5 && f.y > .02 && f.y > was.feet[side].y /* on its way up: coming down it takes her weight already */; if (!moves) continue; const mine = Math.hypot(d.x - f.x, d.z - f.z), its = Math.hypot(d.x - g.x, d.z - g.z); if (mine < its - .12) wrong.push(`${at.name} ${at.count.toFixed(2)} ${side}`); } was = d; }
    assert.ok(wrong.length <= 30 * 60 * .02, `${style} ${who}: ${wrong.length} frames: ${wrong.slice(0, 6).join('; ')}`); }
});

// How well a dance keeps the beat, as papers on dance made by programs measure it (beat consistency, DanceFormer 2021): a moving body's beats are the moments its
// speed is least; for every beat of the music the nearest of them is looked for, and how near it is counts 0 to 1.
test('issue 227: her body is on the beat: at every beat of the music some part of her has just arrived', () => {
  for (const style of STYLES) for (const who of WHO) { const seconds = 20, time = danceTime(style, seconds), fps = 60, speed = []; let was = null;
    for (let i = 0; i <= seconds * fps; i++) { const d = danceAt(style, seconds, i / fps, who), v = [d.x, d.z, d.y, d.yaw * .5, d.chest.turn * .4, d.chest.side * .4, d.pelvis.turn * .3, ...['left', 'right'].flatMap(s => [d.feet[s].x, d.feet[s].y, d.feet[s].z])]; if (was) speed.push(v.reduce((sum, x, k) => sum + Math.abs(x - was[k]), 0)); was = v; }
    const smooth = speed.map((_, i) => { const near = speed.slice(Math.max(0, i - 2), i + 3); return near.reduce((a, b) => a + b, 0) / near.length; }), least = smooth.flatMap((v, i) => (i > 1 && i < smooth.length - 2 && v <= smooth[i - 1] && v < smooth[i + 1] ? [i / fps] : []));
    let sum = 0, n = 0; for (let b = 1; b < time.beats - 2; b++, n++) { const off = Math.min(...least.map(t => Math.abs(t - b * time.beat))) / time.beat; sum += Math.exp(-(off ** 2) / (2 * .15 ** 2)); }
    assert.ok(sum / n > .55, `${style} ${who}: ${(sum / n).toFixed(2)}`); }
});

test('issue 227: what is heard is seen: her arms have just come to their place at every clap, snap and chord of a move', () => {
  for (const style of STYLES) for (const part of danceTime(style, 30).parts.filter((p, i, all) => all.findIndex(q => q.name === p.name) === i)) {
    const move = MOVES[style][part.name], there = [...(move.arms || []), ...(move.steps || []), ...(move.hips || []), ...(move.chest || []), ...(move.head || []), ...(move.level || [])].map(k => k[0]);
    for (const [count, sound] of HITS[style][part.name]) assert.ok(there.some(c => Math.abs(c - count) <= .21), `${style} ${part.name}: ${sound} on ${count}, her keys on ${there.join()}`);
    for (const [count, sound] of HITS[style][part.name]) if (sound === 'clap') assert.ok(move.arms.some(([c, l, r]) => c === count && /^clap(High)?$/.test(l) && l === r), `${style} ${part.name}: a clap on ${count} with her hands together`);
  }
});

test('issue 227: the music is as long as the dance, on its beat, with each hit and the last chord on the last pose', () => {
  for (const style of STYLES) for (const seconds of LENGTHS) {
    const time = danceTime(style, seconds), score = cheerScore(style, seconds), end = time.parts.at(-1).at * time.beat; assert.ok(score.length > seconds * 4, `${style} ${seconds} s: ${score.length} notes`);
    score.forEach((n, i) => { assert.ok(n.at >= 0 && n.at < seconds && (!i || n.at >= score[i - 1].at)); if (n.note) assert.ok(n.note > 24 && n.note < 100 && n.length > 0, `${style} ${n.kind} ${n.note}`); });
    for (const { at, sound } of danceHits(style, seconds)) if (sound !== 'stab') assert.ok(score.some(n => n.kind === sound && Math.abs(n.at - at) < 1e-6), `${style}: ${sound} at ${at}`);
    assert.ok(score.filter(n => n.kind === 'stab' && Math.abs(n.at - end) < 1e-6).length >= 3, `${style} ${seconds} s: the last chord`);
  }
  assert.deepEqual(cheerScore('none', 10), []); assert.equal(CHEERS.homerun.turnAt(2), null); assert.ok(CHEERS.homerun.turnAt(10) > 2);
});

test('issue 227: no two dances are the same: their moves, their speed and their band differ', () => {
  const bands = STYLES.map(s => [...new Set(cheerScore(s, 20).map(n => n.kind))].sort().join()); assert.equal(new Set(bands).size, STYLES.length);
  for (const a of STYLES) for (const b of STYLES) if (a < b) { let apart = 0, n = 0; for (let k = 2; k < 18; k += .5, n++) { const p = danceAt(a, 10, danceTime(a, 10).beat * k), q = danceAt(b, 10, danceTime(b, 10).beat * k); apart += Math.hypot(p.x - q.x, p.z - q.z) + Math.abs(p.y - q.y) + Math.hypot(p.feet.left.x - q.feet.left.x, p.feet.left.z - q.feet.left.z) + Math.abs(p.chest.turn - q.chest.turn) + Math.abs(p.yaw - q.yaw); } assert.ok(apart / n > .25, `${a} and ${b}: ${(apart / n).toFixed(2)}`); }
});

test('issue 227: on an upright phone her hands and feet are in the picture while she dances', async () => {
  const { danceShot, PLAY_FOV, BODY, SHOW_MIN_SPAN } = await import('../src/devices/stage-camera/director.js'), { dancer } = await import('./helpers/dance-body.js'), THREE = await import('three');
  const body = await dancer('luna'), camera = new THREE.PerspectiveCamera(PLAY_FOV, 390 / 844, .1, 100), shot = danceShot(0, PLAY_FOV, 390 / 844); camera.position.set(...shot.pos); camera.lookAt(...shot.target); camera.updateMatrixWorld();
  assert.ok(BODY / (2 * shot.distance * Math.tan(PLAY_FOV * Math.PI / 360)) >= SHOW_MIN_SPAN / 2 - 1e-9, 'near enough');
  for (const style of STYLES) { let out = 0, n = 0; body.frames(style, 30, f => { for (const name of ['LeftHand', 'RightHand', 'LeftToeBase', 'RightToeBase', 'Head']) { const p = f.at(name).project(camera); n++; if (Math.abs(p.x) > 1 || Math.abs(p.y) > 1) out++; } }, { fps: 10 }); assert.ok(out / n < .05, `${style}: ${(100 * out / n).toFixed(1)} % out of the picture`); }
});
