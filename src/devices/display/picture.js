import { Vector4, HalfFloatType } from 'three';
// 顯示／3D 畫面 (docs/MODULES.md, issue 584): the picture the 3D is drawn on. Drawing a frame, its size and its
// sharpness, and the part of it a second view is drawn into go through here; `canvas` is the element itself
// (for touch and for a screenshot). `renderer` is kept for the graphics-card group's bookkeeping only.
// The pictures a material may use, each sent to the GPU by prepare().
const TEXTURES = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'aoMap', 'bumpMap', 'lightMap', 'envMap'];

export function createPicture(renderer) {
  // Frames owed: the screen keeps the last frame while nothing is drawn (the menu, a paused show), but not through a new
  // size or the system taking the graphics memory: then it is empty until one is drawn (issue 834).
  let owed = 0;
  const wiped = (frames = 1) => { owed = Math.max(owed, frames); };
  // What is seen through glass (看房's windows): three.js draws the scene once more into a picture of its own, as large as the screen and four times
  // over, and keeps it for good: 35 MB on an iPhone 13 Pro Max after one visit. Known by what it is, as three.js shows it to nobody.
  const glass = new Set(), into = renderer.setRenderTarget;
  if (into) renderer.setRenderTarget = (target, ...a) => { const t = target?.texture; if (t?.generateMipmaps && t.type === HalfFloatType && target.samples > 0) glass.add(target); return into.call(renderer, target, ...a); };
  // Shaders made in the background, waited for here, not by three.js's compileAsync: a material thrown away while its shader was
  // being made (a level left at once) has no program any more, and three.js read .isReady of nothing every time, in a timer, an
  // error on the page that nothing could catch, and its wait never ended (the full test, 2026-12-20). One gone counts as ready.
  const made = materials => new Promise(resolve => {
    const left = new Set(materials || []);
    const look = () => { for (const m of left) { let ready = true; try { ready = renderer.properties.get(m)?.currentProgram?.isReady?.() ?? true; } catch { /* gone */ } if (ready) left.delete(m); } if (left.size) setTimeout(look, 10); else resolve(); };
    look();
  });
  const compileAsync = (...what) => { try { return made(renderer.compile(...what)); } catch (error) { return Promise.reject(error); } };
  return {
    /** The last frame is gone from the screen: so many must be drawn, even while everything stands still. */
    wiped, get owes() { return owed > 0; },
    renderer,
    get canvas() { return renderer.domElement; },
    draw(scene, camera) { if (owed) owed--; renderer.render(scene, camera); },
    compile(...what) { return renderer.compile(...what); },
    compileAsync,
    /**
     * Get what is in a group ready before a camera first shows it (issue 1255, 「Camera 會卡頓」): its shaders made (in the
     * background where the browser can) and its pictures on the GPU now. Otherwise the frame that first shows them does it, and
     * on an iPhone 13 Pro Max those frames took 0.15–0.39 s when a cut looked across the town. Rooms (flow/level-venue.js) and
     * the town (coach/roam/play-mode.js, when it is shown) use this one way. Only what is visible counts, as when drawn.
     */
    prepare(group, camera, scene) {
      const done = compileAsync(group, camera, scene).catch(() => {});
      group.traverseVisible(o => { for (const m of [o.material].flat()) if (m) for (const k of TEXTURES) if (m[k]?.isTexture) renderer.initTexture(m[k]); });
      return done;
    },
    /**
     * One real draw into a single pixel of the screen (the next frame covers it): the shaders exactly as the frames draw them,
     * with this scene's lights, fog and shadows, and the shadow maps' own (compile() makes neither: the Android show after levels
     * 2–5 linked them again on its first frames, 3 s, issue 1903). `whole`: these are drawn even outside the camera's view.
     */
    drawOnePixel(scene, camera, whole = []) {
      const culled = []; for (const g of whole) g.traverse(o => { if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
      const v = renderer.getViewport(new Vector4()), sc = renderer.getScissor(new Vector4()), on = renderer.getScissorTest();
      try { renderer.setViewport(0, 0, 1, 1); renderer.setScissor(0, 0, 1, 1); renderer.setScissorTest(true); renderer.render(scene, camera); }
      finally { renderer.setViewport(v); renderer.setScissor(sc); renderer.setScissorTest(on); for (const o of culled) o.frustumCulled = true; }
    },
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
    /** The place with the glass is left: its picture goes (made again by itself when there is glass). */
    glassGone() { for (const target of glass) target.dispose(); glass.clear(); },
    /** Something flat over the frame just drawn. */
    drawOver(scene, camera) { const before = renderer.autoClear; renderer.autoClear = false; try { renderer.render(scene, camera); } finally { renderer.autoClear = before; } },
  };
}
