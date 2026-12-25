import { BackSide, DoubleSide, FrontSide, MeshDepthMaterial, MeshDistanceMaterial, RGBADepthPacking, Vector4, WebGLRenderTarget } from 'three';
// 顯示／3D 畫面 (docs/MODULES.md, issue 584): the picture the 3D is drawn on. Drawing a frame, its size and its
// sharpness, and the part of it a second view is drawn into go through here; `canvas` is the element itself
// (for touch and for a screenshot). `renderer` is kept for the graphics-card group's bookkeeping only.
// The pictures a material may use, each sent to the GPU by prepare().
const TEXTURES = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'aoMap', 'bumpMap', 'lightMap', 'envMap'];

export function createPicture(renderer) {
  // Frames owed: the screen keeps the last frame while nothing is drawn (the menu, a paused show), but not through a new
  // size or the system taking the graphics memory: then it is empty until one is drawn (issue 834).
  let owed = 0, held = 0;
  const wiped = (frames = 1) => { owed = Math.max(owed, frames); };
  // Shaders made in the background, waited for here, not by three.js's compileAsync: a material thrown away while its shader was
  // being made (a level left at once) has no program any more, and three.js read .isReady of nothing every time, in a timer, an
  // error on the page that nothing could catch, and its wait never ended (the full test, 2026-12-20). One gone counts as ready.
  const made = materials => new Promise(resolve => {
    const left = new Set(materials || []);
    const look = () => { for (const m of left) { let ready = true; try { ready = renderer.properties.get(m)?.currentProgram?.isReady?.() ?? true; } catch { /* gone */ } if (ready) left.delete(m); } if (left.size) setTimeout(look, 10); else resolve(); };
    look();
  });
  // Asked for as for a picture of its own, not the screen: three.js makes other shaders then.
  const aside = f => { const into = new WebGLRenderTarget(1, 1), was = renderer.getRenderTarget(); try { renderer.setRenderTarget(into); return f(); } finally { renderer.setRenderTarget(was); into.dispose(); } };
  const compileAsync = (...what) => { try { return made(renderer.compile(...what)); } catch (error) { return Promise.reject(error); } };
  return {
    /** The last frame is gone from the screen: so many must be drawn, even while everything stands still. */
    wiped, get owes() { return owed > 0; },
    renderer,
    get canvas() { return renderer.domElement; },
    draw(scene, camera) { if (held) { owed = Math.max(owed, 1); return; } if (owed) owed--; renderer.render(scene, camera); },
    compile(...what) { return renderer.compile(...what); },
    compileAsync,
    /**
     * The lights counted anew. three.js draws the shadows before it counts them, with the last count: a place put in the scene for a moment and taken out
     * again left its own, and the town's next frame made every shadow shader once more, standing still for it.
     */
    recount(scene, camera) { renderer.compile({ traverse() {}, traverseVisible() {} }, camera, scene); },
    /**
     * The first picture of a place she is in now, behind a dark screen: every shader it needs is made in the background first, under this place's own
     * lights, then it is drawn. Meanwhile nothing is drawn: a frame would wait for each shader in turn, and the whole page with it, on a phone for
     * seconds (issue 2331: the camera and the voice stood still).
     */
    async settle(scene, camera) {
      let begun = null; held++;
      try { begun = this.begin(scene, camera); await begun.ready; } catch { /* the frames make them */ } finally { held--; }
      try { this.draw(scene, camera); } finally { begun?.free(); }
    },
    /**
     * Every shader a real draw of this scene asks for, begun in the background: compile()'s, the shadow maps', and where something is glass
     * (transmission) all of them once more, because what stands behind it is drawn into a picture first, without the screen's tone and colours.
     * → { ready (a promise; 20 s at most), free() } — free() after the first real draw.
     */
    begin(scene, camera) {
      const programs = new Set(), note = materials => { for (const m of materials) { const p = renderer.properties?.get(m)?.currentProgram; if (p) programs.add(p); } };
      note(renderer.compile(scene, camera)); const shadows = this.compileShadows(scene, camera); note(shadows.materials);
      let glass = false; scene.traverseVisible(o => { if ([o.material].flat().some(m => m?.transmission > 0)) glass = true; });
      if (glass) aside(() => note(renderer.compile(scene, camera)));
      const began = performance.now(), ready = new Promise(resolve => { const look = () => { for (const p of programs) { let done = true; try { done = p.isReady(); } catch { /* gone */ } if (done) programs.delete(p); } if (programs.size && performance.now() - began < 20000) setTimeout(look, 10); else resolve(); }; look(); });
      return { ready, free: shadows.free };
    },
    /**
     * The shaders the shadow maps are drawn with, begun in the background: compile() leaves them out, and the first real draw of a place then waited
     * for each in turn (on a phone up to 4.3 s in one, with everything standing still: issue 2331). One of each kind that will be asked for: three.js
     * tells them apart by the place's lights too, so it is asked for again in every place. → { materials (to wait for), free() } — free() after the
     * first real draw: until that has its own, a program nobody holds is thrown away.
     */
    compileShadows(scene, camera) {
      const kinds = new Set(), twins = [], made = new Map(), TURNED = { [FrontSide]: BackSide, [BackSide]: FrontSide, [DoubleSide]: DoubleSide };
      scene.traverseVisible(o => { if (o.isLight && o.castShadow) kinds.add(o.isPointLight ? 'point' : 'other'); });
      if (kinds.size && renderer.shadowMap?.enabled) scene.traverseVisible(o => {
        if (!o.castShadow || !o.isMesh || o.customDepthMaterial || o.customDistanceMaterial) return;
        for (const m of [o.material].flat()) for (const kind of m?.visible ? kinds : []) {
          const cut = m.alphaTest > 0 || m.alphaToCoverage, side = m.shadowSide ?? TURNED[m.side], morphs = o.geometry?.morphAttributes?.position?.length || 0;
          const key = [kind, side, m.wireframe, cut && m.map?.channel, cut && m.alphaMap?.channel, o.isSkinnedMesh, o.isInstancedMesh, Boolean(o.instanceColor), o.isBatchedMesh, morphs, Object.keys(o.geometry?.morphAttributes || {}).length].join();
          if (made.has(key)) continue;
          const own = kind === 'point' ? new MeshDistanceMaterial() : new MeshDepthMaterial({ depthPacking: RGBADepthPacking }); Object.assign(own, { side, wireframe: m.wireframe, map: m.map, alphaMap: m.alphaMap, alphaTest: m.alphaToCoverage ? .5 : m.alphaTest });
          made.set(key, own); twins.push(Object.create(o, { material: { value: own } }));
        }
      });
      const free = () => made.forEach(m => m.dispose()); if (!twins.length) return { materials: new Set(), free };
      // As the shadow pass asks: into a picture of its own (no tone, no screen colours), and without the place's fog.
      const fog = scene.fog;
      try { scene.fog = null; return { materials: aside(() => renderer.compile({ traverse: f => twins.forEach(f), traverseVisible() {} }, camera, scene)), free }; } finally { scene.fog = fog; }
    },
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
    /** Something flat over the frame just drawn. */
    drawOver(scene, camera) { const before = renderer.autoClear; renderer.autoClear = false; try { renderer.render(scene, camera); } finally { renderer.autoClear = before; } },
  };
}
