// The two taxi stops on the ㄇ road (issue 864: 「馬路上有兩個計程車站站牌，一左一右」): one near each end, where the far street
// meets the road, on the town's side. There the car's right side is the town's side both times, so she gets in and out at the
// kerb, and a ride from one to the other goes round the whole city. Where they stand, how far along the car's loop they
// are, what they look like and what a tap on one reaches; the ride itself is taxi-ride.js.
import * as THREE from 'three';
import { TOWN } from './level-layout.js?v=0.20.111';
import { ROAD } from './road.js?v=0.20.111';
import { HILL, HILL_STOP, ROAD_UP } from './hill.js?v=0.20.111';
import { CAR, STOP_AT, TOP_STOP, wayTo } from './play-car.js?v=0.20.111';
import { tapped } from './tap-box.js?v=0.20.111';

const STREET_Z = TOWN.streets[0], /* the street across, where it meets the car's road (issue 1285: one street) */ KERB = side => (side < 0 ? ROAD.west : ROAD.x) - ROAD.width / 2, LANE = side => (side < 0 ? ROAD.west : ROAD.x) - CAR.offset;
const stop = (id, name, side) => Object.freeze({
  id, name, side,                                   // side: −1 west, 1 east (the road's two sides are not as far out: road.js)
  x: side * (KERB(side) - .7), z: STREET_Z,         // where she waits: at the kerb, at the end of the far street
  street: STREET_Z,                                 // as a door's spot has it (level-layout.js routeTo)
  sign: Object.freeze([side * (KERB(side) - .45), STREET_Z - 1.4]),
  door: Object.freeze([side * (LANE(side) - CAR.w / 2 - .42), STREET_Z]), // beside the car standing there
  s: STOP_AT(side, STREET_Z),                       // how far along the car's loop it stands here
});
export const STOPS = Object.freeze({ west: stop('west', '北站', -1), east: stop('east', '南站', 1), // named by the map's directions (play-motion.js COMPASS)
  // On the hill, by the tower: the car stands to the east of her; from it, down to the town and round to the west stop.
  hill: Object.freeze({ id: 'hill', name: '山頂站', side: 1, ...HILL_STOP, street: HILL_STOP.z, hill: true, y: HILL.top, s: TOP_STOP }) });
/** The taxi goes round all three stops, one after the other (issue 1376: 「北站南站山頂站三站一個完整循環、沒有點哪裡要下車就一直坐車」):
 *  of the two ways round, the one the car drives the shorter (北站 → 山頂站 → 南站 → 北站). nextStop(id): the stop after it. */
const standing = id => (id === 'hill' ? { on: 'up', s: ROAD_UP.long } : { on: 'loop', s: STOPS[id].s }), lap = order => order.reduce((m, id, i) => m + wayTo(standing(id), STOPS[order[(i + 1) % order.length]].s), 0);
export const ROUND = Object.freeze([['west', 'hill', 'east'], ['west', 'east', 'hill']].sort((a, b) => lap(a) - lap(b))[0]);
export const nextStop = id => ROUND[(ROUND.indexOf(id) + 1) % ROUND.length];
// Turned half way between the road and the street: read from the taxi and from the town's own views, where it was a line, edge on.
export const SIGN = Object.freeze({ w: 1.5, h: 1, y: 2.5, top: 3.05, turn: Math.PI / 4 });

function face() {
  const c = globalThis.document?.createElement('canvas'), g = c?.getContext?.('2d'); if (!g) return null;
  c.width = 384; c.height = 256; g.fillStyle = '#ffc400'; g.fillRect(0, 0, 384, 256);
  // The chequered line of a taxi, the words, and what a tap does.
  for (let i = 0; i < 24; i++) for (const row of [0, 1]) if ((i + row) % 2) { g.fillStyle = '#1d1d1d'; g.fillRect(i * 16, row * 16, 16, 16); g.fillRect(i * 16, 224 + row * 16, 16, 16); }
  g.fillStyle = '#1d1d1d'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'bold 106px sans-serif'; g.fillText('計程車', 192, 104, 360); g.font = 'bold 50px sans-serif'; g.fillText('TAXI 站牌', 192, 188, 360);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/** The two signs, each with a ring on the ground where she waits. They stay for the page's life, as the town does. */
export function createTaxiStops({ lowPower = false } = {}) {
  const group = new THREE.Group(); group.name = 'Yoga2TaxiStops';
  const map = face(), front = new THREE.MeshBasicMaterial(map ? { map } : { color: 0xffc400 }), dark = new THREE.MeshStandardMaterial({ color: 0x3b4246, roughness: .6, metalness: .4 }), yellow = new THREE.MeshBasicMaterial({ color: 0xffc400, transparent: true, opacity: .9, depthWrite: false });
  const board = new THREE.PlaneGeometry(SIGN.w, SIGN.h), back = new THREE.BoxGeometry(SIGN.w + .08, SIGN.h + .08, .06), post = new THREE.CylinderGeometry(.05, .06, SIGN.y - SIGN.h / 2, 8), ring = new THREE.RingGeometry(.42, .58, 28).rotateX(-Math.PI / 2), signs = {};
  for (const at of Object.values(STOPS)) {
    const sign = new THREE.Group(); sign.name = `Yoga2TaxiStop-${at.id}`; const y = at.y || 0; sign.position.set(at.sign[0], y, at.sign[1]); sign.rotation.y = SIGN.turn;
    const add = (g, m, x, y, z, turn = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = turn; sign.add(o); return o; };
    add(post, dark, 0, (SIGN.y - SIGN.h / 2) / 2, 0).castShadow = !lowPower; add(back, dark, 0, SIGN.y, 0).castShadow = !lowPower;
    add(board, front, 0, SIGN.y, .035); add(board, front, 0, SIGN.y, -.035, Math.PI);
    const r = new THREE.Mesh(ring, yellow); r.position.set(at.x, y + (y ? .09 : .012), at.z); group.add(sign, r); signs[at.id] = sign;
  }
  const middle = new THREE.Vector3();
  /** The stop whose sign is at x, y (−1…1) on a screen `high` pixels high, or null. */
  function hit(x, y, camera, high, blockers) {
    for (const at of Object.values(STOPS)) {
      const [sx, sz] = at.sign, foot = at.y || 0; middle.set(sx, foot + SIGN.y, sz);
      const corner = (i, v) => { const a = (i & 1 ? .5 : -.5) * SIGN.w, b = i & 4 ? .1 : -.1; return v.set(sx + a * Math.cos(SIGN.turn) + b * Math.sin(SIGN.turn), foot + (i & 2 ? SIGN.top : 0), sz - a * Math.sin(SIGN.turn) + b * Math.cos(SIGN.turn)); };
      if (tapped({ camera, x, y, high, corner, middle, near: .1, blockers, itself: signs[at.id] })) return at.id;
    }
    return null;
  }
  return { group, hit };
}
