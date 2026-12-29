// 流程層 (docs/MODULES.md): the town seen from a place high over it (issue 918). Where a venue says how high she is over the
// streets (overTown, venues/tower.js), the town itself stands under her: the same houses, signs, taxi and cats, nothing made twice.
// It is turned so that the street by the sea lies behind her, as the lesson's camera looks: the sea is her background. One place moves the town and puts it back.
import * as THREE from 'three';
import { TOWN, SHORE_Z, HOUSE_EXTENT } from '../coach/roam/level-layout.js?v=0.20.140';
import { HILL_SPOT } from '../coach/roam/hill.js?v=0.20.140';

export const AHEAD = Object.freeze({ x: -20, z: -5 }); // over the mat to the town's far side: the sea to the right (issue 1285: the town round the mat)
// The photo of the city: from where she stands on the tower, over the whole town to the mountains, the sea on the right; the tower is not in it
// (the person, 2026-12-17: 「為什麼在鐵塔上拍照會看到鐵塔」). In the town's own metres.
export const CITY = Object.freeze({ pos: [HILL_SPOT.cx + 1.1, 39.5, HILL_SPOT.cz + .1], look: [12, 0, HILL_SPOT.cz - 3], fov: 58 }); // just behind her on the deck, over the whole town round the mat (issue 1285)
/** The venues that look down on the whole town (their own `overTown`): at their door it stays on the graphics card. Said here too, as it is asked before their code has come. */
export const OVERLOOKS = Object.freeze(['tower']);
/** Where the town goes: { x, y, z, turn }, for her standing `up` metres over that house's lot. */
export function under(spot, up) {
  const turn = Math.PI - Math.atan2(AHEAD.x - spot.cx, AHEAD.z - spot.cz), c = Math.cos(turn), s = Math.sin(turn);
  return { x: -(spot.cx * c + spot.cz * s), y: -up - (spot.y ? spot.y + .05 /* the paving on the hill lies under her feet, not round them */ : 0), z: spot.cx * s - spot.cz * c, turn };
}
/** world: the town (play-world.js); houses: its gates' group; alive(): its taxi and cats go on. */
export function createOverlook({ world, houses, alive = () => {} }) {
  let mine = null; const whole = on => { const m = world.getObjectByName('Yoga2Mountains'); if (m) { m.userData.whole = on; if (on) m.userData.follow?.(null); } }; // the tower stands on them
  return {
    /** Each frame in a level: venue, and its gate on the map. Without a view over the town: nothing. */
    step(venue, gate, { still = false } = {}) {
      const up = venue?.overTown; if (up == null || !gate) { this.leave(); return false; }
      const at = under(gate.spot, up); world.position.set(at.x, at.y, at.z); world.rotation.y = at.turn;
      mine = houses.children.find(h => h.name === `Yoga2Gate-${gate.id}`) || {}; mine.visible = false; // she is in it (looked for each time: the map may be drawn anew)
      world.visible = true; whole(true); if (!still) alive(); return true;
    },
    /** Back on the map, or in another level: the town is where it was. */
    leave() { if (!mine) return; mine.visible = true; mine = null; whole(false); world.visible = false; world.position.set(0, 0, 0); world.rotation.y = 0; },
    get on() { return Boolean(mine); },
    /** What she overlooks, where it is now: the middle of the town's houses (stage-camera round-eyes.js: pulled out, the camera looks
     *  down over her at it; issue 1299: 「這個塔的目的就是要可以鳥看整個城市」). null: nothing under her. */
    view() { if (!mine) return null; world.updateMatrixWorld(true); return world.localToWorld(new THREE.Vector3(...HOUSE_EXTENT.middle)).toArray(); },
    /** Where the whole town is seen from, from the tower (flow/photo.js): { pos, look, fov }; null: no view over it. */
    city() {
      if (!mine) return null; world.updateMatrixWorld(true); const at = (...p) => world.localToWorld(new THREE.Vector3(...p)).toArray();
      return { pos: at(...CITY.pos), look: at(...CITY.look), fov: CITY.fov };
    },
  };
}
