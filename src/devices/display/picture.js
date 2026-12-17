// 顯示／3D 畫面 (docs/MODULES.md, issue 584): the picture the 3D is drawn on. Drawing a frame, its size and its
// sharpness, and the part of it a second view is drawn into go through here; `canvas` is the element itself
// (for touch and for a screenshot). `renderer` is kept for the graphics-card group's bookkeeping only.
export function createPicture(renderer) {
  // Frames owed: the screen keeps the last frame while nothing is drawn (the menu, a paused show), but not through a new
  // size or the system taking the graphics memory: then it is empty until one is drawn (issue 834).
  let owed = 0;
  const wiped = (frames = 1) => { owed = Math.max(owed, frames); };
  return {
    /** The last frame is gone from the screen: so many must be drawn, even while everything stands still. */
    wiped, get owes() { return owed > 0; },
    renderer,
    get canvas() { return renderer.domElement; },
    draw(scene, camera) { if (owed) owed--; renderer.render(scene, camera); },
    compile(...what) { return renderer.compile(...what); },
    compileAsync(...what) { return renderer.compileAsync(...what); },
    setSize(...size) { renderer.setSize(...size); wiped(); },
    setPixelRatio(ratio) { renderer.setPixelRatio(ratio); wiped(); },
    getViewport(target) { return renderer.getViewport(target); },
    setViewport(...box) { renderer.setViewport(...box); },
    getScissor(target) { return renderer.getScissor(target); },
    setScissor(...box) { renderer.setScissor(...box); },
    getScissorTest() { return renderer.getScissorTest(); },
    setScissorTest(on) { renderer.setScissorTest(on); },
    getRenderTarget() { return renderer.getRenderTarget(); },
    /** A view drawn into a texture (the street behind a window, the taxi's cameras), not onto the screen. shadows false: those of the last frame are used again. */
    drawInto(target, scene, camera, { toneMapping = null, shadows = true } = {}) {
      const before = renderer.toneMapping, cast = renderer.shadowMap?.autoUpdate; if (toneMapping != null) renderer.toneMapping = toneMapping; if (!shadows) renderer.shadowMap.autoUpdate = false;
      try { renderer.setRenderTarget(target); renderer.render(scene, camera); } finally { renderer.setRenderTarget(null); renderer.toneMapping = before; if (!shadows) renderer.shadowMap.autoUpdate = cast; }
    },
    /** Something flat over the frame just drawn. */
    drawOver(scene, camera) { const before = renderer.autoClear; renderer.autoClear = false; try { renderer.render(scene, camera); } finally { renderer.autoClear = before; } },
  };
}
