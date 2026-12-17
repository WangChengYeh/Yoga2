// What is behind her in a level (docs/PLAY_LEVELS.md): the venue's sky, its fog and the light of its surroundings, and how far
// the camera draws. One place puts them on the scene and takes them off again when she leaves.
import * as THREE from 'three';
import { createWayBack } from '../coach/show/way-back.js?v=0.18.37';
import { REACH } from '../devices/stage-camera/index.js?v=0.18.37';

// A venue's fog is made for a show's camera, some 4 m from her. The lesson's long lens stands 10 m off, and all behind her was
// one dark wall (第 6 關): there the fog begins as much farther away, and farther still when the person makes the picture smaller.
const SHOW_STANDS = 4, NEAREST = 2; // m: never nearer to her than this for a wall

export function createPlaceBehind({ scene, stageCamera, practiceView = null }) {
  let venue = null, before = null, own = 0, way = null;
  const fogFrom = distance => { if (!venue.fog?.isFog || !scene.fog) return; const back = Math.max(0, distance - SHOW_STANDS); scene.fog.near = venue.fog.near + back; scene.fog.far = venue.fog.far + back; };
  const place = {
    /** She is in this venue from now on. */
    enter(at) {
      venue = at; way = venue.group ? createWayBack(venue.group) : null; before = { fog: scene.fog, environment: scene.environment, environmentIntensity: scene.environmentIntensity };
      if (venue.environment?.texture) { scene.environment = venue.environment.texture; scene.environmentIntensity = venue.environment.intensity; }
      place.show();
    },
    /** Behind a show, or (lesson) behind the lesson's camera. Without a venue: nothing. */
    show({ lesson = false } = {}) {
      if (!venue) return;
      const front = lesson && practiceView?.(); own = front ? front.pos.distanceTo(front.target) : 0;
      if (venue.fog) scene.fog = venue.fog.isFog ? venue.fog.clone() : venue.fog; fogFrom(own);
      if (venue.sky != null) scene.background = new THREE.Color(venue.sky);
      // As far as its sky: the yoga room's camera draws 40 m, and in the lesson the beach had no sky.
      stageCamera.far = REACH.open; stageCamera.project();
    },
    /** Each frame of a lesson: how far from target (what it looks at) the camera may stand toward position, when it wants to be
     *  at that distance. The fog begins behind her from there. */
    farthest(target, position, wanted) {
      if (!way || !own) return wanted;
      const far = Math.min(wanted, Math.max(NEAREST, way(target, position))); fogFrom(Math.max(own, far));
      return far;
    },
    /** The same for a show's shot (coach/show/way-back.js). */
    wayBack: (at, toward, options) => (way ? way(at, toward, options) : Infinity),
    /** Is there nothing in front of her from there? */
    clear: (her, camera) => !way || way.clear(her, camera),
    leave() { way = null; if (before) Object.assign(scene, before); before = null; venue = null; },
  };
  return place;
}
