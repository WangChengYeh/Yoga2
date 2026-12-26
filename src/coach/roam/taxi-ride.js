// The taxi ride (issue 864: 「人可以坐入車子，到另一端再下來」), the one owner of it from the tap on a stop to her
// standing at the other one: she walks to the stop, the taxi is called, she gets in, it drives round the city, she gets out.
// Issue 1376 (「北站南站山頂站三站一個完整循環、沒有點哪裡要下車就一直坐車」): it goes round all three stops (taxi-stops.js ROUND),
// stands at each a moment, and on to the next; she stays in until she is told where to get out (getOff), or a stop is said at the start.
// Moved by update(dt) only (a pause gives dt 0, so it stands still with the rest). It moves her (play-motion.js) and
// tells the car where to stop (play-car.js); it draws nothing and knows no camera: play-mode.js reads `inside` to hide
// her and `riding` for the shot behind the car.
import { STOPS, nextStop } from './taxi-stops.js?v=0.20.115';
import { SPEED } from './play-motion.js?v=0.20.115';
import { routeTo } from './level-layout.js?v=0.20.115';
import { reducedMotion, QUICKER } from '../../devices/display/motion.js?v=0.20.115';

export const RIDE = Object.freeze({
  called: 12, // the empty taxi comes quickly (m/s): nobody waits a minute for it
  speed: 6.5, // with her in it
  step: .7,   // getting in, or out (s)
  halt: 3,    // standing at a stop on the way round, the doors shut (s)
});
const ease = k => k * k * (3 - 2 * k);
/** #1600: with 減少動態效果 the ride is QUICKER times as fast and the halts as short. */
const pace = () => reducedMotion() ? QUICKER : 1;

/** coach: play-motion.js. cars: the town's taxis (play-car.js; car: just one); the nearest free one along the road comes (issue 1301:
 *  「一台計程車太少，改成有三台」). onStep(phase, { from, to, reason }): each step of it, for the run log and the camera. */
export function createTaxiRide({ coach, car: one = null, cars = [one], onStep = () => {} }) {
  let phase = null, from = null, to = null, t = 0, car = cars[0], off = null; // phase: walk → wait → door → in → ride (→ halt → ride …) → out → null; car: the one called; off: the stop she gets out at (null: round and round)
  const set = (next, extra = {}) => { phase = next; t = 0; onStep(next ?? 'done', { from: from?.id, to: to?.id, ...extra }); };
  const still = () => !coach.state.busy;
  const along = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  const inward = at => -at.side * Math.PI / 2, outward = at => at.side * Math.PI / 2; // to the town; to the road
  /** To the stop `id` and by taxi: to `going` and out there, or (none said) round all the stops until getOff(). False: she is already in it, or on her way there. */
  function call(id, going = null) {
    const next = going ?? nextStop(id);
    if (!STOPS[id] || !STOPS[next] || next === id || (phase && ((from.id === id && off === going) || !['walk', 'wait'].includes(phase)))) return false;
    from = STOPS[id]; to = STOPS[next]; off = going;
    if (!phase) car = cars.filter(c => !c.busy).sort((a, b) => a.wayTo(from.s) - b.wayTo(from.s))[0] || car; // already called: the same one goes on
    car.drive({ to: from.s, top: RIDE.called * pace() });
    coach.go(routeTo(coach.state, from)); set('walk'); return true;
  }
  /** She is wanted for something else, or the town goes: the taxi goes its own way again. Out of it, she stands beside it
   *  on the town's side (place: false where she is put somewhere else anyway). */
  function cancel(reason, { place = true } = {}) {
    if (!phase) return false;
    const inCar = ['in', 'ride', 'halt', 'out'].includes(phase); car.free();
    // On the way up or down there is nowhere to walk to from the road: she stands at the stop on top.
    if (place && inCar) { const p = car.state.y > .5 ? { ...STOPS.hill, heading: 0 } : car.townSide(); coach.place(p.x, p.z, p.heading); }
    set(null, { reason }); return true;
  }
  function update(dt) {
    if (!phase || !(dt > 0)) return;
    t += dt; const seat = () => [car.state.x, car.state.z];
    if (phase === 'walk' && still()) { coach.turnTo(outward(from)); set('wait'); }
    else if (phase === 'wait' && still() && car.arrived) { coach.go([from.door], SPEED.walk); set('door'); }
    else if (phase === 'door' && still()) set('in');
    else if (phase === 'in') {
      const k = Math.min(1, t / RIDE.step), [x, z] = along(from.door, seat(), ease(k)); coach.place(x, z, outward(from));
      // Told to get out at the stop she is getting in at (issue 1912): out again, here, without a ride.
      if (k >= 1) { if (to === from) set('out'); else { car.drive({ to: to.s, top: RIDE.speed * pace() }); set('ride'); } }
    } else if (phase === 'ride' || phase === 'halt') {
      const p = car.state; coach.place(p.x, p.z, p.heading);
      if (phase === 'ride' && car.arrived) set(off === to.id ? 'out' : 'halt');
      else if (phase === 'halt' && t >= RIDE.halt / pace()) { to = STOPS[nextStop(to.id)]; car.drive({ to: to.s, top: RIDE.speed * pace() }); set('ride'); }
    } else if (phase === 'out') {
      const k = Math.min(1, t / RIDE.step), [x, z] = along(seat(), to.door, ease(k)); coach.place(x, z, inward(to));
      if (k >= 1) { car.free(); coach.go([[to.x, to.z]], SPEED.walk); set(null); }
    }
  }
  /** In the taxi: out at the stop `id` (standing there now: at once; else it drives there, the way round). False: she is not in it. */
  function getOff(id) {
    if (!STOPS[id] || !['door', 'in', 'ride', 'halt'].includes(phase)) return false;
    // She is only on her way to its door: back to where she waited, and it drives on.
    if (phase === 'door' && id === from.id) { car.free(); coach.go([[from.x, from.z]], SPEED.walk); set(null); return true; }
    off = id; if (phase === 'halt' && to.id === id) { set('out'); return true; }
    if (to.id !== id && (phase === 'ride' || phase === 'halt')) { to = STOPS[id]; car.drive({ to: to.s, top: RIDE.speed * pace() }); if (phase === 'halt') set('ride'); }
    else if (to.id !== id) to = STOPS[id]; // still getting in: it goes there when she sits (her own stop: out again at once)
    onStep('off', { from: from.id, to: id }); return true;
  }
  return {
    call, cancel, update, getOff,
    get on() { return phase !== null; },
    /** In the car: not seen, and nobody for it to give way to. */
    get inside() { return phase === 'ride' || phase === 'halt' || (phase === 'in' && t > RIDE.step * .6) || (phase === 'out' && t < RIDE.step * .4); },
    /** The camera is behind the car: from her getting in to her getting out. */
    get riding() { return ['door', 'in', 'ride', 'halt', 'out'].includes(phase); },
    get boarding() { return phase === 'in' || phase === 'out'; },
    /** How far she stoops to the low door, 0…1. */
    get stoop() { return phase === 'in' ? Math.min(1, t / RIDE.step * 1.6) : phase === 'out' ? Math.max(0, 1 - t / RIDE.step) : 0; },
    get state() { return phase ? { phase, from: from.id, to: to.id, off } : null; },
    /** The taxi she called, or is in (the first while none is). */
    get car() { return car; },
  };
}
