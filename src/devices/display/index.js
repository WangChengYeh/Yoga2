// 顯示 (docs/MODULES.md, issue 584): what the person sees. Making the 3D scene and its picture, the size of
// things on the screen, full screen, the room the keyboard takes, and finding an element on the page.
//   scene.js       the 3D scene: renderer, camera, controls, lights, the coach's model
//   picture.js     drawing a frame; the canvas
//   dom.js         el / one / all: the one way to an element
//   copy-text.js   copyText: the one way to the clipboard
//   awake.js       createAwake: the screen stays on while a lesson or a show plays
//   fullscreen.js, fullscreen-tools.js, keyboard-room.js, practice-layout.js, camera-preview-layout.js (the hint is the bars' own: devices/bars/hint.js)
export { createPracticeScene, loadCoachModel, fitCoachModel, prepareCoachMeshes, refreshCoachTextures, ORBIT } from './scene.js?v=0.20.104';
export { turnPracticeMat, placeStage } from './stage.js?v=0.20.104';
export { downloadText } from './loading-screen.js?v=0.20.104';
export { createPicture } from './picture.js?v=0.20.104';
export { el, one, all } from './dom.js?v=0.20.104';
export { copyText } from './copy-text.js?v=0.20.104';
