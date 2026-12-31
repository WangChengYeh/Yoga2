import { ShaderChunk } from 'three';
// Luna's look: the same as Blender's Workbench "Studio" render of her GLB, which the person chose
// (2026-12-13: 「這張比較好看」「我們要 match 這張」). Workbench shows the texture's colours under a few
// lights fixed to the view, one even shine (no normal map, no roughness map) and AgX colour. The coach
// is shaded that way in her own shader, so the rooms, the town and the venues keep their lights.
// The numbers were fitted against that render with the same camera: mean error 11.8 of 255 per
// channel over her (51 before), mean colour within 2.
export const STUDIO_LOOK = {
  // Light directions in view space (x right, y up, z toward the viewer) and strengths.
  lights: [[-.6, .8, .8], [.6, .8, .8], [0, -.5, 1]],
  intensities: [.288, .1008, .027],
  ambient: .0386,
  specular: .4,
  shininess: 30,
};
// An Avatar GLB (the ChatGPT avatar, coach since 2026-12-13): its texture is already lit (the photos' light is in
// it), so Studio's lights and AgX on top made her dark (the person: 「燈光太暗，要調」). She shows her texture's own
// colours, with a gentle shade from one light above the view so her form still reads.
// `lift` (issues 532, 535, the person on the iPhone: 「太黑了」「皮膚太黑，因為沒有打燈」): the photos' own shade is in
// the texture, so her sides and legs were dark wherever she is seen from the side (the map, the shows). The dark
// tones are lifted (colour ** lift, lift < 1 raises dark more than light) and the base is higher: a texel of 0.45
// shows 20 % brighter from the side, one of 0.7 about 13 %, and white stays white.
export const BAKED_LOOK = { baked: true, light: [0, .6, 1], base: .95, shade: .12, lift: .85 };

// GLTFLoader copies scene extras into userData. Only the new Luna opts in.
// Keep the tag on the look as well, since show twins clone material.userData.
const SOFT_LOOK = {
  baked: true, portrait: 'luna-soft-v1', lift: .865, base: .52,
  light: [-.68, .48, 1], fill: [.85, .1, .58], rim: [1, .65, -.4],
  keyColor: [.62, .61, .595], fillColor: [.123, .13, .142], rimColor: [.39, .36, .33], sheenColor: [.028, .027, .026],
};

/** The original one-material Luna keeps Studio. Other avatars keep their existing baked light. */
export function lookForCoach(model) {
  if (model.userData?.yoga2CoachLook === SOFT_LOOK.portrait && model.userData.asset !== 'uploaded-glb') return SOFT_LOOK;
  let luna = false; model.traverse(o => { for (const m of [o.material].flat()) if (m?.name === 'Luna') luna = true; });
  return luna ? STUDIO_LOOK : BAKED_LOOK;
}

/** The colour (linear) the baked look gives albedo `c` (linear RGB) with view normal `n`. */
export function bakedShade(c, n, look = BAKED_LOOK, view = [0, 0, 1]) {
  const norm = a => { const l = Math.hypot(...a); return a.map(x => x / l); }, L = norm(look.light); n = norm(n);
  if (look.portrait === SOFT_LOOK.portrait) {
    const dot = v => n[0] * v[0] + n[1] * v[1] + n[2] * v[2];
    const d = dot(L), f = dot(norm(look.fill));
    const broad = (d + Math.sqrt(d * d + .21)) * .477, fill = (f + Math.sqrt(f * f + .42)) * .455;
    const edge = Math.max(dot(norm(look.rim)), 0) ** 3.5;
    const sheen = Math.max(dot(norm(norm(view).map((x, i) => x + L[i]))), 0) ** 15;
    return c.map((x, i) => Math.max(x, 0) ** look.lift * (look.base + look.keyColor[i] * broad + look.fillColor[i] * fill
      + look.rimColor[i] * edge) + look.sheenColor[i] * sheen + .018 * edge);
  }
  const k = look.base + look.shade * Math.max(n[0] * L[0] + n[1] * L[1] + n[2] * L[2], 0);
  return c.map(x => Math.max(x, 0) ** (look.lift ?? 1) * k);
}

const f = x => Number(x).toFixed(4);
const v3 = ([x, y, z]) => { const l = Math.hypot(x, y, z); return `vec3(${f(x / l)}, ${f(y / l)}, ${f(z / l)})`; };

// A broad upper-left light, cooler bounce and a rim, all in view space.
// The smooth falloff across the cheek needs no scene lights or extra shadow passes.
function bakedLight(look) {
  if (look.portrait !== SOFT_LOOK.portrait) return `
        float k = ${f(look.base)} + ${f(look.shade)} * max(dot(n, ${v3(look.light)}), 0.0);
        outgoingLight = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(${f(look.lift ?? 1)})) * k;`;
  const rgb = a => `vec3(${a.map(f).join(', ')})`;
  return `
        vec3 key = normalize(${rgb(look.light)});
        float d = dot(n, key), bounce = dot(n, normalize(${rgb(look.fill)}));
        float broad = (d + sqrt(d * d + 0.21)) * 0.477;
        float fill = (bounce + sqrt(bounce * bounce + 0.42)) * 0.455;
        float sheen = pow(max(dot(n, normalize(normalize(vViewPosition) + key)), 0.0), 15.0);
        float edge = pow(max(dot(n, normalize(${rgb(look.rim)})), 0.0), 3.5);
        vec3 albedo = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(${f(look.lift)}));
        vec3 lit = ${f(look.base)} + ${rgb(look.keyColor)} * broad + ${rgb(look.fillColor)} * fill + ${rgb(look.rimColor)} * edge;
        outgoingLight = albedo * lit + ${rgb(look.sheenColor)} * sheen + 0.018 * edge;`;
}

/** The colour (linear, before AgX) the shader gives a texel of albedo `c` (linear RGB) with view normal `n`, view direction `v`. */
export function studioShade(c, n, v = [0, 0, 1], look = STUDIO_LOOK) {
  const norm = a => { const l = Math.hypot(...a); return a.map(x => x / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  n = norm(n); v = norm(v);
  const out = c.map(x => x * look.ambient);
  look.lights.forEach((L, i) => {
    L = norm(L); const d = Math.max(dot(n, L), 0), h = norm(L.map((x, k) => x + v[k]));
    const s = d > 0 ? Math.max(dot(n, h), 0) ** look.shininess * look.specular * look.intensities[i] : 0;
    for (let k = 0; k < 3; k++) out[k] += c[k] * d * look.intensities[i] + s;
  });
  return out;
}

/** #1746: a base colour factor that only darkens (grey, under white). */
export const isGreyFactor = c => c.r < 1 && Math.abs(c.r - c.g) < 1e-3 && Math.abs(c.r - c.b) < 1e-3;

/** #1787: our coach GLBs' own split (scripts/coach/finish.py): a grey base factor plus the same texture as emission, the two
 *  adding to white, so a plain glTF viewer shows the texture as it is. Only that pair is undone here; an imported GLB's grey
 *  factor on its own is the author's choice and kept. */
const sameImage = (a, b) => Boolean(a && b && (a === b || (a.source && a.source === b.source) || (a.image && a.image === b.image)));
export const isLitSplit = m => Boolean(m?.map && m.color && isGreyFactor(m.color) && sameImage(m.emissiveMap, m.map) && m.emissive
  && Math.abs(m.color.r + m.emissive.r - 1) < .02);

/** Texels of the own colour round every island of the Body texture (about 15 in Luna's), less than half of it for what the filter takes from beside. */
export const ATLAS_MARGIN = 6;

/** Shades a material (once) as Workbench Studio; composes with a shader hook already on it (the show twins'). */
export function applyCoachLook(material, look = STUDIO_LOOK) {
  if (!material || material.userData.coachLook) return material;
  // Keep slanted head UV islands distinct when viewed from across the room.
  if (look.baked && material.name === 'Head' && material.map) material.map.anisotropy = Math.max(material.map.anisotropy || 1, 12);
  // Her body too: a thigh seen aslant had a ragged hem and light dots by the crotch (issue 2949).
  if (look.baked && material.name === 'Body' && material.map) material.map.anisotropy = Math.max(material.map.anisotropy || 1, 8);
  material.userData.coachLook = true; material.userData.coachLookUsed = look;
  material.normalMap = null; material.roughnessMap = null;   // Workbench uses neither
  material.fog = false;   // the same in every scene (issue 454): 夜市's fog starts 4.2 m away and darkened her
  // #1673: the baked texture is already lit; the GLB's base colour factor (0.65 grey on Body, Head and the photo parts)
  // multiplied it again and her skin came out near her clothes' shade. A textured material shows its texture alone;
  // one without (teeth, gums, tongue) keeps its colour, the only colour it has.
  // #1746: only a plain grey factor (r = g = b < 1, Luna's 0.65). An imported GLB's coloured base factor tints its texture on
  // purpose (glTF multiplies them) and is kept.
  if (look.baked && isLitSplit(material)) material.color.setRGB(1, 1, 1);
  const before = material.onBeforeCompile, key = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    before?.call(material, shader, renderer);
    if (look.baked) {
      // With MSAA a pixel centre can lie outside a very thin seam triangle.
      // Interpolate the atlas UV inside its covered samples instead (#1958).
      if (material.map && ['Body', 'Head'].includes(material.name)) {
        for (const stage of ['vertex', 'fragment']) {
          const chunk = 'uv_pars_' + stage, key = stage + 'Shader';
          shader[key] = shader[key].replace('#include <' + chunk + '>', ShaderChunk[chunk].replace('varying vec2 vMapUv;', 'centroid varying vec2 vMapUv;'));
        }
      }
      // A thin triangle folded at the crotch or an armpit asks for a copy of the texture so small that the skin painted beside the
      // shorts is in it: light dots on them (樹式, issue 2949). Never smaller than the islands' own margin of ATLAS_MARGIN texels.
      // three's own lines stay, switched off: the clothes she wears (coach/model/wear.js) and a show's twin put their colours in after them.
      if (material.map && material.name === 'Body') shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#ifdef USE_MAP
        vec2 dx = dFdx(vMapUv), dy = dFdy(vMapUv), texels = vec2(textureSize(map, 0));
        float most = max(length(dx * texels), length(dy * texels)), keep = min(1.0, ${ATLAS_MARGIN.toFixed(1)} / max(most, 1e-6));
        diffuseColor *= textureGrad(map, vMapUv, dx * keep, dy * keep);
        #define OWN_MAP_READ
        #undef USE_MAP
      #endif
      #include <map_fragment>
      #ifdef OWN_MAP_READ
        #define USE_MAP
      #endif`);
      // The texture's own colours, a gentle shade, and no tone mapping (the scene's would darken it again).
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <opaque_fragment>', `{
        vec3 n = normalize(normal);${bakedLight(look)}
      }
      #include <opaque_fragment>`)
        .replace('#include <tonemapping_fragment>', '');
      return;
    }
    const light = (L, i) => `{ vec3 L = ${v3(L)}; float d = max(dot(n, L), 0.0);
        c += diffuseColor.rgb * d * ${f(look.intensities[i])};
        if (d > 0.0) c += vec3(pow(max(dot(n, normalize(L + v)), 0.0), ${f(look.shininess)})) * ${f(look.specular * look.intensities[i])}; }`;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <opaque_fragment>', `{
        vec3 n = normalize(normal), v = normalize(vViewPosition), c = diffuseColor.rgb * ${f(look.ambient)};
        ${look.lights.map(light).join('\n        ')}
        outgoingLight = c;
      }
      #include <opaque_fragment>`)
      // AgX as Blender, whatever the scene's tone mapping; the scene's exposure is taken back out.
      .replace('#include <tonemapping_fragment>', `#if defined( TONE_MAPPING )
        gl_FragColor.rgb = AgXToneMapping(gl_FragColor.rgb / max(toneMappingExposure, 1e-3));
      #endif`);
  };
  const program = (look.portrait === SOFT_LOOK.portrait ? SOFT_LOOK.portrait : look.baked ? 'baked-2' : 'studio-1') + (look.baked && material.name === 'Body' ? '-body-2' : '');
  material.customProgramCacheKey = () => `${key ? key.call(material) : ''}|coach-${program}`;
  material.needsUpdate = true;
  return material;
}
