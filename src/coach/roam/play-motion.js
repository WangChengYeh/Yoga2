// 娛樂模式: where the coach is on the map and how her body moves, frame by frame.
// No three.js here: update(dt) returns the stage position/heading and a pose for rig.js
// (motion = {armAngle, left, right, lean, depth, legSwing, bounce}).
//
// Map: x to the east, z to the south (towards the first camera), metres; the mat is at 0,0.
// heading 0 = facing south (the camera); the coach's left is then the east (+x).
// Turning left raises the heading; forward = (sin heading, cos heading).
import { onHill, keepOn, onRoadUp, groundAt } from './hill.js?v=0.20.76';
import { inHouse } from './level-layout.js?v=0.20.76';
import { WALK } from './road.js?v=0.20.76';

export const SPEED = Object.freeze({ walk: .9, turn: Math.PI, stride: .6, jump: .7, town: 2.8 });
// The map's directions (the person, 2026-12-19, with issue 1285: 「把東西南北也對調」, the sea is the east): the sea (−z) is 東, the mat's
// side (+z) 西, the hill's side (+x) 南, the block beyond the town (−x) 北. The one place a name becomes a way in the town.
export const COMPASS = Object.freeze({ west: 0, south: Math.PI / 2, east: Math.PI, north: -Math.PI / 2 });
const TAU = Math.PI * 2;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const clampX = v => Math.max(-WALK.west, Math.min(WALK.x, v)), clampZ = v => Math.max(WALK.north, Math.min(WALK.south, v));
const REST = Object.freeze({ armAngle: .12, lean: 0, depth: 0 });
// Walking: the arms hang this far out from the body (seen from the front) and the elbow bends this much forward.
export const WALK_ARM = .12, WALK_ELBOW = .3;

/** She crouches: how far down (0…1), on top of what she is doing. Hands together before her knees (issue 795). */
export function crouched(motion, k) {
  if (!(k > 0)) return motion;
  const mix = (a, b) => a + (b - a) * k, arm = side => { const s = motion[side] || { arm: motion.armAngle, forearm: motion.armAngle }; return { arm: mix(s.arm, .12), forearm: mix(s.forearm, -.1), depth: mix(s.depth ?? motion.depth ?? 0, .55), forearmDepth: mix(s.forearmDepth ?? s.depth ?? motion.depth ?? 0, .9) }; };
  return { ...motion, knee: mix(motion.knee || 0, 1.75), fold: mix(motion.fold || 0, .35), legSpread: mix(motion.legSpread || 0, .25), left: arm('left'), right: arm('right') };
}

/** wayHome(state): in the town, the points of her way back to the mat, along the streets and the road down the hill; nothing: straight there. */
export function createPlayCoach({ wayHome = () => null } = {}) {
  const me = { x: 0, z: 0, heading: 0, y: 0, queue: [], current: null, going: false, gait: 0, clock: 0 };

  // Tool calls (coach-tools.js checkTool) → small actions on the queue.
  function plan(step) {
    const a = step.arguments || {};
    switch (step.name) {
      case 'walk': {
        const cm = a.distance_cm / 100;
        if (a.direction === 'forward') return [{ type: 'walk', metres: cm, asked: true }];
        if (a.direction === 'backward') return [{ type: 'walk', metres: cm, asked: true, back: true }];
        if (a.direction === 'left' || a.direction === 'right') return [{ type: 'turn', by: (a.direction === 'left' ? 1 : -1) * Math.PI / 2 }, { type: 'walk', metres: cm, asked: true }];
        return [{ type: 'turn', to: COMPASS[a.direction] }, { type: 'walk', metres: cm, asked: true }];
      }
      case 'turn': return [{ type: 'turn', by: (a.direction === 'left' ? 1 : -1) * a.degrees * Math.PI / 180 }];
      case 'face': return [{ type: 'turn', to: COMPASS[a.direction] }];
      case 'jump': return [{ type: 'jump', times: a.times }];
      case 'dance': return [{ type: 'dance', style: a.style, seconds: a.seconds }];
      case 'back_to_mat': return [{ type: 'home' }];
      default: return [];
    }
  }

  // From where she stands through the points ([[x, z], …]): a turn and a walk each.
  function along(points, speed) {
    const steps = []; let x = me.x, z = me.z;
    for (const [px, pz] of points) { const metres = Math.hypot(px - x, pz - z); if (metres < .05) continue; steps.push({ type: 'turn', to: Math.atan2(px - x, pz - z) }, { type: 'walk', metres, speed }); x = px; z = pz; }
    return steps;
  }

  // Told to walk so far (issue 2432): straight on, never farther than she was told, and she stops before a house, at the edge of the hill's
  // top or its road, and where the town ends. She used to be set back onto the hill's top from its road: 13 m through the mountain for three.
  const open = (x, z) => onRoadUp(x, z) || (onHill({ x, z }) ? keepOn(x, z).every((v, i) => Math.abs(v - [x, z][i]) < 1e-9) : clampX(x) === x && clampZ(z) === z && !(groundAt(x, z) > 0));
  function asFarAs(dx, dz, metres) {
    const at = m => [me.x + dx * m, me.z + dz * m], near = inHouse(me.x, me.z, .25) ? 0 : .25; let out = !open(me.x, me.z), m = 0; // where she stands is no edge: on from there
    for (;;) { const next = Math.min(metres, m + .05), [x, z] = at(next); if (open(x, z)) out = false; else if (!out) break; if (inHouse(x, z, near) && !inHouse(me.x, me.z, 0)) break; m = next; if (m >= metres) break; }
    return at(m);
  }

  // Starts an action: turns get their target angle, walks their end point (kept on the map).
  let dances = 0; // each dance begun gets its own id (the cheer music follows it, play-mode.js)
  function begin(action) {
    if (action.type === 'turn') {
      const target = action.to != null ? me.heading + wrap(action.to - me.heading) : me.heading + action.by;
      return { ...action, from: me.heading, target, t: 0, duration: Math.abs(target - me.heading) / SPEED.turn };
    }
    if (action.type === 'walk') {
      const dir = action.back ? -1 : 1;
      const [tx, tz] = action.asked ? asFarAs(dir * Math.sin(me.heading), dir * Math.cos(me.heading), action.metres) : [me.x + dir * Math.sin(me.heading) * action.metres, me.z + dir * Math.cos(me.heading) * action.metres];
      const metres = Math.hypot(tx - me.x, tz - me.z);
      return { ...action, fromX: me.x, fromZ: me.z, tx, tz, t: 0, duration: metres / (action.speed || SPEED.walk) };
    }
    if (action.type === 'home') {
      // Face the mat, walk there, then face the camera again.
      const way = wayHome({ x: me.x, z: me.z });
      me.queue.unshift(...along(way || [[0, 0]], way ? SPEED.town : undefined), { type: 'turn', to: 0 }); if (way) me.going = true;
      return null;
    }
    if (action.type === 'jump') return { ...action, t: 0, duration: action.times * SPEED.jump };
    if (action.type === 'dance') return { ...action, t: 0, duration: action.seconds, startHeading: me.heading, id: ++dances };
    return null;
  }

  function motionFor(action, dt) {
    if (!action) return { ...REST };
    const p = action.duration > 0 ? Math.min(1, action.t / action.duration) : 1;
    if (action.type === 'turn') {
      me.heading = action.from + (action.target - action.from) * p;
      me.gait += dt * 8; // small steps on the spot while turning
      const s = Math.sin(me.gait) * .12;
      return { ...REST, legSwing: { left: s, right: -s } };
    }
    if (action.type === 'walk') {
      me.x = action.fromX + (action.tx - action.fromX) * p; me.z = action.fromZ + (action.tz - action.fromZ) * p;
      // One leg swing per stride: the feet keep pace with the ground.
      // Faster (the town's brisk walk): longer strides, more swing, a little lean.
      const speed = action.speed || SPEED.walk, k = Math.min(1, (speed - SPEED.walk) / (SPEED.town - SPEED.walk) || 0), stride = SPEED.stride * (1 + .8 * k);
      me.gait += dt * speed / stride * Math.PI * (action.back ? -1 : 1);
      // Arms swing forward and back, opposite the legs. The forearm stays in the upper arm's line seen from the front and
      // only bends forward at the elbow (more on a brisk walk). It used to be turned sideways (forearm .2–.7, out to 40°),
      // and the hands flapped out to the sides (issues 1256, 1257: 「走路手的擺動很奇怪」).
      const s = Math.sin(me.gait), arm = .35 + .25 * k, leg = .38 + .17 * k, elbow = WALK_ELBOW + .3 * k;
      const swing = d => ({ arm: WALK_ARM, forearm: WALK_ARM, depth: d, forearmDepth: d + elbow });
      return { armAngle: WALK_ARM, lean: .06 * k, depth: 0, left: swing(-arm * s), right: swing(arm * s),
        legSwing: { left: leg * s, right: -leg * s }, bounce: (.02 + .03 * k) * Math.abs(Math.cos(me.gait)) };
    }
    if (action.type === 'jump') {
      const k = (action.t % SPEED.jump) / SPEED.jump;
      me.y = Math.max(0, Math.sin(Math.PI * k)) * .32;
      const arms = .3 + 2.2 * Math.sin(Math.PI * k);
      return { armAngle: arms, lean: 0, depth: 0, legSwing: { left: .12 * Math.sin(Math.PI * k), right: .12 * Math.sin(Math.PI * k) } };
    }
    if (action.type === 'dance') {
      const t = action.t, beat = Math.sin(TAU * 1.6 * t), half = Math.sin(TAU * .8 * t);
      if (action.style === 'spin') me.heading = action.startHeading + t * Math.PI;
      me.y = 0;
      // Baseball cheer dances (棒球啦啦隊應援), moves of the kind cheerleaders use, not any team's routine.
      if (action.style === 'strikeout') {
        // 三振舞: deadpan; each hand in turn pumps a thumbs-up from the shoulder, hips sway on the beat.
        const pump = Math.sin(TAU * 2 * t), l = Math.max(0, pump), r = Math.max(0, -pump);
        return { armAngle: 1, lean: .08 * half, depth: 0, left: { arm: .3 + .5 * l, forearm: 2.9 - .2 * l, depth: .5 + .5 * l, forearmDepth: .8 }, right: { arm: .3 + .5 * r, forearm: 2.9 - .2 * r, depth: .5 + .5 * r, forearmDepth: .8 },
          legSwing: { left: .1 * l, right: .1 * r }, bounce: .025 * Math.abs(pump) };
      }
      if (action.style === 'hit') {
        // 安打: two claps in front, then both fists up in a V, a little hop.
        const k = (t * 1.2) % 1, clap = k < .5, c = Math.abs(Math.sin(TAU * 2 * k));
        if (clap) return { armAngle: 1, lean: 0, depth: 0, left: { arm: .45 - .2 * c, forearm: .5 - .4 * c, depth: 2, forearmDepth: 2.5 }, right: { arm: .45 - .2 * c, forearm: .5 - .4 * c, depth: 2, forearmDepth: 2.5 }, bounce: .02 * c };
        const up = Math.sin(Math.PI * (k - .5) * 2);
        me.y = .12 * up;
        return { armAngle: 2.6, lean: 0, depth: 0, left: { arm: 2.3 + .4 * up, forearm: 2.5 + .4 * up }, right: { arm: 2.3 + .4 * up, forearm: 2.5 + .4 * up }, legSwing: { left: .1 * up, right: .1 * up } };
      }
      if (action.style === 'homerun') {
        // 全壘打: pom-poms shaken high, hops, and one full turn in the middle of the dance.
        const shake = Math.sin(TAU * 4 * t), hop = Math.max(0, Math.sin(TAU * 1.2 * t));
        const turn = Math.min(1, Math.max(0, (t - action.duration * .4) / 1.5));
        me.heading = action.startHeading + turn * TAU;
        me.y = .2 * hop;
        return { armAngle: 2.7, lean: .1 * half, depth: 0, left: { arm: 2.5 + .3 * half, forearm: 2.8 + .3 * shake }, right: { arm: 2.5 - .3 * half, forearm: 2.8 - .3 * shake },
          legSwing: { left: .15 * hop, right: .15 * hop }, bounce: .02 * Math.abs(shake) };
      }
      if (action.style === 'arms') return { armAngle: 2.5, lean: .12 * half, depth: 0, left: { arm: 2.5 + .45 * beat, forearm: 2.8 + .35 * beat }, right: { arm: 2.5 - .45 * beat, forearm: 2.8 - .35 * beat }, bounce: .03 * Math.abs(beat) };
      return { armAngle: 1, lean: .18 * half, depth: 0, left: { arm: 1.3 + .9 * beat, forearm: 1.6 + 1 * beat, depth: .2 }, right: { arm: 1.3 - .9 * beat, forearm: 1.6 - 1 * beat, depth: .2 },
        legSwing: { left: .18 * Math.max(0, beat), right: .18 * Math.max(0, -beat) }, bounce: .04 * Math.abs(beat) };
    }
    return { ...REST };
  }

  return {
    get state() { const c = me.current; return { x: me.x, z: me.z, heading: wrap(me.heading), y: me.y, busy: Boolean(c || me.queue.length), going: me.going, doing: c?.type || null, dance: c?.type === 'dance' ? { id: c.id, style: c.style, t: c.t, seconds: c.duration } : null }; },
    /** Adds checked tool calls; stop clears everything first. */
    run(steps) {
      for (const step of steps) {
        if (step.name === 'stop') { me.queue = []; me.current = null; me.y = 0; me.going = false; continue; }
        me.queue.push(...plan(step));
      }
    },
    /** Walks through the points ([[x, z], …]) at speed (m/s), instead of whatever she was doing. state.going: on that way still. */
    go(points, speed = SPEED.town) {
      me.queue = []; me.current = null; me.y = 0; me.going = false;
      me.queue.push(...along(points, speed)); me.going = me.queue.length > 0;
    },
    /** Standing still, she turns on the spot to a heading (the short way round). Busy: nothing. */
    turnTo(heading) { if (me.current || me.queue.length) return false; me.queue.push({ type: 'turn', to: heading }); return true; },
    /** Standing at once at x, z facing heading (back at a building's door after its level). */
    place(x, z, heading = 0) { Object.assign(me, { x, z, heading, y: 0, queue: [], current: null, going: false, gait: 0 }); },
    /** Back on the mat at once, facing the camera (leaving 娛樂模式). */
    reset() { Object.assign(me, { x: 0, z: 0, heading: 0, y: 0, queue: [], current: null, going: false, gait: 0 }); },
    /** Advances dt seconds; returns the pose for rig.js. */
    update(dt) {
      let left = Math.max(0, Math.min(.25, dt)), motion = null;
      do {
        while (!me.current && me.queue.length) me.current = begin(me.queue.shift());
        if (!me.current) { me.y = 0; me.going = false; return motion || { ...REST }; }
        const used = Math.min(left, Math.max(0, me.current.duration - me.current.t));
        me.current.t += used; left -= used;
        motion = motionFor(me.current, used || dt);
        if (me.current.t >= me.current.duration) { if (me.current.type === 'turn') me.heading = me.current.target; me.current = null; me.y = 0; }
      } while (left > 1e-6 && (me.current || me.queue.length));
      return motion;
    },
  };
}
