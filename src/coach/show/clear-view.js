// Does anything of the place stand between the lesson's camera and her (a wall, a window, flowers before her feet)?
// Asked when a show is left: she takes her lesson where it left her, and in a small room the camera, some metres back, was
// on the far side of the wall.
import * as THREE from 'three';

const AT = [[0, 1.5], [0, .9], [-.35, 1.1], [.35, 1.1], [-.15, .3], [.15, .3]]; // points of her: across, up (m)
export function solids(place) {
  const solid = []; place.updateMatrixWorld(true);
  place.traverseVisible(o => { const m = [o.material].flat()[0]; if (o.isMesh && m && m.visible && m.blending !== THREE.AdditiveBlending && !(m.transparent && m.opacity < .03)) solid.push(o); });
  return solid;
}
/** place: the venue's group, as it stands now; she is at the origin; from: the camera's place. Light that is only added is no wall. */
export function viewIsClear(place, from) {
  const to = new THREE.Vector3(), ray = new THREE.Raycaster(), side = new THREE.Vector3(from.z, 0, -from.x).normalize();
  const solid = solids(place);
  return AT.every(([x, y]) => {
    to.copy(side).multiplyScalar(x).setY(y); const far = to.distanceTo(from);
    ray.set(from, to.sub(from).normalize()); ray.near = .05; ray.far = far - .3;
    return !ray.intersectObjects(solid, false).length;
  });
}
