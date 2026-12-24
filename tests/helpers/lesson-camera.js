// A person before the phone in any lesson: the coach's own model doing the lesson's pose (or a change of it) as the camera's
// joints (picture and 3D), beside the coach's bones at that moment. Both sides are the person's own, as in the app.
import * as THREE from 'three';
import { loadCharacter } from './character.js';
import { prepareStandingCoach } from '../../src/coach/lesson/rig.js';
import { createAvatarCameraPointSource } from '../../src/coach/watch/skeleton.js';
import { ALL_LESSONS, motionAt, coachMotionAt } from '../../src/coach/lesson/course.js';

export const ASPECT = .4 / .35;
async function figure() {
  const model = await loadCharacter(), stage = new THREE.Group(); stage.add(model);
  const pose = prepareStandingCoach(model), source = createAvatarCameraPointSource(model, stage);
  return (t, id, motion) => { pose(t, id, motion); stage.updateMatrixWorld(true); const p = [...source().points]; for (const [i, f] of Object.entries(source.fingers())) p[i] = f; return p; };
}
/** The middle of a lesson's hold n. */
export const holdMid = (id, n = 0) => { const [s, e] = ALL_LESSONS[id].holds[n]; return (s + e) / 2; };
/** → see(id, { t, change: motion → motion, move: points → void }): { data, frame, coach }. Points are metres, x to her left, y up, z forward. */
let two = null; // the person and the coach, made ready once for a test file (issue 2148)
export async function lessonCamera() {
  const [person, coach] = await (two ||= Promise.all([figure(), figure()]));
  return (id, { t = holdMid(id), change = (m) => m, move = () => {}, at = 0 } = {}) => {
    const lesson = ALL_LESSONS[id], points = person(t, id, change(structuredClone(motionAt(id, t)))); move(points);
    const image = [], world = [];
    for (let i = 0; i < 33; i++) {
      const p = points[i] || points[0], sure = { visibility: .99, presence: .99 };
      image[i] = { x: .5 + (lesson.side ? p[2] : p[0]) * .35, y: .95 - p[1] * .4, z: -p[2] * .35, ...sure }; world[i] = { x: p[0], y: -p[1], z: -p[2], ...sure };
    }
    const frame = { index: 0, lesson, localTime: t, remaining: lesson.duration - t, complete: false, ...lesson.cue(t) };
    return { frame, coach: coach(t, id, coachMotionAt(id, t)), data: { landmarks: [image], worldLandmarks: [world], brightness: 100, capturedAt: at } };
  };
}
