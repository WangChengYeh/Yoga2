// Scene helpers of the Avatar demos (WangChengYeh/Avatar demo/scan.js @ fdd5300), the parts the
// ported venues use. Textures come from the shows' asset folder (scripts/pack-shows.mjs); when a
// file is missing the material is a plain colour, as in the demos.
import * as THREE from 'three';
// Yoga2: the packed assets' folder (public/shows/pool/ → shows/pool/ in the built page).
// The page says where the shows' files are (GitHub Pages serves the repo root: ./public/shows/).
export const SHOWS_URL = globalThis.document?.documentElement?.dataset?.showsUrl || './shows/';
export let AT = `${SHOWS_URL}pool/`;
export const setAssetBase = base => { AT = base; };
const tl = new THREE.TextureLoader(), quiet = p => p.catch(() => null), TEX = {};
export const rnd = (seed) => { let s = seed * 9301 + 49297; return () => { s = (s * 16807 + 11) % 2147483647; return s / 2147483647; }; };

export async function load({ tex = [], models = [] }) {
  const jobs = [];
  for (const n of tex) { TEX[n] ||= {}; for (const k of ['diff', 'nor', 'arm']) jobs.push(quiet(tl.loadAsync(`${AT}tex/${n}_${k}.jpg`)).then((t) => { if (!t) return; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (k === 'diff') t.colorSpace = THREE.SRGBColorSpace; TEX[n][k] = t; })); }
  // Yoga2: no scanned models yet (the arena uses none); `models` is accepted and ignored.
  await Promise.all(jobs);
}

export function mat(name, { rep = [1, 1], color = 0xffffff, plain = 0x777777, normal = 1, ...o } = {}) {
  const t = TEX[name] || {}, r = (x) => { if (!x) return null; const c = x.clone(); c.repeat.set(...rep); c.needsUpdate = true; return c; };
  if (!t.diff) return new THREE.MeshStandardMaterial({ color: plain, roughness: .9, ...o });
  const arm = r(t.arm); return new THREE.MeshStandardMaterial({ color, map: r(t.diff), normalMap: r(t.nor), normalScale: new THREE.Vector2(normal, normal), aoMap: arm, roughnessMap: arm, metalnessMap: arm, roughness: 1, metalness: arm ? 1 : 0, ...o });
}

export function boxUV(geo, m = 1) { const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); const [u, v] = ay >= ax && ay >= az ? [p.getX(i), p.getZ(i)] : ax >= az ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)]; uv[2 * i] = u / m; uv[2 * i + 1] = v / m; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g; }

// Yoga2: the scanned sky as light is not packed yet (step 2 measures size first): no-op.
export async function light() { return null; }
