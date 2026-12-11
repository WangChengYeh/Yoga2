// The second coach in a show (beach partner, NOVA, the wrestling foe) is a copy of the same model:
// she gets other clothes colours (the person, 2026-12-11: 「兩個相同的教練，衣服至少換個顏色」).
// Luna's clothes are painted in her one texture, among skin and hair, so a texel is recoloured when
// it is on the body (chest and shoulders: top; hips and legs: bottoms, by the bone that moves it)
// and looks like cloth there: not warm (skin and hair are hue 0–55°) and not white.
const TOP = new Set(['Spine', 'Spine1', 'Spine2', 'LeftShoulder', 'RightShoulder']);
const LEGS = new Set(['Hips', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg']);
const HEAD = new Set(['Head', 'Neck']);
const rgb = hex => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];

/**
 * Recolours a cloned model's clothes, and makes her look like another person: her hair colour
 * (`hair`, a colour) and her skin tone (`skin`, a factor per channel), so a show's second person
 * is not Luna again (the person, 2026-12-12: 「兩個比賽的對手都是同一個人」). Returns a function
 * that frees what it made.
 */
export function dressTwin(THREE, model, { top = 0x2e8bd8, legs = 0x1f3f8f, hair = null, skin = [1, 1, 1] } = {}) {
  const made = [];
  model.traverse(o => {
    if (!o.isSkinnedMesh || !o.geometry?.attributes.skinIndex) return;
    const g = o.geometry.clone(), index = g.attributes.skinIndex, weight = g.attributes.skinWeight, bones = o.skeleton.bones;
    const region = new Float32Array(index.count * 3);
    for (let i = 0; i < index.count; i++) {
      let best = 0; for (let k = 1; k < 4; k++) if (weight.getComponent(i, k) > weight.getComponent(i, best)) best = k;
      const name = bones[index.getComponent(i, best)]?.name || '';
      region[i * 3] = TOP.has(name) ? 1 : 0; region[i * 3 + 1] = LEGS.has(name) ? 1 : 0; region[i * 3 + 2] = HEAD.has(name) ? 1 : 0;
    }
    g.setAttribute('clothRegion', new THREE.BufferAttribute(region, 3));
    const m = (Array.isArray(o.material) ? o.material[0] : o.material).clone();
    m.onBeforeCompile = shader => {
      shader.uniforms.clothTop = { value: new THREE.Vector3(...rgb(top)) };
      shader.uniforms.clothLegs = { value: new THREE.Vector3(...rgb(legs)) };
      shader.uniforms.hairColor = { value: new THREE.Vector3(...rgb(hair ?? 0)) };
      shader.uniforms.hairOn = { value: hair == null ? 0 : 1 };
      shader.uniforms.skinTone = { value: new THREE.Vector3(...skin) };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 clothRegion;\nvarying vec3 vCloth;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCloth = clothRegion;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 clothTop;\nuniform vec3 clothLegs;\nuniform vec3 hairColor;\nuniform float hairOn;\nuniform vec3 skinTone;\nvarying vec3 vCloth;')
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
          float warm = smoothstep(0.0, 0.015, h) * (1.0 - smoothstep(0.14, 0.17, h)) * smoothstep(0.08, 0.14, sat);
          float cloth = (1.0 - warm) * (1.0 - smoothstep(0.82, 0.9, hi));
          float lum = dot(s, vec3(0.299, 0.587, 0.114));
          vec3 topC = clothTop * clamp(lum / 0.55, 0.0, 1.5), legC = clothLegs * clamp(lum / 0.22, 0.0, 1.8);
          float onTop = cloth * step(0.5, vCloth.x), onLegs = cloth * step(0.5, vCloth.y);
          // Hair: on the head and neck, the warm texels that are deep and dark (auburn); skin there is
          // light. Everything else warm is skin, toned by skinTone.
          float hairy = step(0.5, vCloth.z) * warm * smoothstep(0.36, 0.46, sat) * (1.0 - smoothstep(0.5, 0.62, hi));
          vec3 hairC = hairColor * clamp(lum / 0.28, 0.0, 1.7);
          vec3 toned = mix(s, clamp(s * skinTone, 0.0, 1.0), warm * (1.0 - hairy));
          vec3 painted = mix(mix(mix(toned, hairC, hairy * hairOn), topC, onTop), legC, onLegs);
          diffuseColor.rgb = pow(painted, vec3(2.2));
        }`);
    };
    m.customProgramCacheKey = () => `twin-cloth3-${top}-${legs}-${hair}-${skin.join(',')}`;
    o.geometry = g; o.material = m; made.push(g, m);
  });
  return () => made.forEach(x => x.dispose());
}
