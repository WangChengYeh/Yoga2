// The second coach in a show (beach partner, NOVA, the wrestling foe) is a copy of the same model:
// she gets other clothes colours (the person, 2026-12-11: 「兩個相同的教練，衣服至少換個顏色」).
// Luna's clothes are painted in her one texture, among skin and hair, so a texel is recoloured when
// it is on the body (chest and shoulders: top; hips and legs: bottoms, by the bone that moves it)
// and looks like cloth there: muted and not bright (skin is bright and peach, hair is saturated).
const TOP = new Set(['Spine', 'Spine1', 'Spine2', 'LeftShoulder', 'RightShoulder']);
const LEGS = new Set(['Hips', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg']);
const rgb = hex => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];

/** Recolours a cloned model's clothes; returns a function that frees what it made. */
export function dressTwin(THREE, model, { top = 0x2e8bd8, legs = 0x1f3f8f } = {}) {
  const made = [];
  model.traverse(o => {
    if (!o.isSkinnedMesh || !o.geometry?.attributes.skinIndex) return;
    const g = o.geometry.clone(), index = g.attributes.skinIndex, weight = g.attributes.skinWeight, bones = o.skeleton.bones;
    const region = new Float32Array(index.count * 2);
    for (let i = 0; i < index.count; i++) {
      let best = 0; for (let k = 1; k < 4; k++) if (weight.getComponent(i, k) > weight.getComponent(i, best)) best = k;
      const name = bones[index.getComponent(i, best)]?.name || '';
      region[i * 2] = TOP.has(name) ? 1 : 0; region[i * 2 + 1] = LEGS.has(name) ? 1 : 0;
    }
    g.setAttribute('clothRegion', new THREE.BufferAttribute(region, 2));
    const m = (Array.isArray(o.material) ? o.material[0] : o.material).clone();
    m.onBeforeCompile = shader => {
      shader.uniforms.clothTop = { value: new THREE.Vector3(...rgb(top)) };
      shader.uniforms.clothLegs = { value: new THREE.Vector3(...rgb(legs)) };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 clothRegion;\nvarying vec2 vCloth;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCloth = clothRegion;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 clothTop;\nuniform vec3 clothLegs;\nvarying vec2 vCloth;')
        .replace('#include <map_fragment>', `#include <map_fragment>
        {
          vec3 s = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(1.0 / 2.2));      // the texel as painted (sRGB)
          float hi = max(s.r, max(s.g, s.b)), lo = min(s.r, min(s.g, s.b)), sat = hi > 0.0 ? (hi - lo) / hi : 0.0;
          float cloth = (1.0 - smoothstep(0.2, 0.28, sat)) * (1.0 - smoothstep(0.74, 0.82, hi));
          float lum = dot(s, vec3(0.299, 0.587, 0.114));
          vec3 topC = clothTop * clamp(lum / 0.55, 0.0, 1.5), legC = clothLegs * clamp(lum / 0.22, 0.0, 1.8);
          float onTop = cloth * step(0.5, vCloth.x), onLegs = cloth * step(0.5, vCloth.y);
          vec3 painted = mix(mix(s, topC, onTop), legC, onLegs);
          diffuseColor.rgb = pow(painted, vec3(2.2));
        }`);
    };
    m.customProgramCacheKey = () => `twin-cloth-${top}-${legs}`;
    o.geometry = g; o.material = m; made.push(g, m);
  });
  return () => made.forEach(x => x.dispose());
}
