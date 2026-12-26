// The 3D practice scene, without the page around it: renderer, camera, orbit
// controls, studio lights, the mat, and loading the coach model. app.js wires
// these to the course, the camera panel and the voice coach.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { applyCoachLook, lookForCoach } from './coach-look.js?v=0.20.105';
import { net } from '../net/index.js?v=0.20.105';
import { fitModelTextures } from '../gpu/textures.js?v=0.20.105';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { setupStageLighting } from './lighting.js?v=0.20.105';
import { trackWebGL } from '../gpu/bytes.js?v=0.20.105';
import { createPracticeMat } from './stage.js?v=0.20.105';
import { REACH, createAim } from '../stage-camera/index.js?v=0.20.105';

// The yoga room's lens.
// fov: a long lens, so she looks as in her straight-on picture (docs/LUNA_FRONT_RENDER.md, issue 457:
// 「Yoga vs 原始圖」). The framing aims at her middle; at 35° the camera stood about 3 m away there and
// saw her face 13° from below: chin up, eyes up. At 12° it stands about 9 m back and sees it under 5°
// from below. The town keeps PLAY_FOV (camera-director.js).
export const ORBIT = Object.freeze({ fov: 12, near: 0.1, far: REACH.room });

export const SHADER_CHECK = () => /[?&]shader-check\b/.test(globalThis.location?.search || '');
export function createPracticeScene({ lowPower = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  // Each new shader was read back for errors as soon as it was made, so the page waited for every link: 1.4 s in one frame before
  // a show on the Android phone (issue 1903). Unchecked, the browser makes them side by side; ?shader-check turns it on to look.
  renderer.debug.checkShaderErrors = SHADER_CHECK();
  // Counted from the first texture on, for the debug pack (webgl-bytes.js).
  const gpuBytes = trackWebGL(renderer.getContext());
  const scene = new THREE.Scene();
  const coachStage = new THREE.Group(); coachStage.name = 'Yoga2CoachStage'; scene.add(coachStage);
  const camera = new THREE.PerspectiveCamera(ORBIT.fov, 1, ORBIT.near, ORBIT.far);
  // Safari throws NotFoundError from setPointerCapture for a pointer it no longer tracks (a touch that already ended; issue 415).
  guardPointerCapture(renderer.domElement);
  renderer.domElement.style.touchAction = 'none'; // the fingers are the stage's (devices/touch), not the page's
  const controls = createAim(camera);
  const lights = setupStageLighting(THREE, { renderer, scene, RoomEnvironment, lowPower });
  coachStage.add(createPracticeMat());
  return { renderer, scene, coachStage, camera, controls, lights, gpuBytes };
}

// Downloads and decodes a coach GLB; every mesh casts and receives shadows and is
// never culled (skinned poses move vertices outside the rest-pose bounds).
export async function loadCoachModel(url, { signal, download = net.get, base = globalThis.location?.href, onProgress, onEvent, onDownloaded = () => {}, parse = null, textureLimit = Infinity, onTextures = () => {} } = {}) {
  const data = await download(url, { signal, what: 'Model', onProgress, onEvent });
  onDownloaded();
  const folder = new URL('.', new URL(url, base)).href;
  const model = parse ? await parse(data, folder) : (await new GLTFLoader().parseAsync(data, folder)).scene;
  return fitCoachModel(model, { textureLimit, onTextures });
}

// Any coach (Luna, or the person's own GLB, issue 652): her pictures in the size this screen can show
// (texture-budget.js, issue 585), before anything is drawn, reported to onTextures (the GPU ledger); then her look.
export function fitCoachModel(model, { textureLimit = Infinity, onTextures = () => {} } = {}) {
  if (Number.isFinite(textureLimit)) onTextures(fitModelTextures(model, textureLimit));
  return prepareCoachMeshes(model);
}

// After the 3D came back from a lost WebGL context: her pictures decoded anew and put into the textures she
// already has. On an iPhone the system takes the 3D's memory while the AI runs (issue 372) and with it the
// decoded pictures; three.js then uploads what is left of them, which is nothing, and she stood there black
// (issue 533, the person: 「系統crash」; her textures are the only ones in the scene that come from pictures in a
// file). The GLB is read again (from the app, or the browser's cache) and only its pictures are kept.
// source: where her GLB came from, the url (Luna) or the Blob kept in this browser (the person's own coach, issue
// 652: it was always Luna's url, so another coach got Luna's pictures or none).
export async function refreshCoachTextures(model, source, { download = net.get, base = globalThis.location?.href, parse = null, textureLimit = Infinity } = {}) {
  let data, folder = '';
  if (typeof source === 'string') {
    data = await download(source, { what: 'Model' }); folder = new URL('.', new URL(source, base)).href;
  } else data = typeof source?.arrayBuffer === 'function' ? await source.arrayBuffer() : ArrayBuffer.isView(source) ? source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength) : source; // saved bytes (issue 1100)
  const fresh = parse ? await parse(data, folder) : (await new GLTFLoader().parseAsync(data, folder)).scene;
  if (Number.isFinite(textureLimit)) fitModelTextures(fresh, textureLimit); // the same size as at the start (issue 585)
  const SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap'], pictures = new Map();
  fresh.traverse(o => { for (const m of [o.material].flat()) if (m) for (const slot of SLOTS) if (m[slot]?.image) pictures.set(`${m.name}/${slot}`, m[slot].image); });
  const done = new Set(); let count = 0;
  model.traverse(o => { for (const m of [o.material].flat()) if (m) for (const slot of SLOTS) {
    const texture = m[slot], picture = pictures.get(`${m.name}/${slot}`);
    if (!texture || !picture || done.has(texture)) continue;
    done.add(texture); texture.image = picture; texture.needsUpdate = true; count += 1;
  } });
  fresh.traverse(o => { o.geometry?.dispose?.(); for (const m of [o.material].flat()) m?.dispose?.(); });
  return count;
}

// The coach's shading (coach-look.js), on every material of her GLB: the old Luna (one material, 'Luna') as
// Blender's Workbench Studio render; an Avatar GLB (Body, Head, Lashes, LashesBrows), whose texture is already lit,
// in its own colours.
export function prepareCoachMeshes(model) {
  const look = lookForCoach(model);
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
    for (const m of [o.material].flat()) if (m) applyCoachLook(m, look);
  });
  return model;
}

export function guardPointerCapture(element) {
  const own = element.setPointerCapture?.bind(element);
  if (!own) return;
  element.setPointerCapture = id => { try { own(id); } catch { /* the pointer is gone */ } };
}
