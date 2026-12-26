// The town's car (the person, 2026-12-15: 「做一台車子，把街道擴張到可以來回」): one car goes round the city on its ㄇ road
// (road.js, issue 846) to the sea, turns there and comes back, on the right both ways. It gives way to the coach: anyone
// on the road ahead of it, it slows and waits until she is clear. Moved by update(dt) only (no clock of its own), so the
// same steps give the same places; the town calls it each frame while it is shown.
// Its look (the person, 2026-12-15: 「車子太陽春了，可以找個GLB?」「黄色计程车」): Kenney's Car Kit taxi
// (CC0, public/models/taxi/), loaded from url; until it has come (or if it cannot), a car of boxes.
// What it puts on the graphics card is its own (issue 665): the boxes are freed once the taxi is in, dispose()
// frees whichever look it has, and a taxi that arrives after dispose() is freed, never shown. The town
// (play-mode.js) owns the car for the page's life.
import { versioned } from '../../versioned.js?v=0.20.112';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { net, SOON } from '../../devices/net/index.js?v=0.20.112';
import { ROAD_UP, ROAD_DOWN } from './hill.js?v=0.20.112';
import { ROAD, roadAt, roadLength } from './road.js?v=0.20.112';

export const CAR = Object.freeze({
  w: 1.4, l: 2.6, h: 1.4,           // body width and length, roof height (she is 1.65 m): the taxi, scaled to 1.4 m wide
  speed: 4.5,                       // metres a second (about 16 km/h)
  accel: 3,                         // how fast it starts and stops, m/s²
  offset: ROAD.lane / 2,            // its middle runs in the middle of its lane
  ahead: 4.5,                       // it stops for her when she is in its lane this far in front of its nose, or nearer
  slow: 1.2,                        // passing near her (on the middle line) it goes no faster than this, m/s
});
const BODY = .3;                    // her body's radius

// The loop: round the city in the outer lane from the west end to the east end, a half circle by the sea, back in the
// inner lane, a half circle at the west end. s: metres along it from the west end.
const R = CAR.offset, OUT = roadLength(R), BACK = roadLength(-R), TURN = Math.PI * R, LOOP = OUT + BACK + 2 * TURN;
const turning = (x, a) => ({ x: x - R * Math.cos(a), z: ROAD.end + R * Math.sin(a), heading: a });
export function carAt(s) {
  s = ((s % LOOP) + LOOP) % LOOP;
  if (s < OUT) return roadAt(s, R);
  s -= OUT;
  if (s < TURN) return turning(ROAD.x, Math.PI + s / R);
  s -= TURN;
  if (s < BACK) { const p = roadAt(BACK - s, -R); return { ...p, heading: p.heading + Math.PI }; }
  return turning(-ROAD.west, Math.PI + (s - BACK) / R);
}
export const CAR_LOOP = LOOP;
/** Where along the loop the car stands at z on the west (−1) or east (1) side, in the inner lane: there its right side is the town's. */
export const STOP_AT = (side, z) => (side < 0 ? OUT + TURN + BACK - (z - ROAD.end) : OUT + TURN + (z - ROAD.end));

// The road up the hill (hill.js) leaves the loop just past the east stop and comes back to it on the way to the sea.
const S_UP = STOP_AT(1, ROAD_UP.at(0).z), S_DOWN = OUT - (ROAD_DOWN.at(ROAD_DOWN.long).z - ROAD.end), loop = s => ((s % LOOP) + LOOP) % LOOP;
/** The stop on the hill, for drive(): the end of the road up. */
export const TOP_STOP = 'hill';
/** How far it is for the car from where it is ({ on: 'loop' | 'up' | 'down', s }) to a stop along the loop, or to the one on the hill. */
export function wayTo({ on, s }, to) {
  const joined = to === TOP_STOP ? loop(S_UP - S_DOWN) + ROAD_UP.long : loop(to - S_DOWN);
  if (on === 'down') return ROAD_DOWN.long - s + joined;
  if (on === 'up') return ROAD_UP.long - s + (to === TOP_STOP ? 0 : ROAD_DOWN.long + joined);
  return to === TOP_STOP ? loop(S_UP - s) + ROAD_UP.long : loop(to - s);
}
// So many metres further; up the hill only when it is sent there.
function further({ on, s }, metres, up) {
  for (let left = metres; ;) {
    if (on === 'loop') { const gate = loop(S_UP - s); if (!up || left <= gate) return { on, s: loop(s + left) }; left -= gate; on = 'up'; s = 0; }
    else { const long = on === 'up' ? ROAD_UP.long : ROAD_DOWN.long; if (s + left <= long) return { on, s: s + left }; left -= long - s; if (on === 'up') { if (up) return { on, s: long }; on = 'down'; s = 0; } else { on = 'loop'; s = S_DOWN; } }
  }
}
// How many metres along the road the car at `them` is in front of the one at `me` (both { on, s }), or null where the roads
// differ (up or down the hill: there it is seen as she is, in its lane). Round the corners a taxi in front is off to the side.
const along = (me, them) => (me.on === 'loop' && them.on === 'loop' ? loop(them.s - me.s) : me.on === them.on ? (them.s >= me.s ? them.s - me.s : null) : null);
// The road up the hill is one lane for both ways, and it crosses the lane to the sea at its foot: two taxis nose to nose there never moved again
// (issue 2432). So nobody is met on it. Up: only with nobody on the way down, and the crossing free. Down: a taxi waits on top until those coming up
// are there, and at the foot until the lane is free. In the lane to the sea one waits before the crossing for a taxi that is on it.
// Metres of the car's middle: `s` on the loop, on the way up and on the way down.
const FOOT = Object.freeze({ gate: S_UP - .3, before: S_UP - 43.5, over: S_UP - 24, line: S_UP - 33.5, crossed: 11, top: 5, narrow: 45, merge: 43, joined: S_DOWN + 5 });
const between = (o, a, b) => o.on === 'loop' && o.s > a && o.s < b;
const still = left => (left > LOOP - .05 ? 0 : left); // standing on the line, a hair past it
// How far it may go before a line it has to wait at; Infinity: none.
function line(me, up, others) {
  const some = f => others.some(f);
  if (me.on === 'loop') {
    const gate = up && some(o => o.on === 'down' || between(o, FOOT.before, FOOT.over) || between(o, S_UP + .05, S_UP + 7)) ? still(loop(FOOT.gate - me.s)) : Infinity;
    return Math.min(gate, some(o => (o.on === 'up' && o.s < FOOT.crossed) || (o.on === 'down' && o.s > FOOT.merge + .1)) ? still(loop(FOOT.line - me.s)) : Infinity);
  }
  if (me.on === 'up') return Infinity;
  if (me.s <= FOOT.top) return some(o => o.on === 'up' && o.s < FOOT.narrow) ? FOOT.top - me.s : Infinity;
  return me.s <= FOOT.merge && some(o => between(o, FOOT.before + 4, FOOT.joined)) ? FOOT.merge - me.s : Infinity;
}
// The taxis on another of the roads that it has to see before its nose: the others wait for it at their lines.
const before = (me, o) => (me.on === 'loop' ? o.on === 'up' || o.s > FOOT.merge + .1 : me.on === 'up' ? o.on === 'down' && me.s > FOOT.narrow : between(o, S_DOWN - 2, S_DOWN + 6.5));
const GAP = 1.5; // m between one taxi's nose and the next one's tail when it has stopped behind it
const whereOn = ({ on, s }) => (on === 'loop' ? { ...carAt(s), y: 0, pitch: 0 } : (on === 'up' ? ROAD_UP : ROAD_DOWN).at(s));

// Where someone at (x, z) is from the car: how far in front of its middle, how far beside it.
const seen = (car, who) => { const fx = Math.sin(car.heading), fz = Math.cos(car.heading), dx = who.x - car.x, dz = who.z - car.z; return { front: dx * fx + dz * fz, beside: Math.abs(dx * fz - dz * fx) }; };
// In its way: in its lane (her body within its width), from its tail to CAR.ahead in front of its nose.
export function inTheWay(car, who, ahead = CAR.ahead) {
  if (!who) return false;
  const { front, beside } = seen(car, who);
  return beside < CAR.w / 2 + BODY && front > -CAR.l / 2 - BODY && front < CAR.l / 2 + ahead;
}
// Near: beside its lane within 2 m, from its tail to 2 m in front: it slows down to pass her.
const near = (car, who) => { if (!who) return false; const { front, beside } = seen(car, who); return beside < 2 && front > -CAR.l / 2 && front < CAR.l / 2 + 2; };
// Touching: her body inside the car's outline.
export function touches(car, who) {
  if (!who) return false;
  const { front, beside } = seen(car, who);
  return Math.abs(front) < CAR.l / 2 + BODY && beside < CAR.w / 2 + BODY;
}

// Everything under root on the graphics card: geometries, materials and their pictures, each once.
function free(root) {
  const materials = new Set(), textures = new Set();
  root.traverse(o => { o.geometry?.dispose?.(); for (const m of [o.material].flat()) if (m) materials.add(m); });
  for (const m of materials) { for (const v of Object.values(m)) if (v?.isTexture) textures.add(v); m.dispose?.(); }
  for (const t of textures) t.dispose?.();
}

// The taxi's own files (its colour map lies beside it): with the release version too, or the browser keeps an old one.
export function carFiles() { const m = new THREE.LoadingManager(); m.setURLModifier(u => versioned(u)); return m; }
const loadCarModel = u => net.get(u, { priority: SOON, what: 'Taxi' }).then(data => new GLTFLoader(carFiles()).parseAsync(data, new URL('.', new URL(u, globalThis.location?.href)).href));
export function createCar({ lowPower = false, start = 0, url = null, onRuntime = () => {}, onModel = () => {}, load = loadCarModel } = {}) {
  const car = new THREE.Group(); car.name = 'Yoga2Car';
  const boxes = new THREE.Group(); car.add(boxes);
  const paint = new THREE.MeshStandardMaterial({ color: 0xd9452f, roughness: .45, metalness: .2 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x2c3e50, roughness: .2, metalness: .3 });
  const tyre = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: .9 });
  const box = (w, h, l, material, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), material); m.position.set(x, y, z); m.castShadow = !lowPower; boxes.add(m); return m; };
  // Its length runs along its own z: the nose at +z.
  box(CAR.w, .55, CAR.l, paint, 0, .55, 0);
  box(CAR.w * .9, .5, CAR.l * .52, glass, 0, 1.07, -.15);
  box(CAR.w * .92, .06, CAR.l * .5, paint, 0, CAR.h, -.15);
  const lamp = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xfff0b0, emissiveIntensity: .7 });
  const tail = new THREE.MeshStandardMaterial({ color: 0xb0161b, emissive: 0x900000, emissiveIntensity: .5 });
  for (const x of [-.5, .5]) { box(.3, .14, .04, lamp, x, .66, CAR.l / 2 + .01); box(.3, .12, .04, tail, x, .68, -CAR.l / 2 - .01); }
  const wheel = new THREE.CylinderGeometry(.3, .3, .22, lowPower ? 10 : 16); wheel.rotateZ(Math.PI / 2);
  let wheels = [];
  for (const x of [-CAR.w / 2 + .05, CAR.w / 2 - .05]) for (const z of [-CAR.l * .32, CAR.l * .32]) { const w = new THREE.Mesh(wheel, tyre); w.position.set(x, .3, z); boxes.add(w); wheels.push(w); }
  // The taxi: its nose at +z like the boxes; scaled to CAR.w wide; its wheels are its own nodes (wheel-*) and turn.
  let disposed = false, look = boxes;
  if (url) load(url).then(gltf => {
    const taxi = gltf.scene;
    if (disposed) { free(taxi); onRuntime('car-model', { phase: 'dropped', code: 'late' }); return; }
    const size = new THREE.Box3().setFromObject(taxi).getSize(new THREE.Vector3());
    taxi.scale.setScalar(CAR.w / size.x);
    taxi.traverse(o => { if (o.isMesh) { o.castShadow = !lowPower; o.receiveShadow = true; } });
    wheels = []; taxi.traverse(o => { if (/^wheel-/.test(o.name)) wheels.push(o); });
    car.remove(boxes); free(boxes); car.add(taxi); look = taxi; onRuntime('car-model', { phase: 'ready', code: 'taxi' }); onModel();
  }).catch(error => disposed || onRuntime('car-model', { phase: 'failed', code: String(error?.message || error).slice(0, 80) }));
  let at = { on: 'loop', s: start }, speed = CAR.speed, waiting = false;
  let goal = null; // { to, top, left }: a stop along the loop it was sent to (the taxi ride, taxi-ride.js), how fast, how far still
  const place = () => { const p = whereOn(at); car.position.set(p.x, p.y, p.z); car.rotation.set(-p.pitch, p.heading, 0, 'YXZ'); return p; };
  place();
  return {
    object: car,
    // One step of dt seconds; who: the coach's {x, z} (or null); others: the other taxis' state (issue 1301, three of them): it
    // stops GAP behind the one in front of it along the road, and never drives into it. Returns where it is and whether it waits.
    update(dt, who = null, others = []) {
      for (; dt > 0; dt -= .1) {
        const step = Math.min(dt, .1), now = whereOn(at), up = goal?.to === TOP_STOP;
        const brake = Math.max(CAR.ahead, speed * speed / (4 * CAR.accel) + 2); // the faster, the sooner it brakes
        const room = Math.min(Infinity, ...others.map(o => { const d = along(at, o); return d == null ? (before(at, o) && inTheWay(now, o, brake + CAR.l / 2) ? 0 : Infinity) : d - CAR.l - GAP; }), line(at, up, others));
        waiting = inTheWay(now, who, brake) || room < brake;
        // Sent to a stop: as fast as it was told, and slower and slower up to it.
        const most = goal ? Math.min(goal.top, Math.sqrt(2 * CAR.accel * goal.left) + .15) : CAR.speed;
        const top = waiting ? Math.min(Math.sqrt(2 * CAR.accel * Math.max(0, room)), inTheWay(now, who, brake) ? 0 : most) : near(now, who) ? Math.min(most, CAR.slow) : most;
        speed = speed > top ? Math.max(top, speed - CAR.accel * 2 * step) : Math.min(top, speed + CAR.accel * step);
        // It never moves into her (she may walk in front of it at once): the step is checked first.
        const want = speed * step;
        if (room <= 0) speed = 0;
        else if (goal && Math.min(want, room) >= goal.left) { at = further(at, goal.left, up); goal.left = speed = 0; }
        else if (want >= room) { at = further(at, room, up); if (goal) goal.left -= room; speed = 0; }
        else if (touches(whereOn(further(at, speed * step, up)), who) && !touches(now, who)) speed = 0; else { at = further(at, speed * step, up); if (goal) goal.left -= speed * step; }
        for (const w of wheels) w.rotation.x += speed * step / .3;
      }
      return { ...place(), speed, waiting };
    },
    get state() { return { ...whereOn(at), on: at.on, s: at.s, speed, waiting }; },
    /** To `to` metres along the loop, or up to TOP_STOP, at most `top` m/s, and there it stands (arrived) until free() or the next drive(). */
    drive({ to, top = CAR.speed }) { const left = wayTo(at, to); goal = { to, top, left: left < .01 || (at.on === 'loop' && to !== TOP_STOP && LOOP - left < .01) ? 0 : left }; }, // round the loop once = there; up the hill is never that (it took a car below for one up there when the two lengths happened to add up to the loop's)
    free() { goal = null; },
    get arrived() { return Boolean(goal) && goal.left === 0; },
    /** Sent somewhere (a taxi ride has it). */
    get busy() { return Boolean(goal); },
    /** How far it has to drive to a stop (drive's `to`). */
    wayTo(to) { return wayTo(at, to); },
    /** On the road beside it, on the side of the town, facing the town: where someone getting out of it stands. */
    townSide() { const p = whereOn(at), out = [-1, 1].map(k => ({ x: p.x + k * Math.cos(p.heading) * 1.5, z: p.z - k * Math.sin(p.heading) * 1.5, heading: p.heading + k * Math.PI / 2 })); return Math.hypot(out[0].x, out[0].z + 13) < Math.hypot(out[1].x, out[1].z + 13) ? out[0] : out[1]; },
    /** Takes the car off the town and frees its look; a taxi still loading is freed when it comes. */
    dispose() { if (disposed) return; disposed = true; car.removeFromParent(); free(look); wheels = []; },
  };
}
