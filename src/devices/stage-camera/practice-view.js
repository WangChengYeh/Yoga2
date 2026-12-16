// 場景鏡頭・上課的視角 (docs/MODULES.md): the practice room's own view of the coach: front / side / back at the
// distance that shows her whole body with raised hands, and the picture's size when the page changes size.
import { practiceLayout } from '../display/practice-layout.js?v=0.17.109';
import { el, all } from '../display/dom.js?v=0.17.109';

/**
 * zoom(): 相機遠近 (issue 222). resets(): whether a resize may put the camera back to the practice view (not in
 * the town or a level, and always before the scene is ready). after(): the view or the size changed.
 */
export function createPracticeView({ document, picture, stageCamera, camera, controls, zoom = () => 1, resets = () => true, after = () => {} }) {
  const layout = () => practiceLayout({ aspect: camera.aspect, fov: camera.fov });
  return {
    layout,
    /** The front view the lesson starts from: where the camera stands and looks, and its lens (the glide to the mat ends here). */
    front(fov = camera.fov) { const at = layout(), d = at.distance * zoom(); return { pos: camera.position.clone().set(0, at.targetY, d), target: camera.position.clone().set(0, at.targetY, 0), fov }; },
    // front, side or back, at the distance she is seen from now.
    set(view) {
      if (!camera || !controls) return;
      const distance = camera.position.distanceTo(controls.target), angle = { front: 0, side: Math.PI / 2, back: Math.PI }[view], y = layout().targetY;
      stageCamera.setPosition(Math.sin(angle) * distance, y, Math.cos(angle) * distance);
      stageCamera.setTarget(0, y, 0);
      stageCamera.update();
      all(document, '[data-view]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === view));
    },
    // The person turned the camera themselves: no view button is the current one.
    unset() { all(document, '[data-view]').forEach((b) => b.setAttribute('aria-pressed', 'false')); },
    // The page changed size. resetCamera: back to the practice view at its distance.
    resize(resetCamera = false) {
      const { width, height } = el(document, 'viewport').getBoundingClientRect();
      if (!width || !height) return;
      picture.setSize(width, height, false);
      stageCamera.aspect = width / height;
      // Frame raised hands as well as the full body, including on narrow phones. Not in the town or a
      // level: the iPhone resizes the page as its address bar comes and goes, and this reset dropped the
      // camera to the practice view at the mat while she walked (the person, 2026-12-12: 「走路畫面很破」).
      if (resets(resetCamera)) {
        const at = layout(), distance = at.distance * zoom();
        stageCamera.setPosition(0, at.targetY, distance);
        stageCamera.setTarget(0, at.targetY, 0);
        stageCamera.limits.minDistance = distance * 0.7;
        stageCamera.limits.maxDistance = distance * 1.65;
      }
      stageCamera.project(); stageCamera.update(); after();
    },
  };
}
