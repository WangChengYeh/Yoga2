// 教練層・小鎮的地圖，用資料說 (docs/REMOTE.md, issue 2477). ChengYeh, 2026-12-26: 「没有让你有完整的资讯，知道南站、北站、铁山顶的铁塔站…你不知道怎么样最快去铁塔」: every door and
// every taxi stop with its place, and for each door how long it takes from where she is, on foot and by taxi. The ways and the speeds are those she and
// the cars really go by (level-layout.js routeTo, play-motion.js SPEED, taxi-ride.js RIDE); nothing here moves anything.
import { walkLength } from './level-layout.js?v=0.20.113';
import { onHill, ROAD_UP } from './hill.js?v=0.20.113';
import { SPEED } from './play-motion.js?v=0.20.113';
import { STOPS } from './taxi-stops.js?v=0.20.113';
import { RIDE } from './taxi-ride.js?v=0.20.113';
import { TOP_STOP, wayTo } from './play-car.js?v=0.20.113';

const ALL = Object.values(STOPS), round = n => Math.round(n * 10) / 10;
/** Metres from the mat, by the map's own directions (play-motion.js COMPASS): the sea is the east. */
export const placeOf = ({ x, z }) => ({ east: round(-z), north: round(-x) });
export const nearestStopTo = p => (p.hill || onHill(p) ? STOPS.hill : ALL.filter(s => !s.hill).reduce((a, b) => (walkLength(p, b) < walkLength(p, a) ? b : a)));
const standing = stop => (stop.id === 'hill' ? { on: 'up', s: ROAD_UP.long } : { on: 'loop', s: stop.s });
/** Seconds by taxi from me to the spot, as 「坐計程車」 does it: from the stop nearest her, to the one nearest the spot. cars: play-car.js. null: it is the same stop. */
export function byTaxi(me, spot, cars = []) {
  const from = nearestStopTo(me), to = nearestStopTo(spot); if (from === to) return null;
  const comes = Math.min(...cars.filter(c => !c.busy).map(c => c.wayTo(from.s)), Infinity), wait = Number.isFinite(comes) ? comes / RIDE.called : 0, door = Math.hypot(from.door[0] - from.x, from.door[1] - from.z) / SPEED.walk;
  return { from, to, seconds: Math.max(walkLength(me, from) / SPEED.town, wait) + 2 * (door + RIDE.step) + wayTo(standing(from), to.id === 'hill' ? TOP_STOP : to.s) / RIDE.speed + walkLength(to, spot) / SPEED.town };
}
/** me: { x, z }. places: [{ number, name, done, spot }]. → what get_map says. */
export function townMap({ me, places = [], cars = [] }) {
  return {
    directions: '單位公尺，從中間的墊子算；east 是往東（海邊）、north 是往北，負的是反方向。',
    coach: { ...placeOf(me), nearest_stop: nearestStopTo(me).name },
    taxi: { stops: ALL.map(s => ({ to: s.id, name: s.name, ...placeOf(s), ...(s.hill ? { on_the_hill: true } : {}) })), how: 'take_taxi 帶 to 坐到那一站，她自己走去最近的站上車；下車後用 go_level。' },
    levels: places.map(({ number, name, done, spot }) => {
      const metres = walkLength(me, spot), foot = Math.round(metres / SPEED.town), ride = byTaxi(me, spot, cars), quick = ride && ride.seconds < foot - 3; // three seconds are no reason to call a car
      return { number, name, done: Boolean(done), ...placeOf(spot), nearest_stop: nearestStopTo(spot).name, walk: { metres: Math.round(metres), seconds: foot }, ...(ride ? { taxi: { from: ride.from.name, to: ride.to.id, seconds: Math.round(ride.seconds) } } : {}), fastest: quick ? 'taxi' : 'walk' };
    }),
  };
}
