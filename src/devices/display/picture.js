// 顯示／3D 畫面 (docs/MODULES.md, issue 584): the picture the 3D is drawn on. Drawing a frame, its size and its
// sharpness, and the part of it a second view is drawn into go through here; `canvas` is the element itself
// (for touch and for a screenshot). `renderer` is kept for the graphics-card group's bookkeeping only.
export function createPicture(renderer) {
  return {
    renderer,
    get canvas() { return renderer.domElement; },
    draw(scene, camera) { renderer.render(scene, camera); },
    compile(...what) { return renderer.compile(...what); },
    compileAsync(...what) { return renderer.compileAsync(...what); },
    setSize(...size) { renderer.setSize(...size); },
    setPixelRatio(ratio) { renderer.setPixelRatio(ratio); },
    getViewport(target) { return renderer.getViewport(target); },
    setViewport(...box) { renderer.setViewport(...box); },
    getScissor(target) { return renderer.getScissor(target); },
    setScissor(...box) { renderer.setScissor(...box); },
    getScissorTest() { return renderer.getScissorTest(); },
    setScissorTest(on) { renderer.setScissorTest(on); },
    getRenderTarget() { return renderer.getRenderTarget(); },
    /** A view drawn once into a texture (the street behind a window), not onto the screen. */
    drawInto(target, scene, camera, { toneMapping = null } = {}) {
      const before = renderer.toneMapping; if (toneMapping != null) renderer.toneMapping = toneMapping;
      renderer.setRenderTarget(target); renderer.render(scene, camera); renderer.setRenderTarget(null); renderer.toneMapping = before;
    },
  };
}
