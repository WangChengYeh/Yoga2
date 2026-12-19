// The trees' skin (issue 1188: 「樹的貼圖不夠真實」): leaves in clumps, each clump of many leaves, lit on top and dark in
// the gaps between them, some yellower; bark in furrows that run up the trunk. Worked out on the graphics card from where
// each point is on its own tree (metres), so that every tree, of any shape and however it is placed, wears the same skin,
// and nothing is fetched. One owner: every tree in the town, its garden and the hills (docs/MODULES.md).
// kind: 'leaves', 'bark' or 'auto' (one material for a whole plant, coloured by its corners: green is leaves, brown is bark,
// anything else is left as it is: a stone).

const KIND = { auto: 0, leaves: 1, bark: 2 };
const NOISE = `
varying vec3 vTreePos;
float treeHash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float treeNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(treeHash(i), treeHash(i + vec3(1, 0, 0)), f.x), mix(treeHash(i + vec3(0, 1, 0)), treeHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(treeHash(i + vec3(0, 0, 1)), treeHash(i + vec3(1, 0, 1)), f.x), mix(treeHash(i + vec3(0, 1, 1)), treeHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}`;
const SKIN = kind => `
{
  vec3 p = vTreePos; vec3 c = diffuseColor.rgb; int kind = ${kind};
  if (kind == 0) kind = c.g > c.r * 1.08 && c.g > c.b ? 1 : c.r > c.g * 1.1 && c.r > c.b * 1.25 ? 2 : 3;
  if (kind == 1) {
    float clump = treeNoise(p * 2.6), leaf = treeNoise(p * 13. + clump * 2.), fine = treeNoise(p * 37.);
    float lit = .58 + .3 * clump + .36 * smoothstep(.3, .78, leaf) + .14 * fine;
    float gap = smoothstep(.22, .05, leaf) * .35;
    diffuseColor.rgb = c * (lit - gap);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, 1.08, .78), smoothstep(.55, .9, clump) * .6);
  } else if (kind == 2) {
    float furrow = treeNoise(vec3(p.x * 18., p.y * 2.2, p.z * 18.)), grain = treeNoise(p * vec3(40., 9., 40.)), blotch = treeNoise(p * 3.);
    diffuseColor.rgb = c * (.62 + .42 * smoothstep(.25, .7, furrow) + .14 * grain) * (.88 + .24 * blotch);
  }
}`;

/** The skin on a tree's material (MeshStandardMaterial); kind as above. The material, for chaining. */
export function treeSkin(material, kind = 'auto') {
  const k = KIND[kind] ?? 0;
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTreePos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTreePos = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>${NOISE}`).replace('#include <color_fragment>', `#include <color_fragment>${SKIN(k)}`);
  };
  material.customProgramCacheKey = () => `yoga2-tree-${k}`;
  material.userData.treeSkin = kind;
  return material;
}
