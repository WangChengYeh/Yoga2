// The taxi ride (issue 864: 「人可以坐入車子，到另一端再下來」), the one owner of it from the tap on a stop to her
// standing at the other one: she walks to the stop, the taxi is called, she gets in, it drives round the city, she gets out.
// Moved by update(dt) only (a pause gives dt 0, so it stands still with the rest). It moves her (play-motion.js) and
// tells the car where to stop (play-car.js); it draws nothing and knows no camera: play-mode.js reads `inside` to hide
// her and `riding` for the shot behind the car.
import { STOPS, otherStop } from './taxi-stops.js?v=0.19.43';
import { SPEED } from './play-motion.js?v=0.19.43';
import { routeTo } from './level-layout.js?v=0.19.43';

export const RIDE = Object.freeze({
  called: 12, // the empty taxi comes quickly (m/s): nobody waits a minute for it
  speed: 6.5, // with her in it
  step: .7,   // getting in, or out (s)
});
const ease = k => k * k * (3 - 2 * k);

/** coach: play-motion.js. cars: the town's taxis (play-car.js; car: just one); the nearest free one along the road comes (issue 1301:
 *  「一台計程車太少，改成有三台」). onStep(phase, { from, to, reason }): each step of it, for the run log and the camera. */
export function createTaxiRide({ coach, car: one = null, cars = [one], onStep = () => {} }) {
  let phase = null, from = null, to = null, t = 0, car = cars[0]; // phase: walk → wait → door → in → ride → out → null; car: the one called
  const set = (next, extra = {}) => { phase = next; t = 0; onStep(next ?? 'done', { from: from?.id, to: to?.id, ...extra }); };
  const still = () => !coach.state.busy;
  const along = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  const inward = at => -at.side * Math.PI / 2, outward = at => at.side * Math.PI / 2; // to the town; to the road
  /** To the stop `id` and by taxi to another one (the other end of the town, if none is said). False: she is already in it, or on her way there. */
  function call(id, going = otherStop(id)) {
    if (!STOPS[id] || !STOPS[going] || going === id || (phase && ((from.id === id && to.id === going) || !['walk', 'wait'].includes(phase)))) return false;
    from = STOPS[id]; to = STOPS[going];
    if (!phase) car = cars.filter(c => !c.busy).sort((a, b) => a.wayTo(from.s) - b.wayTo(from.s))[0] || car; // already called: the same one goes on
    car.drive({ to: from.s, top: RIDE.called });
    coach.go(routeTo(coach.state, from)); set('walk'); return true;
  }
  /** She is wanted for something else, or the town goes: the taxi goes its own way again. Out of it, she stands beside it
   *  on the town's side (place: false where she is put somewhere else anyway). */
  function cancel(reason, { place = true } = {}) {
    if (!phase) return false;
    const inCar = phase === 'in' || phase === 'ride' || phase === 'out'; car.free();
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
      if (k >= 1) { car.drive({ to: to.s, top: RIDE.speed }); set('ride'); }
    } else if (phase === 'ride') {
      const p = car.state; coach.place(p.x, p.z, p.heading);
      if (car.arrived) set('out');
    } else if (phase === 'out') {
      const k = Math.min(1, t / RIDE.step), [x, z] = along(seat(), to.door, ease(k)); coach.place(x, z, inward(to));
      if (k >= 1) { car.free(); coach.go([[to.x, to.z]], SPEED.walk); set(null); }
    }
  }
  return {
    call, cancel, update,
    get on() { return phase !== null; },
    /** In the car: not seen, and nobody for it to give way to. */
    get inside() { return phase === 'ride' || (phase === 'in' && t > RIDE.step * .6) || (phase === 'out' && t < RIDE.step * .4); },
    /** The camera is behind the car: from her getting in to her getting out. */
    get riding() { return ['door', 'in', 'ride', 'out'].includes(phase); },
    get boarding() { return phase === 'in' || phase === 'out'; },
    /** How far she stoops to the low door, 0…1. */
    get stoop() { return phase === 'in' ? Math.min(1, t / RIDE.step * 1.6) : phase === 'out' ? Math.max(0, 1 - t / RIDE.step) : 0; },
    get state() { return phase ? { phase, from: from.id, to: to.id } : null; },
    /** The taxi she called, or is in (the first while none is). */
    get car() { return car; },
  };
}
