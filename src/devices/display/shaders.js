// 顯示／著色程式 (docs/MODULES.md): the shaders of what will be seen, made in small lots in the background, so that neither the page nor the
// graphics card is held for long. Report 2999 (iPhone 13 Pro Max, as hot as it gets, 2026-12-31): 看房 asked for 134 at once; the page stood
// still 16 s, the system took the 3D away, and when it was back everything was made again in one frame: 49 s.
import { WebGLRenderTarget, HalfFloatType } from 'three';

const LOT = 6, LIMIT = 60000; // materials a time; the longest one lot is waited for, ms
const drawn = o => o.isMesh || o.isPoints || o.isLine || o.isSprite, inside = (o, top) => { for (let p = o; p; p = p.parent) if (p === top) return true; return false; };
/** What three.js's compile() walks: these objects alone. Their lights are the scene's already (a venue that stands in it had them counted twice: 25 shaders for nothing). */
const only = objects => ({ traverse: f => objects.forEach(f), traverseVisible() {} });
/** A group as compile() should see it beside its scene. */
export const beside = (group, scene) => (group && scene && group !== scene && inside(group, scene) ? { traverse: f => group.traverse(f), traverseVisible() {} } : group);

export function createShaders(renderer, { wait = ms => new Promise(done => setTimeout(done, ms)), now = () => performance.now() } = {}) {
  let glassy = null;
  const lost = () => Boolean(renderer.getContext?.()?.isContextLost?.());
  // Waited for here, not by three.js's compileAsync: a material thrown away while its shader was being made (a level left at once) has no program any more,
  // and three.js read .isReady of nothing every time, in a timer (the full test, 2026-12-20). One gone counts as ready; so does all of it with the 3D gone.
  const ready = m => { try { return renderer.properties.get(m)?.currentProgram?.isReady?.() ?? true; } catch { return true; } };
  const made = async materials => { const left = new Set(materials || []), end = now() + LIMIT; for (;;) { if (lost()) return; for (const m of left) if (ready(m)) left.delete(m); if (!left.size || now() > end) return; await wait(10); } };
  /** One of each kind that needs a shader of its own. */
  function kinds(groups) {
    const first = new Map(); let glass = false;
    for (const g of groups) g?.traverseVisible?.(o => {
      if (!drawn(o)) return; const g = o.geometry, all = [o.material].flat().filter(Boolean);
      if (all.some(m => m.transmission > 0)) glass = true;
      const key = [all.map(m => m.uuid), o.isSkinnedMesh, o.isInstancedMesh, Boolean(o.instanceColor), o.receiveShadow, Object.keys(g?.attributes || {}), Object.keys(g?.morphAttributes || {})].join();
      if (!first.has(key)) first.set(key, o);
    });
    return { objects: [...first.values()], glass };
  }
  return {
    lost, made,
    /**
     * Everything visible in these groups, with this scene's lights and fog. around(f): does f with the scene as it will be. Glass in it (看房's windows): what is
     * behind it is drawn into a picture first, with shaders of its own; made here too, not in the first frame. still(): go on? → how many kinds.
     */
    async make(groups, camera, scene, { around = f => f(), still = () => true } = {}) {
      const { objects, glass } = kinds(groups), behind = objects.filter(o => ![o.material].flat().some(m => m?.transmission > 0));
      const lots = async (list, compile) => { for (let i = 0; i < list.length; i += LOT) { if (lost() || !still()) return; await made(around(() => compile(only(list.slice(i, i + LOT))))); } };
      await lots(objects, some => renderer.compile(some, camera, scene));
      if (glass) await lots(behind, some => { const was = renderer.getRenderTarget(); try { renderer.setRenderTarget(glassy ||= new WebGLRenderTarget(1, 1, { type: HalfFloatType })); return renderer.compile(some, camera, scene); } finally { renderer.setRenderTarget(was); } });
      return objects.length;
    },
  };
}
