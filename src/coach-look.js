// Luna's look, matched to the person's render (2026-12-13: 「做出像這樣的圖」「差很多」): her one texture
// holds skin, hair and clothes, so each texel is sorted by the same colour rule the show twins use
// (show-kit/twin.js LIMITS): warm texels are skin, the rest on the body is cloth.
//  - skin: evened toward one tone (the bake left pink blotches), a soft sheen (roughness .42);
//  - the dark shorts: lifted from near-black and glossy (roughness .28), as in the render;
//  - the light top: satin (roughness .5).
import { LIMITS } from './show-kit/twin.js';

export const LOOK = { skin: [0.68, 0.545, 0.475], even: .55, skinRoughness: .42, topRoughness: .5, shortsRoughness: .28, shortsLift: 2.3, over: .85 };
const f = x => Number(x).toFixed(4);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** What the shader does to one texel (sRGB 0–1, roughness from the map): the colour and roughness it ends with. */
export function lookTexel(r, g, b, roughness = 1, look = LOOK) {
  const hi = Math.max(r, g, b), lo = Math.min(r, g, b), c = hi - lo, sat = hi > 0 ? c / hi : 0;
  let h = 0; if (c > 1e-4) { h = hi === r ? (((g - b) / c) % 6 + 6) % 6 : hi === g ? (b - r) / c + 2 : (r - g) / c + 4; h /= 6; }
  const warm = smooth(0, LIMITS.hue[0], h) * (1 - smooth(LIMITS.hue[1], LIMITS.hue[2], h)) * smooth(LIMITS.sat[0], LIMITS.sat[1], sat);
  const cloth = (1 - warm) * (1 - smooth(LIMITS.white[0], LIMITS.white[1], hi)), lum = .299 * r + .587 * g + .114 * b;
  let s = [r, g, b];
  const k = look.even * warm * (lum >= .45 ? 1 : 0); s = s.map((v, i) => v + (Math.min(1, look.skin[i] * lum / .62) - v) * k);
  const dark = 1 - smooth(.12, .3, lum); s = s.map(v => v + (v * look.shortsLift - v) * cloth * dark);
  const want = look.skinRoughness + ((look.topRoughness + (look.shortsRoughness - look.topRoughness) * dark) - look.skinRoughness) * cloth;
  return { color: s, roughness: roughness + (want - roughness) * look.over, warm, cloth, dark };
}

/** Puts the look on a material (once); returns it. */
export function applyCoachLook(material, look = LOOK) {
  if (!material || material.userData.coachLook) return material;
  material.userData.coachLook = true;
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
      float lookCloth = 0.0, lookLum = 0.0;
      {
        vec3 s = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(1.0 / 2.2));
        float hi = max(s.r, max(s.g, s.b)), lo = min(s.r, min(s.g, s.b)), c = hi - lo, sat = hi > 0.0 ? c / hi : 0.0, h = 0.0;
        if (c > 1e-4) { h = hi == s.r ? mod((s.g - s.b) / c, 6.0) : hi == s.g ? (s.b - s.r) / c + 2.0 : (s.r - s.g) / c + 4.0; h /= 6.0; }
        float warm = smoothstep(0.0, ${f(LIMITS.hue[0])}, h) * (1.0 - smoothstep(${f(LIMITS.hue[1])}, ${f(LIMITS.hue[2])}, h)) * smoothstep(${f(LIMITS.sat[0])}, ${f(LIMITS.sat[1])}, sat);
        lookCloth = (1.0 - warm) * (1.0 - smoothstep(${f(LIMITS.white[0])}, ${f(LIMITS.white[1])}, hi));
        lookLum = dot(s, vec3(0.299, 0.587, 0.114));
        s = mix(s, min(vec3(${look.skin.map(f).join(', ')}) * (lookLum / 0.62), vec3(1.0)), ${f(look.even)} * warm * step(0.45, lookLum));
        float dark = 1.0 - smoothstep(0.12, 0.3, lookLum);
        s = mix(s, s * ${f(look.shortsLift)}, lookCloth * dark);
        diffuseColor.rgb = pow(s, vec3(2.2));
      }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      {
        float dark = 1.0 - smoothstep(0.12, 0.3, lookLum);
        float want = mix(${f(look.skinRoughness)}, mix(${f(look.topRoughness)}, ${f(look.shortsRoughness)}, dark), lookCloth);
        roughnessFactor = mix(roughnessFactor, want, ${f(look.over)});
      }`);
  };
  material.customProgramCacheKey = () => 'coach-look-1';
  material.needsUpdate = true;
  return material;
}
