// What is behind her in a level (docs/PLAY_LEVELS.md): the venue's sky, its fog and the light of its surroundings, and how far
// the camera draws. One place puts them on the scene and takes them off again when she leaves.
import * as THREE from 'three';
import { createWayBack } from '../coach/show/way-back.js?v=0.18.110';
import { REACH } from '../devices/stage-camera/index.js?v=0.18.110';
import { solids, seesHer } from '../show-kit/sight.js?v=0.18.110';

// A venue's fog is made for a show's camera, some 4 m from her. The lesson's long lens stands 10 m off, and all behind her was
// one dark wall (第 6 關): there the fog begins as much farther away, and farther still when the person makes the picture smaller.
const SHOW_STANDS = 4, NEAREST = 2; // m: never nearer to her than this for a wall
// The mat is hers (docs/PLAY_LEVELS.md: she stands round 0, 0 and the mat opens there after the show). What of a venue stands on
// it and hides her from the lesson's camera, as IC設計龍頭's train did (the lesson was all orange: its engine round her, issue 1057),
// is put away for the lesson and back after it. What stands there and hides nothing (snow, a kitten beside her) stays.
// Above the floor, as high as she is; a part smaller than BIG goes whole, a bigger one (a floor, a hall) is looked into.
const MAT = new THREE.Box3(new THREE.Vector3(-.5, .1, -.5), new THREE.Vector3(.5, 1.7, .5)), BIG = 8;

/** The parts of a place (its group) that stand on her mat and hide her from `from` (the lesson camera's place). */
export function onMat(group, from = new THREE.Vector3(0, 1.3, 3.5)) {
  group.updateMatrixWorld(true);
  const found = [], box = new THREE.Box3(), size = new THREE.Vector3(), mat = MAT.clone().applyMatrix4(group.matrixWorld);
  const look = o => {
    for (const part of o.children) {
      if (!part.visible || part.isLight || part.isCamera || !box.setFromObject(part).intersectsBox(mat)) continue;
      if (Math.max(...box.getSize(size).toArray().filter((_, i) => i !== 1)) >= BIG) look(part);
      else if (!seesHer(from, { x: 0, z: 0 }, solids(part))) found.push(part);
    }
  };
  look(group); return found;
}

export function createPlaceBehind({ scene, stageCamera, practiceView = null }) {
  let venue = null, before = null, own = 0, way = null, away = [];
  const fogFrom = distance => { if (!venue.fog?.isFog || !scene.fog) return; const back = Math.max(0, distance - SHOW_STANDS); scene.fog.near = venue.fog.near + back; scene.fog.far = venue.fog.far + back; };
  const putBack = () => { if (!away.length) return; away.forEach(o => { o.visible = true; delete o.userData.offMat; }); away = []; if (venue?.group) way = createWayBack(venue.group); };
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
      if (lesson && venue.group && !away.length) { away = onMat(venue.group, practiceView?.()?.pos); away.forEach(o => { o.visible = false; o.userData.offMat = true; }); if (away.length) way = createWayBack(venue.group); }
      else if (!lesson) putBack();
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
    leave() { putBack(); way = null; if (before) Object.assign(scene, before); before = null; venue = null; },
  };
  return place;
}
