// What is behind her in a level (docs/PLAY_LEVELS.md): the venue's sky, its fog and the light of its surroundings, and how far
// the camera draws. One place puts them on the scene and takes them off again when she leaves.
import * as THREE from 'three';
import { REACH } from '../devices/stage-camera/index.js?v=0.18.17';

// A venue's fog is made for a show's camera, some 4 m from her. The lesson's long lens stands 10 m off, and all behind her was
// one dark wall (第 6 關): there the fog begins as much farther away.
const SHOW_STANDS = 4;

export function createPlaceBehind({ scene, stageCamera, practiceView = null }) {
  let venue = null, before = null;
  const place = {
    /** She is in this venue from now on. */
    enter(at) {
      venue = at; before = { fog: scene.fog, environment: scene.environment, environmentIntensity: scene.environmentIntensity };
      if (venue.environment?.texture) { scene.environment = venue.environment.texture; scene.environmentIntensity = venue.environment.intensity; }
      place.show();
    },
    /** Behind a show, or (lesson) behind the lesson's camera. Without a venue: nothing. */
    show({ lesson = false } = {}) {
      if (!venue) return;
      const front = lesson && practiceView?.(), back = front ? Math.max(0, front.pos.distanceTo(front.target) - SHOW_STANDS) : 0;
      if (venue.fog?.isFog) { scene.fog = venue.fog.clone(); scene.fog.near += back; scene.fog.far += back; } else if (venue.fog) scene.fog = venue.fog;
      if (venue.sky != null) scene.background = new THREE.Color(venue.sky);
      // As far as its sky: the yoga room's camera draws 40 m, and in the lesson the beach had no sky.
      stageCamera.far = REACH.open; stageCamera.project();
    },
    leave() { if (before) Object.assign(scene, before); before = null; venue = null; },
  };
  return place;
}
