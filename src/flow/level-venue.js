// 流程層・關卡 (docs/MODULES.md): the venue and show of a level, loaded and built ahead (while she walks to its
// door), so the dark screen at the door is short. One at a time; one not taken is freed.
import * as THREE from 'three';
import { VENUES, SHOWS } from './town-registry.js?v=0.18.118';

// A moment, or as soon as the network is back.
const untilOnline = ms => new Promise(done => { const w = globalThis.window, go = () => { clearTimeout(timer); w?.removeEventListener?.('online', go); done(); }, timer = setTimeout(go, ms); w?.addEventListener?.('online', go); });

/**
 * prefetch: the level's files (level-prefetch.js). mark(name): a step reached, for the door's timing.
 * take(level, { warm }) → Promise<{ venue, show }>; entering: the job at the door now (which code has arrived).
 */
export function createVenueLoader({ people, pause = untilOnline, scene, camera, renderer = null, picture = null, quality = () => 'normal', prefetch, mark = () => {}, code = { load: (name, fn) => fn() } /* devices/code: why a load failed */ }) {
  let prepared = null, entering = null;
  function prepare(here) {
    // The walk's download goes on (the same list is not started twice); the venue is built only
    // when it is done, so the loader finds every file in the cache instead of asking for it a
    // second time (iPhone, 4G: 152 requests for 62 files, the door 101 s).
    const files = prefetch.start(here);
    if (prepared?.id === here.id) return prepared;
    const old = prepared;
    if (old) old.promise.then(got => { if (!old.taken) got.venue.dispose?.(); }, () => {});
    const job = { id: here.id, taken: false };
    // Which code has arrived (shown at the door while waiting: an iPhone stopped before any file).
    job.code = { venue: false, show: !here.show };
    entering = job;
    job.promise = Promise.all([code.load(`venue:${here.venue}`, () => VENUES[here.venue]()).then(m => { job.code.venue = true; mark('venue-code'); return m; }), here.show ? code.load(`show:${here.show}`, () => SHOWS[here.show]()).then(m => { job.code.show = true; mark('show-code'); return m; }) : null])
      .then(async ([venueModule, showModule]) => {
        const came = await files; if (came?.failed) throw Object.assign(new Error(`files: ${came.failed.message || came.failed}`, { cause: came.failed }), { why: 'download' }); mark('files');
        const venue = await venueModule.default.build({ THREE, renderer, quality: quality(), people });
        // A frame between building and warming: two short pauses in the walk, not one long one.
        await new Promise(done => requestAnimationFrame(() => done()));
        if (job.warm) await warm(venue);
        return { venue, show: showModule?.default || null };
      });
    job.promise.catch(() => {});
    prepared = job;
    return job;
  }
  // The venue's first frame is the slow one: its lights, fog and environment change every shader
  // in the scene (the coach's too), and its textures go up to the GPU. Do that work now, on the
  // map: put the venue in the scene for a moment, compile, upload, and take it out again.
  // iOS 27 links shaders about ten times slower than iOS 17: one blocking compile of the venue and
  // the coach under its lights took Safari past its limit and the 3D was dropped. The links start
  // here and run in the background (KHR_parallel_shader_compile); the venue leaves the scene while
  // they finish, and the one-pixel draw below comes after.
  async function warm(venue) {
    if (!renderer?.compile) return;
    const before = { fog: scene.fog, environment: scene.environment };
    const stage = () => { scene.add(venue.group); if (venue.fog) scene.fog = venue.fog; if (venue.environment?.texture) scene.environment = venue.environment.texture; };
    const unstage = () => { scene.remove(venue.group); scene.fog = before.fog; scene.environment = before.environment; };
    if (renderer.properties) {
      let materials = null;
      try { stage(); materials = picture.compile(scene, camera); } catch {} finally { unstage(); }
      await linked(materials);
    }
    try {
      stage();
      if (!renderer.properties) picture.compile(scene, camera);
      // One real draw into a single pixel of the screen (the next frame covers it): shadow maps,
      // reflections and the environment's conversion are only made on a draw. Same target as the
      // real frames, so the same shaders (a hidden render target would need a second set).
      const viewport = picture.getViewport(new THREE.Vector4()), scissor = picture.getScissor(new THREE.Vector4()), scissorOn = picture.getScissorTest();
      try { picture.setViewport(0, 0, 1, 1); picture.setScissor(0, 0, 1, 1); picture.setScissorTest(true); picture.draw(scene, camera); }
      finally { picture.setViewport(viewport); picture.setScissor(scissor); picture.setScissorTest(scissorOn); }
      venue.group.traverse(o => { for (const m of [o.material].flat()) if (m) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'aoMap']) if (m[k]?.isTexture) renderer.initTexture(m[k]); });
    } catch {} finally { unstage(); }
  }
  function linked(materials, limit = 60000) {
    const waiting = new Set(materials || []), started = performance.now();
    return new Promise(done => {
      const check = () => {
        for (const m of waiting) { let ready = true; try { ready = renderer.properties.get(m)?.currentProgram?.isReady?.() ?? true; } catch {} if (ready) waiting.delete(m); }
        if (!waiting.size || performance.now() - started > limit) done(); else setTimeout(check, 30);
      };
      check();
    });
  }
  /**
   * arrive(here, { warm, still, slow }): take(), and where the network does not bring the files it goes on asking for as long as
   * the person stands at the door (still()): never back to the map for a slow network (the person, 2026-12-16:
   * 「網路來不及下載的關卡會進不去」). slow(n): the n-th time it did not come. What came is kept (devices/net).
   */
  const NETWORK = ['download', 'server-down'];
  async function arrive(here, { warm = false, still = () => true, slow = () => {} } = {}) {
    for (let n = 1; ; n++) {
      try { return await take(here, { warm }); }
      catch (error) { if (!NETWORK.includes(error?.why) || !still()) throw error; slow(n); await pause(Math.min(2000 * n, 10000)); if (!still()) throw error; }
    }
  }
  function take(here, { warm = false } = {}) { const job = prepare(here); job.warm = warm; prepared = null; job.taken = true; return job.promise; }
  return {
    arrive, take,
    get entering() { return entering; },
  };
}
