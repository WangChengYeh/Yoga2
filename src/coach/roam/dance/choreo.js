// 編舞 (docs/DANCE.md): where every part of her is at one moment of a dance. The dance's plan (devices/sound-out/dance-time.js) says which move is
// on and when the beats fall; a move (moves.js) says on which count what arrives where; this turns the two into one pose for rig.js (dance-pose.js).
//
// What dancing is built on, and where it is done here:
// - the count: a key is [count, where, how long the way there takes], and it is there on the count: the move ends on the beat and rests, it does not begin on it;
// - weight: she steps by the step list alone; her pelvis goes over the foot that takes her weight, and that foot does not move until the other one has it;
// - the groove: a knee bend on every beat under everything (bounce);
// - one part after another: the pelvis is first, the chest a little after, the head last, and an arm goes a little past its place and comes back (SETTLE);
// - parts on their own: pelvis, ribs, shoulders and head each have their keys, from her own front.
import { danceTime } from '../../../devices/sound-out/dance-time.js?v=0.21.40';
import { MOVES } from './moves.js?v=0.21.40';
import { ARMS } from './arms.js?v=0.21.40';

const DEG = Math.PI / 180, clamp01 = v => Math.max(0, Math.min(1, v)), cubic = u => u * u * (3 - 2 * u), smooth = u => u * u * u * (u * (u * 6 - 15) + 10);
const EASE = { hit: u => { const v = 1 - u; return 1 - v * v * v * (1 + 3 * u); }, flow: smooth, even: u => u };
export const HOME = .12, OVER = .74 /* how far her pelvis goes over the foot she stands on, from between the two */, STEP = .5, SETTLE = .08;
// How much of the time between two counts she is on her way: little, and she strikes and holds (三振, 安打); much, and one move runs into the next.
// The bounce under a move that has none of its own.
const PULSE = Object.freeze({ happy: .04, arms: .02, spin: .015, strikeout: .03, hit: .04, homerun: .035, diva: .03, sweet: .045, kpop: .025, hiphop: .05, waack: .035, latin: .02, club: .055, dunhuang: 0, captain: .042, lyrical: 0 });
const FLOW = Object.freeze({ happy: 1.3, arms: 1.1, spin: 1.35, strikeout: 1, hit: 1.1, homerun: 1.15, diva: 1.05, sweet: 1.25, kpop: 1.15, hiphop: .98, waack: 1.3, latin: 1.3, club: .92, dunhuang: .96, captain: .96, lyrical: 1.28 });
// Every number a move can set, and the part of a beat it comes after the count: pelvis -> shoulders -> chest -> head (mocap power-chain overlapping action).
const PARTS = { hips: { x: 0, z: 0, turn: 0, side: 0, tuck: 0 }, chest: { turn: .07, side: .07, fwd: .07, x: .06, z: .06 }, head: { turn: .12, side: .12, nod: .1 }, shrug: { left: .04, right: .04 }, groove: { down: 0, up: 0, twice: 0 }, level: { y: 0 }, face: { deg: 0 } };
const LATE = Object.fromEntries(Object.entries(PARTS).flatMap(([p, ns]) => Object.entries(ns).map(([n, l]) => [`${p}.${n}`, l])));
const SIDEWAYS = new Set(['hips.x', 'hips.turn', 'hips.side', 'chest.turn', 'chest.side', 'chest.x', 'head.turn', 'head.side', 'face.deg']); // the other way round in a mirrored move
const TURNS = new Set(['hips.turn', 'hips.side', 'hips.tuck', 'chest.turn', 'chest.side', 'chest.fwd', 'head.turn', 'head.side', 'head.nod', 'shrug.left', 'shrug.right', 'face.deg']); // written in degrees
const ARM_LEAD = -.02, ARM_LAG = .02, ARM_WRIST = .045, other = s => (s === 'left' ? 'right' : 'left'), round = (x, z, deg) => { const a = deg * DEG; return [x * Math.cos(a) + z * Math.sin(a), z * Math.cos(a) - x * Math.sin(a)]; };

// How each coach dances (the person, 2026-12-26: 阿橘 is 「搞笑的可愛風」): how much the hips, the ribs, the shoulders and the bounce do, and the moves of their own.
export const MANNERS = Object.freeze({
  luna: { hips: 1, chest: 1, shrug: 1, bounce: 1, head: 1, own: 'luna' },
  man: { hips: .6, chest: 1.1, shrug: 1.35, bounce: 1.1, head: .9, own: 'man' },
  orange: { hips: 1.35, chest: .85, shrug: 1, bounce: 1.25, head: 1.2, waddle: 7, own: 'orange' },
});

/** The whole dance written out on its own beats: every key of every part, the steps, the hops. Made once for a dance (kept: SCORES). */
function write(style, time, own) {
  const flow = v => (v < .3 ? v : Math.min(Math.max(.95, v), v * FLOW[style])), keys = {}, steps = [], arms = { left: [], right: [] }, hops = []; let facing = 0;
  for (const [part, names] of Object.entries(PARTS)) for (const name of Object.keys(names)) keys[`${part}.${name}`] = [];
  for (const part of time.parts) {
    const move = MOVES[style][`${part.name}@${own}`] || MOVES[style][part.name], squeeze = part.name === 'end' ? part.counts / 3 : 1, on = count => from + (count > 1 ? 1 + (count - 1) * squeeze : count) /* a short dance's ending is shorter */, from = part.at - 1, flip = part.mirror, side = s => (flip ? other(s) : s), touched = new Set(), here = facing;
    const add = (name, count, value, dur, ease) => { const v = (flip && SIDEWAYS.has(name) ? -value : value) * (TURNS.has(name) ? DEG : 1); keys[name].push({ at: on(count), v: name === 'face.deg' ? here + v : v, dur: flow(dur) * (count > 1 ? squeeze : 1), ease, easeFn: EASE[ease] }); touched.add(`${name}`); };
    for (const group of Object.keys(PARTS)) for (const [count, values, dur = .5, ease = 'hit'] of move[group] || []) for (const [name, value] of Object.entries(values)) add(group === 'shrug' ? `shrug.${side(name)}` : `${group}.${name}`, count, value, dur, ease);
    // What this move does not use comes back to rest as it begins.
    for (const name of Object.keys(keys)) if (!touched.has(name) && name !== 'face.deg') keys[name].push({ at: from + 1, v: name === 'groove.down' && !move.groove ? PULSE[style] : 0, dur: .7, ease: 'flow', easeFn: EASE.flow });
    if (move.face) facing = keys['face.deg'].at(-1).v;
    for (const [count, foot, x, z, o = {}] of move.steps || []) {
      const s = foot === 'L' ? 'left' : 'right', f = (o.face || 0), [px, pz] = round(x, z, f), [ox, oz] = o.about || [0, 0], turned = here + (flip ? -1 : 1) * f * DEG;
      const [wx, wz] = round((flip ? -1 : 1) * (px + ox), pz + oz, here / DEG);
      steps.push({ at: on(count), foot: side(s), x: wx, z: wz, face: turned, yaw: turned + (side(s) === 'left' ? 1 : -1) * (o.out ?? 9) * DEG, dur: (o.dur ?? STEP) * (count > 1 ? squeeze : 1), lift: o.lift ?? .055, air: o.air || 0, pitch: (o.pitch ?? (o.touch ? 28 : o.ball ? 16 : o.heel ? -24 : 0)) * DEG, weight: o.air || o.touch || o.heel ? null : o.both ? 'both' : side(s), swivel: Boolean(o.swivel) });
    }
    for (const [count, l, r, dur = .55, ease = 'hit'] of move.arms || []) for (const [s, name] of [['left', l], ['right', r]]) if (name) arms[side(s)]  .push({ at: on(count), pose: ARMS[name] || unknown(name), dur: (style === 'happy' && name.startsWith('clap') ? dur : flow(dur)) * (count > 1 ? squeeze : 1), ease, easeFn: EASE[ease] });
    for (const [a, b, high] of move.hops || []) hops.push([from + a, from + b, high]);
  }
  steps.sort((a, b) => a.at - b.at || (a.weight === 'both') - (b.weight === 'both')); for (const list of [...Object.values(keys), arms.left, arms.right]) { list.sort((a, b) => a.at - b.at); list.maxDur = list.reduce((m, k) => (k.dur > m ? k.dur : m), 0); }
  // Her pelvis: over the foot that has just taken her weight; both: between them.
  const feet = { left: { x: HOME, z: 0 }, right: { x: -HOME, z: 0 } }, body = [];
  let stands = 0; // 1 her left, -1 her right, 0 both
  const goes = (at, dur, on, from = feet) => { const l = from.left, r = from.right, mx = (l.x + r.x) / 2, mz = (l.z + r.z) / 2, f = on > 0 ? l : r; body.push({ at, dur, x: on ? mx + (f.x - mx) * OVER : mx, z: on ? mz + (f.z - mz) * OVER : mz, on }); stands = on; };
  const jumps = s => hops.some(([a, b]) => s.at > a && s.at - s.dur < b);
  for (const s of steps) {
    const mine = s.foot === 'left' ? 1 : -1;
    // A foot that is to move gives its weight to the other first.
    if (!s.swivel && stands !== -mine && !jumps(s) && !(s.weight === 'both' && s.lift < .035)) goes(s.at - s.dur + .12, .45, -mine);
    if (!s.swivel) feet[s.foot] = { x: s.x, z: s.z };
    if (s.weight && !s.swivel) goes(s.at + .1, Math.min(.75, s.dur + .15), s.weight === 'both' ? 0 : mine);
  }
  body.sort((a, b) => a.at - b.at); body.maxDur = body.reduce((m, k) => (k.dur > m ? k.dur : m), 0);
  const stepsBySide = { left: steps.filter(s => s.foot === 'left'), right: steps.filter(s => s.foot === 'right') };
  stepsBySide.left.maxDur = stepsBySide.left.reduce((m, k) => (k.dur > m ? k.dur : m), 0);
  stepsBySide.right.maxDur = stepsBySide.right.reduce((m, k) => (k.dur > m ? k.dur : m), 0);
  return { keys, steps, stepsBySide, arms, hops, body };
}
const unknown = name => { throw new Error(`no arm pose ${name}`); };
const way = (k, b, late = 0) => clamp01((b - (k.at + late - k.dur)) / k.dur);
function valueAt(list, b, late, start = 0) {
  let v = start; const stop = b - late + list.maxDur;
  for (let i = 0, n = list.length; i < n; i++) {
    const k = list[i]; if (k.at >= stop) break;
    const from = k.at + late - k.dur; if (b <= from) continue;
    const u = (b - from) / k.dur;
    v = u >= 1 ? k.v : v + (k.v - v) * k.easeFn(u);
  }
  return v;
}

// How far (rad) the head is turned back to the front when the body is `far` from it: with it up to the neck's limit, then back to nothing at half a turn.
// The corner at the limit is rounded off below it (SPOT_ROUND to each side), so the turn has no jerk and the neck never goes past NECK.
export const NECK = 1.15; const SPOT_ROUND = .45, SPOT_BACK = NECK / (Math.PI - NECK);
export function spotOf(far) {
  const u = far - (NECK - SPOT_ROUND);
  return u <= 0 ? far : u < 2 * SPOT_ROUND ? far - (1 + SPOT_BACK) * u * u / (4 * SPOT_ROUND) : SPOT_BACK * (Math.PI - far);
}

// How far (rad) a foot may point from where her pelvis faces: out, and in over the other. A hip turns no farther (ChengYeh, 2027-01-01, on the turns, where a
// standing foot stayed as it was put and the thigh was wrung 144 degrees: 「腿跟腰…这个关系式是要对的」). Past it the foot goes round on its ball with her, the heel a
// little up, as a dancer's does; up to HIP_EASE before it nothing changes, and from there on it comes along more and more.
export const HIP_OUT = 60 * DEG, HIP_IN = 38 * DEG; const HIP_EASE = 15 * DEG, PIVOT_UP = 12 * DEG;
const held = (a, most) => (a <= most - HIP_EASE ? a : most - HIP_EASE * Math.exp(-(a - most + HIP_EASE) / HIP_EASE));
/** The foot's way (rad, + to her left) as her hip lets it: side 1 her left, -1 her right; facing: where her pelvis faces. */
export const footYaw = (yaw, facing, side) => { const a = (yaw - facing) * side; return facing + side * (a >= 0 ? held(a, HIP_OUT) : -held(-a, HIP_IN)); };

const SCORES = new Map();
function scoreOf(style, seconds, own) { const key = `${style} ${seconds} ${own}`; let s = SCORES.get(key); if (!s) { const time = danceTime(style, seconds); if (SCORES.size > 12) SCORES.clear(); SCORES.set(key, s = { time, ...write(style, time, own) }); } return s; }

/** The dance `style`, `seconds` long, t seconds after its start, as this coach (luna, man, orange) dances it: the pose for rig.js, with hop (m) and yaw (rad) for her stage. */
export function danceAt(style, seconds, t, coach = 'luna') {
  const manner = MANNERS[coach] || MANNERS.luna, { time, keys, stepsBySide, arms, hops, body } = scoreOf(style, seconds, manner.own), b = Math.max(0, t) / time.beat, of = (name, late = 0) => valueAt(keys[name], b, LATE[name] + late);
  // Feet: each goes where its step says and is there on the count.
  const feet = {}; for (const side of ['left', 'right']) {
    const f = { x: side === 'left' ? HOME : -HOME, z: 0, y: 0, face: 0, yaw: 0, pitch: 0 }, list = stepsBySide[side], stop = b + list.maxDur; let swing = 0;
    for (let i = 0, n = list.length; i < n; i++) { const s = list[i]; if (s.at >= stop) break; const u = way(s, b); if (u <= 0) continue; const e = cubic(u);
      if (!s.swivel) { f.x += (s.x - f.x) * e; f.z += (s.z - f.z) * e; f.face += (s.face - f.face) * e; }
      f.yaw += (s.yaw - f.yaw) * e; f.y += (s.air - f.y) * e; f.pitch += (s.pitch - f.pitch) * e;
      if (u < 1) { if (s.swivel) f.pitch += 14 * DEG * Math.sin(Math.PI * u); else { swing = s.lift * Math.sin(Math.PI * u); f.pitch += (s.air ? .2 : .42) * Math.sin(Math.PI * Math.min(1, u * 1.25)) * (u < .8 ? 1 : 0) * (1 - u); } } }
    f.y += swing; feet[side] = f; }
  // The body over them.
  let x = 0, z = 0, on = 0; const bodyStop = b + body.maxDur; for (let i = 0, n = body.length; i < n; i++) { const k = body[i]; if (k.at >= bodyStop) break; const u = way(k, b); if (u <= 0) continue; const e = smooth(u); x += (k.x - x) * e; z += (k.z - z) * e; on += (k.on - on) * e; }
  const phase = b % 1, dip = .5 + .5 * Math.cos(2 * Math.PI * phase), low = dip ** 1.65, bounce = manner.bounce * (of('groove.down') * low + of('groove.up') * (1 - dip) + of('groove.twice') * (.5 + .5 * Math.cos(4 * Math.PI * phase)));
  let hop = 0, spring = 0; for (const [a, c, high] of hops) { if (b > a && b < c) { const u = (b - a) / (c - a); hop = high * 4 * u * (1 - u); } for (const [at, wide] of [[a - .16, .2], [c + .14, .22]]) spring = Math.max(spring, Math.exp(-(((b - at) / wide) ** 2))); }
  const end = time.beats, edge = Math.min(clamp01(b / .7), clamp01((end - b) / .6)), alive = smooth(edge);
  // Mocap moving-hold & breathing layer: keeps subtle continuous organic life on every hold (zero at t=0 and t=seconds via `alive`).
  const breath = Math.sin(t * 3.1) * alive, drift = Math.sin(t * 1.9 + .7) * alive;
  const yaw = of('face.deg'), m = manner, side = of('hips.side') * m.hips + on * 5.2 * DEG * m.hips, sway = of('hips.x') * m.hips, cos = Math.cos(yaw), sin = Math.sin(yaw), hz = of('hips.z');
  const turn = of('hips.turn') * m.hips + 1.2 * DEG * drift * m.hips; // her pelvis, from her own front
  for (const [side, one] of [['left', 1], ['right', -1]]) { const f = feet[side], asked = f.yaw; f.yaw = footYaw(asked, yaw + turn, one); if (f.pitch >= 0) f.pitch = Math.max(f.pitch, PIVOT_UP * smooth(clamp01(Math.abs(asked - f.yaw) / (30 * DEG)))); }
  const nod = of('head.nod') + 56 * DEG * low * of('groove.down') + .9 * DEG * breath * m.head, waddle = -(m.waddle || 0) * DEG * on; // leaning over the foot he stands on
  // Contra-body S-curve balance: shoulders counter-tilt gently against single-leg weight shift so the torso never leans rigidly.
  const contraChest = -on * 3.8 * DEG * m.chest * alive, contraHead = on * 2.1 * DEG * m.head * alive;
  // In a turn the head stays to the front as long as the neck lets it and is there first again (spotting).
  const off = Math.atan2(Math.sin(-yaw), Math.cos(-yaw)), spot = Math.sign(off) * spotOf(Math.abs(off)) * .9;
  const overOf = (k, lag, scale = 1) => { const past = b - k.at - lag; return past > 0 && past < 1 ? SETTLE * scale * (past * 4) ** 2 * Math.exp(2 - 2 * past * 4) * (k.ease === 'hit' ? 1 : .45) : 0; };
  // Overlapping arm chain: upper arm leads slightly (ARM_LEAD), forearm lands on beat (ARM_LAG), wrist/hand trails (ARM_WRIST) with follow-through.
  const armAt = s => {
    const list = [[ARMS.rest, 1, 1, 1]], src = arms[s], stop = b - ARM_LEAD + src.maxDur;
    for (let i = 0, n = src.length; i < n; i++) {
      const k = src[i]; if (k.at >= stop) break;
      const exact = Boolean(k.pose?.at);
      const uU = way(k, b, exact ? ARM_LAG : ARM_LEAD), uF = way(k, b, ARM_LAG), uH = way(k, b, exact ? ARM_LAG : ARM_WRIST);
      if (uU <= 0 && uF <= 0 && uH <= 0) continue;
      const oU = overOf(k, exact ? ARM_LAG : ARM_LEAD, exact ? .85 : .75), oF = overOf(k, ARM_LAG, 1), oH = overOf(k, exact ? ARM_LAG : ARM_WRIST, exact ? 1 : 1.15);
      const eU = k.easeFn(uU), eF = k.easeFn(uF), eH = k.easeFn(uH);
      if (uU >= 1 && uF >= 1 && uH >= 1 && !oU && !oF && !oH && list.length) list.length = 0;
      list.push([k.pose, eU + oU, eF + oF, eH + oH]);
    }
    return list;
  };
  return {
    on: alive, hop: Math.max(0, hop), yaw, x: x + sway * cos + hz * sin, z: z - sway * sin + hz * cos, y: -(of('level.y') + bounce + .07 * spring + .012 + .004 * breath),
    pelvis: { turn, side, tuck: of('hips.tuck') * m.hips },
    chest: { turn: of('chest.turn') * m.chest - 1.1 * DEG * drift * m.chest, side: of('chest.side') * m.chest + waddle + contraChest + .9 * DEG * drift * m.chest, fwd: of('chest.fwd') + 1.3 * DEG * breath, x: of('chest.x') * m.chest, z: of('chest.z') * m.chest },
    head: { turn: of('head.turn') * m.head + spot, side: of('head.side') * m.head - waddle * .6 + contraHead + 1.1 * DEG * drift * m.head, nod },
    shrug: { left: of('shrug.left') * m.shrug + .8 * DEG * breath * m.shrug, right: of('shrug.right') * m.shrug + .8 * DEG * breath * m.shrug },
    feet, arms: { left: armAt('left'), right: armAt('right') },
  };
}
/** Where the plan has her at t: the move's name and its count (the timeline, the checks). */
export const moveAt = (style, seconds, t) => { const time = danceTime(style, seconds), b = t / time.beat, part = time.parts.findLast(p => p.at <= b + 1e-6); return part ? { name: part.name, mirror: part.mirror, count: b - part.at + 1 } : { name: 'ready', mirror: false, count: 0 }; };
