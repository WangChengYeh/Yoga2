// A person in a lesson, from the joints to the words told: shared by pose-warnings.test.js and pose-comfort.test.js.
import { lessonCamera, ASPECT } from './lesson-camera.js';
import { PoseEvaluationEngine, bodyNow } from '../../src/coach/watch/pose-evaluation.js';
import { createPoseCompare } from '../../src/coach/watch/pose-compare.js';
import { HintManager } from '../../src/coach/talk/hint-manager.js';

const see = await lessonCamera();
/** Three seconds of a person doing this, through the comparison, the judging and the hint: what is told, and the seconds held. */
export function told(id, options = {}) {
  let now = 0, hint = null, result = null; const compare = createPoseCompare({ now: () => now }), engine = new PoseEvaluationEngine(), hints = new HintManager({ now: () => now });
  for (; now <= 3000; now += 300) {
    const { data, frame, coach } = see(id, { ...options, at: now }), side = Boolean(frame.lesson.side), body = bodyNow(data, frame, { aspect: ASPECT });
    const compared = compare.update(data.landmarks[0], coach, id, now, ASPECT, now, side, true, body);
    result = engine.update(data, frame, { now, playing: true, aspect: ASPECT, compared }); hint = hints.acceptEvaluation(result, { scope: id });
  }
  return { message: hint.message, code: hint.code, status: result.status, held: compare.latest.held, compared: compare.latest };
}
export const FOLDS = ['y1-fold', 'y1-fold-flex', 'y1-evening', 'y1-deep-fold', 'wide-fold'];
