// What is behind her in a level (docs/PLAY_LEVELS.md): the venue's sky, its fog and the light of its surroundings, and how far
// the camera draws. One place puts them on the scene and takes them off again when she leaves.
import * as THREE from 'three';
import { createWayBack } from '../coach/show/way-back.js?v=0.20.108';
import { REACH } from '../devices/stage-camera/index.js?v=0.20.108';
import { solids, seesHer, learnPlace } from '../show-kit/sight.js?v=0.20.108';

// A venue's fog is made for a show's camera, some 4 m from her. The lesson's long lens stands 10 m off, and all behind her was
// one dark wall (第 6 關): there the fog begins as much farther away, and farther still when the person makes the picture smaller.
const SHOW_STANDS = 4;
// The lesson's 12° lens shows a hand's breadth at 1 m: no rail or rope so near before it (m; way-back.js `thin`). A show's shot is its maker's.
const NO_RAIL = 2;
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
  let venue = null, before = null, own = 0, way = null, away = [], town = null;
  // What stops the camera in the venue (stageCamera.walls, the same rule as in the town): its walls; in the lesson the fog
  // begins behind her from where the camera is.
  const walls = (at, toward, options) => { if (!way) return Infinity; const far = way(new THREE.Vector3(...at), new THREE.Vector3(...toward), own ? { ...options, thin: NO_RAIL } : options); if (own) fogFrom(Math.max(own, Math.min(options?.most ?? far, far))); return far; };
  const fogFrom = distance => { if (!venue.fog?.isFog || !scene.fog) return; const back = Math.max(0, distance - SHOW_STANDS); scene.fog.near = venue.fog.near + back; scene.fog.far = venue.fog.far + back; };
  const putBack = () => { if (!away.length) return; away.forEach(o => { o.visible = true; delete o.userData.offMat; }); away = []; if (venue?.group) way = createWayBack(venue.group, { skip: venue.seeThrough || [] }); };
  const place = {
    /** She is in this venue from now on. */
    enter(at) {
      venue = at; at.update?.({ idle: 0 }); // what moves in it stands where it belongs, not all of it at the middle: her front counted as walled up (第 9 關)
      way = venue.group ? createWayBack(venue.group, { skip: venue.seeThrough || [] }) : null; if (venue.group) learnPlace(venue.group); /* before a show asks (issue 1969) */ before = { fog: scene.fog, environment: scene.environment, environmentIntensity: scene.environmentIntensity };
      town ??= { walls: stageCamera.walls, ground: stageCamera.ground }; stageCamera.walls = walls; stageCamera.ground = () => venue?.group?.position.y || 0;
      // As far as it is drawn: a venue 40 m round its mat; one with the whole town under her (the tower, flow/overlook.js) as far as the town (issue 1299: 「這裡的縮小倍率很低」).
      stageCamera.reach = venue.overTown != null ? REACH.town : REACH.venue;
      if (venue.environment?.texture) { scene.environment = venue.environment.texture; scene.environmentIntensity = venue.environment.intensity; }
      place.show();
    },
    /** Behind a show, or (lesson) behind the lesson's camera. Without a venue: nothing. */
    show({ lesson = false } = {}) {
      if (!venue) return;
      if (lesson && venue.group && !away.length) { away = onMat(venue.group, practiceView?.()?.pos); away.forEach(o => { o.visible = false; o.userData.offMat = true; }); if (away.length) way = createWayBack(venue.group, { skip: venue.seeThrough || [] }); }
      else if (!lesson) putBack();
      const front = lesson && practiceView?.(); own = front ? front.pos.distanceTo(front.target) : 0;
      if (venue.fog) scene.fog = venue.fog.isFog ? venue.fog.clone() : venue.fog; fogFrom(own);
      if (venue.sky != null) scene.background = new THREE.Color(venue.sky);
      // As far as its sky: the yoga room's camera draws 40 m, and in the lesson the beach had no sky.
      stageCamera.far = REACH.open; stageCamera.project();
    },
    /** The venue alive around the lesson too (crowd, boards, its sky), on its own clock. */
    alive() { if (!venue) return; venue.update?.({ idle: performance.now() / 1000 }); if (venue.environment?.texture) scene.environmentIntensity = venue.environment.intensity; },
    /** The same for a show's shot (coach/show/way-back.js). */
    wayBack: (at, toward, options) => (way ? way(at, toward, options) : Infinity),
    /** Is there nothing in front of her from there? */
    clear: (her, camera) => !way || way.clear(her, camera),
    leave() { putBack(); way = null; if (before) Object.assign(scene, before); before = null; venue = null; if (town) { stageCamera.walls = town.walls; stageCamera.ground = town.ground; stageCamera.reach = REACH.venue; town = null; } },
  };
  return place;
}
