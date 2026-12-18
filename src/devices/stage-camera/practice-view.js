// 場景鏡頭・上課的視角 (docs/MODULES.md): the practice room's own view of the coach: front / side / back at the
// distance that shows her whole body with raised hands, and the picture's size when the page changes size.
import { practiceLayout } from '../display/practice-layout.js?v=0.18.111';
import { el, all } from '../display/dom.js?v=0.18.111';
import { standBefore } from './framing.js?v=0.18.111';
import { EYE_Y } from './director.js?v=0.18.111';

/**
 * Its own shot, from the front; the person's turning and the view buttons are laid over it as everywhere (round-eyes.js).
 * eyes(): where hers are. farthest(from, pos, metres): a wall of the place she is in, the same as for 自動取景 (framing.js). resets(): whether a resize may put the camera back to the practice view (not in the town or a level,
 * and always before the scene is ready). after(): the view or the size changed.
 */
const ANGLE = { front: 0, side: 90, back: 180 };
export function createPracticeView({ document, picture, stageCamera, camera, eyes = () => null, farthest = (from, pos, wanted) => wanted, resets = () => true, after = () => {} }) {
  const layout = () => practiceLayout({ aspect: camera.aspect, fov: camera.fov }), press = view => all(document, '[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
  const V = camera.position.constructor, wall = (from, pos, { r }) => farthest(new V(...from), new V(...pos), r);
  const laid = limits => { const at = layout(), e = eyes(); return stageCamera.laid({ pos: [0, at.targetY, at.distance], target: [0, at.targetY, 0] }, e ? [e.x, e.y, e.z] : [0, EYE_Y, 0], limits); };
  return {
    layout,
    /** The front view the lesson starts from: where the camera stands and looks, and its lens (the glide to the mat ends here). */
    front(fov = camera.fov) { const { pos, target } = laid(); return { pos: new V(...pos), target: new V(...target), fov }; },
    /** front, side or back (a button, a new scene): as far from her as the person has it. */
    set(view) { stageCamera.person.set({ turnDeg: ANGLE[view], upDeg: 0 }); press(view); },
    // The person turned the camera themselves: no view button is the current one.
    unset() { press(null); },
    /** Each frame of a lesson whose camera does not follow her size (自動取景 is off). */
    step() { const e = eyes(); standBefore(stageCamera, laid({ wall }), e ? [e.x, e.y, e.z] : [0, EYE_Y, 0]); },
    // The page changed size. resetCamera: at once the practice view at its distance.
    resize(resetCamera = false) {
      const { width, height } = el(document, 'viewport').getBoundingClientRect();
      if (!width || !height) return;
      picture.setSize(width, height, false);
      stageCamera.aspect = width / height;
      // Not in the town or a level: the iPhone resizes the page as its address bar comes and goes, and this dropped the
      // camera to the practice view at the mat while she walked (the person, 2026-12-12: 「走路畫面很破」).
      if (resets(resetCamera)) this.step();
      stageCamera.project(); stageCamera.update(); after();
    },
  };
}
