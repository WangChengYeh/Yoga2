// 比對的身材：Luna 的 (docs/MODULES.md). The person's pose is compared with the lesson done by Luna's build, whoever teaches: a coach with
// other proportions (阿橘's short arms) is set down on the mat at other angles, and those are not the person's. Her joints and the outermost
// points of her skin (luna-frame-data.js), moved by the same lesson/rig.js, with nothing to draw.
import * as THREE from 'three';
import { prepareStandingCoach } from '../lesson/rig.js?v=0.20.140';
import { lunaArms } from '../lesson/luna-bend.js?v=0.20.140';
import { coachMotionAt } from '../lesson/course.js?v=0.20.140';
import { createAvatarCameraPointSource } from './skeleton.js?v=0.20.140';
import { NODES, SKIN } from './luna-frame-data.js?v=0.20.140';

function build() {
  const made = NODES.map(([name, bone, , ...n]) => { const o = bone ? new THREE.Bone() : new THREE.Object3D(); o.name = name; o.position.fromArray(n, 0); o.quaternion.fromArray(n, 3); o.scale.fromArray(n, 7); return o; });
  NODES.forEach(([, , parent], i) => { if (parent >= 0) made[parent].add(made[i]); });
  const root = made[0], bones = made.filter(o => o.isBone), row = new Map(bones.map((b, i) => [made.indexOf(b), i])), geometry = new THREE.BufferGeometry();
  const four = (s, k) => [0, 1, 2, 3].map(c => (s[3 + c * 2] === undefined ? 0 : k ? s[4 + c * 2] : row.get(s[3 + c * 2])));
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(SKIN.flatMap(s => s.slice(0, 3)), 3));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SKIN.flatMap(s => four(s, 0)), 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SKIN.flatMap(s => four(s, 1)), 4));
  root.updateMatrixWorld(true);
  const skin = new THREE.SkinnedMesh(geometry); root.add(skin); skin.updateMatrixWorld(true); skin.matrix.copy(root.matrixWorld).invert(); skin.matrix.decompose(skin.position, skin.quaternion, skin.scale); skin.updateMatrixWorld(true);
  skin.bind(new THREE.Skeleton(bones), skin.matrixWorld.clone());
  return root;
}
/** → points(lesson id, seconds): what skeleton.js gives of her at that moment, her fingers among them. */
export function createLunaFrame() {
  const stage = new THREE.Group(), root = build(); stage.add(root);
  const pose = prepareStandingCoach(root), arms = lunaArms(root), source = createAvatarCameraPointSource(root, stage);
  return (id, time) => { const motion = coachMotionAt(id, time); pose(time, id, motion); arms(id, motion); stage.updateMatrixWorld(true); const at = source(); for (const [i, p] of Object.entries(source.fingers())) at.points[i] = p; return at; };
}
