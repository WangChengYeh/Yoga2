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
const f = x => Number(x).toFixed(4);
const v3 = ([x, y, z]) => { const l = Math.hypot(x, y, z); return `vec3(${f(x / l)}, ${f(y / l)}, ${f(z / l)})`; };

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

/** Shades a material (once) as Workbench Studio; composes with a shader hook already on it (the show twins'). */
export function applyCoachLook(material, look = STUDIO_LOOK) {
  if (!material || material.userData.coachLook) return material;
  material.userData.coachLook = true;
  material.normalMap = null; material.roughnessMap = null;   // Workbench uses neither
  material.fog = false;   // the same in every scene (issue 454): 夜市's fog starts 4.2 m away and darkened her
  const before = material.onBeforeCompile, key = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    before?.call(material, shader, renderer);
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
  material.customProgramCacheKey = () => `${key ? key.call(material) : ''}|coach-studio-1`;
  material.needsUpdate = true;
  return material;
}
