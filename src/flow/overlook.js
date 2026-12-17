// 流程層 (docs/MODULES.md): the town seen from a place high over it (issue 918). Where a venue says how high she is over the
// streets (overTown, venues/tower.js), the town itself stands under her: the same houses, signs, taxi and cats, nothing made twice.
// It is turned so that the street by the sea lies behind her, as the lesson's camera looks: the sea is her background. One place moves the town and puts it back.
import * as THREE from 'three';
import { TOWN } from '../coach/roam/level-layout.js?v=0.18.30';

const AHEAD = Object.freeze({ x: 0, z: TOWN.streets.at(-1) }); // the street by the sea: houses before it, the sea over it
// The photo of the city: from the south-east, over the mountains, to the sea. In the town's own metres.
const CITY = Object.freeze({ pos: [27, 41, 9], look: [1.5, 5, -18], fov: 62 });
/** Where the town goes: { x, y, z, turn }, for her standing `up` metres over that house's lot. */
export function under(spot, up) {
  const turn = Math.PI - Math.atan2(AHEAD.x - spot.cx, AHEAD.z - spot.cz), c = Math.cos(turn), s = Math.sin(turn);
  return { x: -(spot.cx * c + spot.cz * s), y: -up, z: spot.cx * s - spot.cz * c, turn };
}
/** world: the town (play-world.js); houses: its gates' group; alive(): its taxi and cats go on. */
export function createOverlook({ world, houses, alive = () => {} }) {
  let mine = null;
  return {
    /** Each frame in a level: venue, and its gate on the map. Without a view over the town: nothing. */
    step(venue, gate, { still = false } = {}) {
      const up = venue?.overTown; if (up == null || !gate) { this.leave(); return false; }
      const at = under(gate.spot, up); world.position.set(at.x, at.y, at.z); world.rotation.y = at.turn;
      mine = houses.children.find(h => h.name === `Yoga2Gate-${gate.id}`) || {}; mine.visible = false; // she is in it (looked for each time: the map may be drawn anew)
      world.visible = true; if (!still) alive(); return true;
    },
    /** Back on the map, or in another level: the town is where it was. */
    leave() { if (!mine) return; mine.visible = true; mine = null; world.visible = false; world.position.set(0, 0, 0); world.rotation.y = 0; },
    get on() { return Boolean(mine); },
    /** Where the whole town is seen from, with the tower before it (flow/photo.js): { pos, look, fov }; null: no view over it. */
    city() {
      if (!mine) return null; world.updateMatrixWorld(true); const at = (...p) => world.localToWorld(new THREE.Vector3(...p)).toArray();
      return { pos: at(...CITY.pos), look: at(...CITY.look), fov: CITY.fov };
    },
  };
}
