// The second coach in a show (beach partner, NOVA, the wrestling foe) is a copy of the same model:
// she gets other clothes colours (the person, 2026-12-11: 「兩個相同的教練，衣服至少換個顏色」).
// Luna's clothes are painted in her one texture, among skin and hair, so a texel is recoloured when
// it is on the body (chest and shoulders: top; hips and legs: bottoms, by the bone that moves it)
// and looks like cloth there: not warm (skin and hair are hue 0–55°) and not white.
// The upper arms carry the top's straps; their skin stays (it is warm).
import { applyCoachLook } from '../devices/display/coach-look.js?v=0.20.140';
const TOP = new Set(['Spine', 'Spine1', 'Spine2', 'LeftShoulder', 'RightShoulder', 'LeftArm', 'RightArm']);
const LEGS = new Set(['Hips', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg']);
const HEAD = new Set(['Head', 'Neck']);

// The one rule, as numbers, for the shader and for the check (scripts/pose-sheet.mjs): skin and
// hair are warm (hue under 0.14–0.17 turns) and saturated; Luna's grey top is saturation 0.09–0.17
// and her skin 0.29 or more, so the saturation edge sits between (it was 0.08–0.14, which left the
// grey top in patches, half recoloured).
// Her skin is hue 0.051–0.071 (measured on the texture); the warm band ends above it.
// Her clothes since 0.19.122 (「換髮型和配色」, measured on luna-v2.glb's texture): a lavender top (hue 0.715–0.78,
// saturation 0.18–0.22, brightness 0.60–0.93), charcoal shorts (hue 0.66–0.73, saturation 0.08–0.23, brightness
// 0.24–0.29) and dark brown hair (saturation 0.40–0.46, brightness 0.11–0.32). White is paler than the top
// (saturation under 0.08–0.14), or the top counted as white and stayed Luna's. `shorts` is the shorts by their colour,
// cool and dark: they are the shorts wherever they are (the waistband lies on the spine; the person: 「排球比賽兩人褲子一樣」).
// [hue rises a→b, falls c→d, saturation from e→f, brightness under g→h]. The pose sheet's check reads the same colours.
export const LIMITS = { hue: [0.015, 0.085, 0.105], shorts: [0.6, 0.64, 0.78, 0.82, 0.04, 0.07, 0.38, 0.46], sat: [0.2, 0.27], white: [0.82, 0.9], whiteSat: [0.08, 0.14], hairSat: [0.3, 0.38], hairHi: [0.5, 0.62], scalp: [0.47, 0.55], strandV: 0.26 };
// The second person of each show (the person, 2026-12-11/12: other clothes, another person). fur: a coach in fur (阿橘) wears no
// clothes to change: the second cat's coat is grey, black or cream; both were the same orange cat.
export const TWINS = {
  beach: { top: 0x2e8bd8, legs: 0x1f3f8f, fur: [0.62, 0.85, 1.4] },                                                        // teammate: sky-blue top, navy shorts
  nova: { top: 0x8e44d6, legs: 0x1fa39a, hair: 0x15110f, skin: [0.78, 0.64, 0.52], fur: [0.42, 0.45, 0.6] },              // NOVA: black hair, tanned; purple top, teal tights
  foe: { top: 0xe0a020, legs: 0x7a1f2b, hair: 0xe3c27a, skin: [1.0, 0.93, 0.9], fur: [1.05, 1.3, 1.9] },                  // the foe: blonde, fair; gold top, maroon tights
};
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** What the shader does to one painted texel (sRGB 0–1) in a region ([top, legs, head], 0 or 1): how much becomes top, legs, hair colour. */
export function paintTexel(r, g, b, [onTop, onLegs, onHead], material = '', v = 0) {
  const hi = Math.max(r, g, b), lo = Math.min(r, g, b), c = hi - lo, sat = hi > 0 ? c / hi : 0;
  let h = 0; if (c > 1e-4) { h = hi === r ? (((g - b) / c) % 6 + 6) % 6 : hi === g ? (b - r) / c + 2 : (r - g) / c + 4; h /= 6; }
  const L = LIMITS, warm = smooth(0, L.hue[0], h) * (1 - smooth(L.hue[1], L.hue[2], h)) * smooth(L.sat[0], L.sat[1], sat);
  // White is bright and pale; her lavender top is bright and a little coloured (saturation 0.18–0.22).
  const cloth = (1 - warm) * (1 - smooth(L.white[0], L.white[1], hi) * (1 - smooth(L.whiteSat[0], L.whiteSat[1], sat)));
  // Head has dark hair (including neutral reflections) and light skin. LashesBrows has
  // two separate bands: brows up to v=.230 and hair cards from v=.286 down.
  const hair = onHead < .5 ? 0 : material === 'Head' ? 1 - smooth(...L.scalp, hi)
    : material === 'LashesBrows' ? Number(v >= L.strandV)
    : warm * smooth(L.hairSat[0], L.hairSat[1], sat) * (1 - smooth(L.hairHi[0], L.hairHi[1], hi));
  const Y = L.shorts, yel = smooth(Y[0], Y[1], h) * (1 - smooth(Y[2], Y[3], h)) * smooth(Y[4], Y[5], sat) * (1 - smooth(Y[6], Y[7], hi)) * (onHead >= .5 ? 0 : 1);
  const body = onTop >= .5 || onLegs >= .5 ? 1 : 0;
  return { top: onTop >= .5 ? cloth * (1 - yel) : 0, legs: cloth * Math.max(body * yel, onTop < .5 && onLegs >= .5 ? 1 : 0), hair, warm };
}
const f = x => x.toFixed(4);
const rgb = hex => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];

/** Per vertex [top, legs, head], 0 or 1, by the bone that moves it most. */
export function twinRegions(mesh) {
  const index = mesh.geometry.attributes.skinIndex, weight = mesh.geometry.attributes.skinWeight, bones = mesh.skeleton.bones;
  const region = new Float32Array(index.count * 3);
  const material = mesh.material?.name, pos = mesh.geometry.attributes.position;
  const detail = /^(Globe[LR]|Cornea[LR]|Lashes|Teeth(Photo)?|Gums|Tongue|Lip(Photo|Patch))$/.test(material);
  for (let i = 0; i < index.count; i++) {
    let best = 0; for (let k = 1; k < 4; k++) if (weight.getComponent(i, k) > weight.getComponent(i, best)) best = k;
    const name = (bones[index.getComponent(i, best)]?.name || '').replace(/(?:Half|Slim)$/, ''); // the rig's half joints (coach/lesson/rig.js) are of the bone they are named for
    // The centre of Luna's face on Head includes dark details such as the nostrils.
    // Use the rest mesh so the boundary follows her when she turns or speaks.
    const face = material === 'Head' && pos.getZ(i) > .035 && Math.abs(pos.getX(i)) < .062 && pos.getY(i) < 1.535;
    region[i * 3] = TOP.has(name) ? 1 : 0; region[i * 3 + 1] = LEGS.has(name) ? 1 : 0; region[i * 3 + 2] = HEAD.has(name) && !face && !detail ? 1 : 0;
  }
  return region;
}

/**
 * Recolours a cloned model's clothes, and makes her look like another person: her hair colour
 * (`hair`, a colour) and her skin tone (`skin`, a factor per channel), so a show's second person
 * is not Luna again (the person, 2026-12-12: 「兩個比賽的對手都是同一個人」). Returns a function
 * that frees what it made.
 */
export function dressTwin(THREE, model, { top = 0x2e8bd8, legs = 0x1f3f8f, hair = null, skin = [1, 1, 1], fur = null } = {}) {
  const made = [];
  if (fur) model.traverse(o => { if ([o.material].flat().some(m => m?.name === 'Whiskers')) skin = fur; });
  model.traverse(o => {
    if (!o.isSkinnedMesh || !o.geometry?.attributes.skinIndex) return;
    const g = o.geometry.clone();
    g.setAttribute('clothRegion', new THREE.BufferAttribute(twinRegions(o), 3));
    const m = (Array.isArray(o.material) ? o.material[0] : o.material).clone();
    const head = m.name === 'Head', strands = m.name === 'LashesBrows' && !!m.map;
    m.onBeforeCompile = shader => {
      shader.uniforms.clothTop = { value: new THREE.Vector3(...rgb(top)) };
      shader.uniforms.clothLegs = { value: new THREE.Vector3(...rgb(legs)) };
      shader.uniforms.hairColor = { value: new THREE.Vector3(...rgb(hair ?? 0)) };
      shader.uniforms.hairOn = { value: hair == null ? 0 : 1 };
      shader.uniforms.skinTone = { value: new THREE.Vector3(...skin) };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 clothRegion;\nvarying vec3 vCloth;\nvarying float vNape;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCloth = clothRegion;\nvNape = (1.0 - smoothstep(1.435, 1.49, position.y)) * (1.0 - smoothstep(-0.050, -0.020, position.z));');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 clothTop;\nuniform vec3 clothLegs;\nuniform vec3 hairColor;\nuniform float hairOn;\nuniform vec3 skinTone;\nvarying float vNape;\nvarying vec3 vCloth;')
        .replace('#include <map_fragment>', `#include <map_fragment>
        {
          vec3 s = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(1.0 / 2.2));      // the texel as painted (sRGB)
          float hi = max(s.r, max(s.g, s.b)), lo = min(s.r, min(s.g, s.b)), sat = hi > 0.0 ? (hi - lo) / hi : 0.0;
          // Skin (and auburn hair) is warm: hue 0–55°. Cloth is everything else on the body: grey and
          // black, and coloured tops such as Luna's pink one (hue about 340°), which the old test
          // (muted only) left as it was, so both fighters wore the same pink (the person, 2026-12-12:
          // 「夜市格鬥兩人衣服一樣」).
          float c = hi - lo, h = 0.0;
          if (c > 1e-4) { h = hi == s.r ? mod((s.g - s.b) / c, 6.0) : hi == s.g ? (s.b - s.r) / c + 2.0 : (s.r - s.g) / c + 4.0; h /= 6.0; }
          float warm = smoothstep(0.0, ${f(LIMITS.hue[0])}, h) * (1.0 - smoothstep(${f(LIMITS.hue[1])}, ${f(LIMITS.hue[2])}, h)) * smoothstep(${f(LIMITS.sat[0])}, ${f(LIMITS.sat[1])}, sat);
          float cloth = (1.0 - warm) * (1.0 - smoothstep(${f(LIMITS.white[0])}, ${f(LIMITS.white[1])}, hi) * (1.0 - smoothstep(${f(LIMITS.whiteSat[0])}, ${f(LIMITS.whiteSat[1])}, sat)));
          float lum = dot(s, vec3(0.299, 0.587, 0.114));
          // Her own clothes' light (0.19.122: the lavender top's luminance about 0.75, the charcoal shorts' 0.23), so the
          // second person's colours keep their folds and come out as bright as given.
          vec3 topC = clothTop * clamp(lum / 0.75, 0.0, 1.5), legC = clothLegs * clamp(lum / 0.23, 0.0, 1.5);
          float yel = smoothstep(${f(LIMITS.shorts[0])}, ${f(LIMITS.shorts[1])}, h) * (1.0 - smoothstep(${f(LIMITS.shorts[2])}, ${f(LIMITS.shorts[3])}, h)) * smoothstep(${f(LIMITS.shorts[4])}, ${f(LIMITS.shorts[5])}, sat) * (1.0 - smoothstep(${f(LIMITS.shorts[6])}, ${f(LIMITS.shorts[7])}, hi)) * (1.0 - step(0.5, vCloth.z));
          float isTop = step(0.5, vCloth.x), isLegs = step(0.5, vCloth.y), body = max(isTop, isLegs);
          float onTop = cloth * isTop * (1.0 - yel), onLegs = cloth * max(body * yel, (1.0 - isTop) * isLegs);
          // Keep the colour fallback for other coaches. Separate the scalp and flyaways on Luna's two atlases.
          float hairMask = ${head ? `1.0 - smoothstep(${f(LIMITS.scalp[0])}, ${f(LIMITS.scalp[1])}, hi)`
            : strands ? `step(${f(LIMITS.strandV)}, vMapUv.y)`
            : `warm * smoothstep(${f(LIMITS.hairSat[0])}, ${f(LIMITS.hairSat[1])}, sat) * (1.0 - smoothstep(${f(LIMITS.hairHi[0])}, ${f(LIMITS.hairHi[1])}, hi))`};
          float hairy = step(0.5, vCloth.z) * hairMask;
          // Blended hair and skin are lighter than the roots. Prevent a gold
          // outline along the nape without muting highlights on the crown.
          float light = clamp(0.48 + 1.9 * lum, 0.0, 1.1);
          vec3 hairC = hairColor * mix(light, min(light, 0.82), vNape);
          vec3 toned = mix(s, clamp(s * skinTone, 0.0, 1.0), warm * (1.0 - hairy));
          vec3 painted = mix(mix(mix(toned, hairC, hairy * hairOn), topC, onTop), legC, onLegs);
          diffuseColor.rgb = pow(painted, vec3(2.2));
        }`);
    };
    m.customProgramCacheKey = () => `twin-cloth7-${head}-${strands}-${top}-${legs}-${hair}-${skin.join(',')}`;
    // A copy of Luna is shaded as she is (coach-look.js), on top of the recolouring.
    if (m.userData.coachLook) { m.userData.coachLook = false; applyCoachLook(m, m.userData.coachLookUsed); }
    o.geometry = g; o.material = m; made.push(g, m, o.skeleton); // and what its bones are kept in on the graphics card: 21 small pictures stayed after every visit
  });
  return () => made.forEach(x => x?.dispose());
}
