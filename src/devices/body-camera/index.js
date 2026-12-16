// 手機相機 (docs/MODULES.md, issue 584): the camera that looks at the person (not the one in the 3D scene: that is
// devices/stage-camera). The only place in src/ that asks the browser for a camera.
//   session.js   opening and closing it, the frame rate, a camera that stops, frames to the pose model
// Frames never leave the browser.
export { CameraSession } from './session.js?v=0.17.109';

export function createBodyCamera({ navigator: n = globalThis.navigator, window: w = globalThis.window } = {}) {
  const mediaDevices = n?.mediaDevices || null;
  return {
    /** What a CameraSession opens the camera with (null: this browser has none). */
    mediaDevices,
    /** Browsers give a camera only to a secure page. */
    secure: Boolean(w?.isSecureContext),
    get supported() { return Boolean(mediaDevices?.getUserMedia); },
  };
}
