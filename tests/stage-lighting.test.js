import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { setupStageLighting, STAGE_LIGHTS } from '../src/devices/display/lighting.js';

const fakeRenderer = () => ({ shadowMap: {}, toneMappingExposure: 0 });

test('three-point lights: key casts the shadow, rim is behind the coach, fill is weaker than key', () => {
  const scene = new THREE.Scene(); const renderer = fakeRenderer();
  const l = setupStageLighting(THREE, { renderer, scene });
  assert.equal(renderer.toneMapping, THREE.NeutralToneMapping); // warm skin as in the person's render (2026-12-13)
  assert.equal(renderer.shadowMap.enabled, true);
  assert.equal(l.key.castShadow, true); assert.equal(l.fill.castShadow, false); assert.equal(l.rim.castShadow, false);
  assert.ok(l.key.position.z > 0 && l.rim.position.z < 0);
  assert.ok(l.fill.intensity < l.key.intensity);
  assert.equal(l.key.shadow.mapSize.x, STAGE_LIGHTS.key.shadowMap);
  assert.ok(l.floor.receiveShadow);
  assert.equal(scene.children.length, 5);
});

test('low power: smaller shadow map; no environment → brighter sky light instead', () => {
  const scene = new THREE.Scene();
  const l = setupStageLighting(THREE, { renderer: fakeRenderer(), scene, lowPower: true });
  assert.equal(l.key.shadow.mapSize.x, STAGE_LIGHTS.key.lowShadowMap);
  assert.equal(l.environment, null);
  assert.ok(Math.abs(l.hemisphere.intensity - STAGE_LIGHTS.hemisphere.intensity * 3) < 1e-9);
});

test('Luna is shaded as the Blender Workbench Studio render the person chose (2026-12-13)', async () => {
  const { studioShade, applyCoachLook, STUDIO_LOOK } = await import('../src/devices/display/coach-look.js');
  const { prepareCoachMeshes } = await import('../src/devices/display/scene.js');
  const skin = [.55, .33, .25];
  const front = studioShade(skin, [0, 0, 1]), side = studioShade(skin, [1, 0, .15]), below = studioShade(skin, [0, -1, .1]);
  assert.ok(front[0] > side[0] * 1.3, 'the sides of the body fall into shade, as in the render');
  assert.ok(side[0] > below[0], 'lit from above');
  assert.ok(front[0] > front[1] && front[1] > front[2], 'the texture\'s skin colour stays');
  const shine = studioShade([.02, .02, .02], [-.3, .4, .87]), matte = studioShade([.02, .02, .02], [0, -.6, .8]);
  assert.ok(shine[0] > matte[0] * 3, 'black shorts get a highlight');
  const root = new THREE.Group(), m = new THREE.MeshStandardMaterial({ name: 'Luna', normalMap: new THREE.Texture(), roughnessMap: new THREE.Texture() });
  root.add(new THREE.Mesh(new THREE.BoxGeometry(), m)); prepareCoachMeshes(root);
  assert.equal(m.normalMap, null); assert.equal(m.roughnessMap, null);
  assert.equal(m.fog, false, 'a venue\'s fog does not change her (issue 454: every scene)');
  const shader = { fragmentShader: THREE.ShaderLib.standard.fragmentShader, vertexShader: '', uniforms: {} };
  m.onBeforeCompile(shader);
  assert.match(shader.fragmentShader, /outgoingLight = c;/); assert.match(shader.fragmentShader, /AgXToneMapping\(gl_FragColor\.rgb/);
  assert.equal(applyCoachLook(m), m); assert.equal(STUDIO_LOOK.lights.length, 3);
});

test('a show twin (a copy of Luna) keeps her recolouring and gets her shading', async () => {
  const { dressTwin, TWINS } = await import('../src/show-kit/twin.js');
  const { prepareCoachMeshes } = await import('../src/devices/display/scene.js');
  const bone = new THREE.Bone(), g = new THREE.BoxGeometry(); const n = g.attributes.position.count;
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(n * 4).fill(0), 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Array(n * 4).fill(0).map((_, i) => i % 4 ? 0 : 1), 4));
  const mesh = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial({ name: 'Luna' })); mesh.add(bone); mesh.bind(new THREE.Skeleton([bone]));
  const root = new THREE.Group(); root.add(mesh); prepareCoachMeshes(root);
  dressTwin(THREE, root, TWINS.beach);
  const shader = { fragmentShader: THREE.ShaderLib.standard.fragmentShader, vertexShader: THREE.ShaderLib.standard.vertexShader, uniforms: {} };
  mesh.material.onBeforeCompile(shader);
  assert.match(shader.fragmentShader, /clothTop/); assert.match(shader.fragmentShader, /outgoingLight = c;/);
});

test('the studio background stays light (the person, 2026-12-13: 「背景不要深色」)', async () => {
  const { readFile } = await import('node:fs/promises');
  const css = await readFile(new URL('../src/style.css', import.meta.url), 'utf8');
  const rule = css.match(/\.studio\{[^}]*\}/)[0], colours = [...rule.matchAll(/#([0-9a-f]{6})/gi)].map(m => parseInt(m[1], 16));
  for (const c of colours) assert.ok(((c >> 16) + ((c >> 8) & 255) + (c & 255)) / 3 > 180, rule);
});

test('the chosen Luna picture and the programs that make and check it are in the repo (2026-12-13)', async () => {
  const { readFile, stat } = await import('node:fs/promises');
  const u = p => new URL('../' + p, import.meta.url);
  assert.ok((await stat(u('docs/images/luna-front-studio.jpg'))).size > 20000);
  const py = await readFile(u('scripts/render-luna-front.py'), 'utf8');
  for (const s of ["'BLENDER_WORKBENCH'", "light = 'STUDIO'", "color_type = 'TEXTURE'", "'ORTHO'"]) assert.ok(py.includes(s), s);
  const pkg = JSON.parse(await readFile(u('package.json'), 'utf8'));
  assert.equal(pkg.scripts['test:luna-front'], 'node scripts/compare-luna-front.mjs');
  assert.match(await readFile(u('docs/LUNA_FRONT_RENDER.md'), 'utf8'), /render-luna-front\.py/);
});

test('「燈光太暗，要調」(2026-12-13): an Avatar GLB coach shows her lit texture in its own colours, the old Luna keeps Studio', async () => {
  const { bakedShade, lookForCoach, applyCoachLook, BAKED_LOOK, STUDIO_LOOK, studioShade } = await import('../src/devices/display/coach-look.js');
  const avatar = new THREE.Group(), body = new THREE.MeshStandardMaterial({ name: 'Body' }), head = new THREE.MeshStandardMaterial({ name: 'Head' });
  avatar.add(new THREE.Mesh(new THREE.BoxGeometry(), body), new THREE.Mesh(new THREE.BoxGeometry(), head));
  assert.equal(lookForCoach(avatar), BAKED_LOOK);
  const luna = new THREE.Group(); luna.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name: 'Luna' })));
  assert.equal(lookForCoach(luna), STUDIO_LOOK);
  const skin = [.7, .45, .35], front = bakedShade(skin, [0, 0, 1]), side = bakedShade(skin, [1, 0, .1]);
  assert.ok(front[0] > skin[0] * 1.0 && front[0] < skin[0] * 1.2, `her front keeps the texture's brightness or a little more (${front[0].toFixed(3)} for ${skin[0]})`);
  assert.ok(side[0] >= skin[0] * .95 && side[0] < front[0], 'the sides a little darker, never dim');
  // Issues 532, 535 (「太黑了」「皮膚太黑，因為沒有打燈」): the texture's dark tones are lifted, most where it is darkest.
  const dark = bakedShade([.45, .3, .22], [1, 0, .1]), old = .45 * .88;
  assert.ok(dark[0] > old * 1.18, `a dark skin texel seen from the side is at least 18 % brighter than before (${dark[0].toFixed(3)} against ${old.toFixed(3)})`);
  assert.ok(bakedShade([1, 1, 1], [1, 0, .1])[0] <= 1, 'white does not burn out from the side');
  assert.ok(front[0] > studioShade(skin, [0, 0, 1])[0] * 1.5, 'much brighter than Studio on the same texel');
  const shader = { fragmentShader: THREE.ShaderLib.standard.fragmentShader, vertexShader: '', uniforms: {} };
  applyCoachLook(body, BAKED_LOOK); body.onBeforeCompile(shader);
  assert.match(shader.fragmentShader, /outgoingLight = pow\(max\(diffuseColor\.rgb, vec3\(0\.0\)\), vec3\(0\.8500\)\) \* k;/);
  assert.doesNotMatch(shader.fragmentShader, /tonemapping_fragment|AgXToneMapping\(gl_FragColor/, 'no tone mapping darkens her again');
});

test('issue 1673: the baked look shows a textured material\'s texture alone (the GLB\'s 0.65 grey made her skin near her clothes\' shade); an untextured one keeps its colour', async () => {
  const { applyCoachLook, BAKED_LOOK, STUDIO_LOOK } = await import('../src/devices/display/coach-look.js');
  const map = new THREE.Texture(), body = new THREE.MeshStandardMaterial({ name: 'Body', map, color: new THREE.Color(.65, .65, .65), emissiveMap: map, emissive: new THREE.Color(.35, .35, .35) });
  const teeth = new THREE.MeshStandardMaterial({ name: 'Teeth', color: new THREE.Color(.8, .77, .7) });
  applyCoachLook(body, BAKED_LOOK); applyCoachLook(teeth, BAKED_LOOK);
  assert.deepEqual(body.color.toArray(), [1, 1, 1]);
  assert.deepEqual(teeth.color.toArray().map(x => +x.toFixed(2)), [.8, .77, .7]);
  const studio = new THREE.MeshStandardMaterial({ name: 'Luna', map, color: new THREE.Color(.65, .65, .65) });
  applyCoachLook(studio, STUDIO_LOOK);
  assert.equal(+studio.color.r.toFixed(2), .65, 'the old Studio look is not touched');
});

// issue 1746: #1673 set every textured coach material's base colour to white, so an imported GLB's coloured baseColorFactor
// (glTF multiplies it with the texture) was lost. Only a plain grey factor (Luna's 0.65) is reset now.
test('issue 1746: an imported GLB with a coloured baseColorFactor keeps it; Luna\'s grey 0.65 is set to white', async () => {
  const { applyCoachLook, isGreyFactor } = await import('../src/devices/display/coach-look.js');
  const look = { baked: true, base: .8, shade: .2, light: [0, 0, 1] }, map = new THREE.Texture();
  const tinted = new THREE.MeshStandardMaterial({ map, color: new THREE.Color().setRGB(1, .6, .4) });
  applyCoachLook(tinted, look); assert.deepEqual([tinted.color.r, tinted.color.g, tinted.color.b], [1, .6, .4]);
  const grey = new THREE.MeshStandardMaterial({ map, color: new THREE.Color().setRGB(.65, .65, .65), emissiveMap: map, emissive: new THREE.Color().setRGB(.35, .35, .35) });
  applyCoachLook(grey, look); assert.deepEqual([grey.color.r, grey.color.g, grey.color.b], [1, 1, 1]);
  assert.equal(isGreyFactor(new THREE.Color().setRGB(1, 1, 1)), false);
});

// issue 1787: an imported GLB whose author chose a grey base factor (no emission from the same texture) kept it washed to
// white by #1746's rule. Only our own pipeline's grey + emission pair (scripts/coach/finish.py) is undone now.
test('issue 1787: an imported GLB\'s plain grey base factor is kept; our grey + same-texture emission pair turns white', async () => {
  const { applyCoachLook, isLitSplit } = await import('../src/devices/display/coach-look.js');
  const look = { baked: true, base: .8, shade: .2, light: [0, 0, 1] }, map = new THREE.Texture();
  const theirs = new THREE.MeshStandardMaterial({ map, color: new THREE.Color().setRGB(.5, .5, .5) });
  applyCoachLook(theirs, look); assert.deepEqual([theirs.color.r, theirs.color.g, theirs.color.b], [.5, .5, .5]);
  const other = new THREE.MeshStandardMaterial({ map, color: new THREE.Color().setRGB(.65, .65, .65), emissiveMap: new THREE.Texture(), emissive: new THREE.Color().setRGB(.35, .35, .35) });
  assert.equal(isLitSplit(other), false, 'emission from another picture is not our split');
  const ours = new THREE.MeshStandardMaterial({ map, color: new THREE.Color().setRGB(.65, .65, .65), emissiveMap: map, emissive: new THREE.Color().setRGB(.35, .35, .35) });
  applyCoachLook(ours, look); assert.deepEqual([ours.color.r, ours.color.g, ours.color.b], [1, 1, 1]);
});

test('issue 1787: Luna, 阿橘 and 阿中 are all our grey + emission split, so they still show their texture alone', async () => {
  const { readFileSync } = await import('node:fs');
  const { isLitSplit } = await import('../src/devices/display/coach-look.js');
  for (const f of ['public/models/luna-v2.glb', 'public/coaches/orange.glb', 'public/coaches/man.glb']) {
    const d = readFileSync(f), json = JSON.parse(d.subarray(20, 20 + d.readUInt32LE(12)).toString()), tex = {};
    const texture = (i) => (tex[i] ??= new THREE.Texture());   // GLTFLoader: one texture index, one Texture
    const grey = json.materials.filter((m) => { const c = m.pbrMetallicRoughness?.baseColorFactor; return m.pbrMetallicRoughness?.baseColorTexture && c && c[0] < 1 && c[0] === c[1] && c[1] === c[2]; })
      .map((m) => new THREE.MeshStandardMaterial({ map: texture(m.pbrMetallicRoughness.baseColorTexture.index), color: new THREE.Color().setRGB(...m.pbrMetallicRoughness.baseColorFactor.slice(0, 3)),
        emissiveMap: m.emissiveTexture ? texture(m.emissiveTexture.index) : null, emissive: new THREE.Color().setRGB(...(m.emissiveFactor || [0, 0, 0])) }));
    assert.ok(grey.length > 0 && grey.every(isLitSplit), `${f}: every grey textured part is our split`);
  }
});

test('issue 2207: Luna’s soft key lights the upper left cheek and preserves the other side and the chin shadow', async () => {
  const { bakedShade, lookForCoach, BAKED_LOOK } = await import('../src/devices/display/coach-look.js');
  const { readFileSync } = await import('node:fs');
  const bytes = readFileSync('public/models/luna-v2.glb');
  const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
  const model = new THREE.Group();
  model.userData = gltf.scenes[gltf.scene ?? 0].extras ?? {};
  assert.equal(lookForCoach(model).portrait, 'luna-soft-v1', 'the shipped model opts into soft lighting');
  const look = lookForCoach(model), skin = [.7, .45, .35];
  const red = (x, y, z) => bakedShade(skin, [x, y, z], look)[0];
  const left = red(-.68, .48, 1), front = red(0, 0, 1), right = red(.68, .48, 1);
  assert.ok(left < 1 && left > front && front > right && right > .6, 'a broad key with fill on the far cheek');
  assert.ok(red(0, -1, .1) < right, 'the underside of the chin still falls into shade');
  model.userData.asset = 'uploaded-glb';
  assert.equal(lookForCoach(model), BAKED_LOOK, 'an upload keeps its own baked colours even with copied extras');
});

test('issue 2207: the same soft shader covers Luna’s head, lip patch, teeth and neck, including a cloned show look', async () => {
  const { applyCoachLook, BAKED_LOOK } = await import('../src/devices/display/coach-look.js');
  const { prepareCoachMeshes } = await import('../src/devices/display/scene.js');
  const model = new THREE.Group();
  model.userData.yoga2CoachLook = 'luna-soft-v1';
  const materials = ['Head', 'LipPhoto', 'LipPatch', 'Teeth', 'TeethPhoto', 'Body'].map(name => new THREE.MeshStandardMaterial({ name }));
  model.add(new THREE.Mesh(new THREE.BoxGeometry(), materials));
  prepareCoachMeshes(model);
  const copy = materials[0].clone();
  copy.userData.coachLook = false;
  applyCoachLook(copy, copy.userData.coachLookUsed);
  const plain = applyCoachLook(new THREE.MeshStandardMaterial({ name: 'Head' }), BAKED_LOOK);
  for (const m of [...materials, copy]) {
    assert.notEqual(m.customProgramCacheKey(), plain.customProgramCacheKey());
    const shader = { ...THREE.ShaderLib.standard };
    m.onBeforeCompile(shader);
    assert.match(shader.fragmentShader, /outgoingLight = albedo \* lit/);
    assert.doesNotMatch(shader.fragmentShader, /tonemapping_fragment|NaN|undefined/);
    assert.equal(m.fog, false);
  }
});
test('issue 2350: the hall\'s shadow floor gives way to a place\'s own ground at the same height: in 第 2 關 the two flickered on the stones', async () => {
  const { readFileSync } = await import('node:fs'); const src = readFileSync('src/devices/display/lighting.js', 'utf8'); assert.match(src, /new THREE\.ShadowMaterial\(\{ opacity: config\.floorShadow, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 /);
});

test('issue 2949: her body\'s texture is never read smaller than the margin round its islands, and sharp where a thigh is seen aslant', async () => {
  const { applyCoachLook, ATLAS_MARGIN, BAKED_LOOK, STUDIO_LOOK } = await import('../src/devices/display/coach-look.js'), three = await import('three');
  const shown = (name, look) => { const m = new three.MeshStandardMaterial({ name, map: new three.Texture() }); applyCoachLook(m, look); const shader = { vertexShader: '#include <uv_pars_vertex>', fragmentShader: '#include <uv_pars_fragment>\n#include <map_fragment>\n#include <opaque_fragment>\n#include <tonemapping_fragment>' }; m.onBeforeCompile(shader, {}); return { m, code: shader.fragmentShader }; };
  const body = shown('Body', BAKED_LOOK), shoe = shown('Shoe', BAKED_LOOK), old = shown('Body', STUDIO_LOOK);
  assert.match(body.code, /textureGrad\( ?map, vMapUv, dx \* keep, dy \* keep\)/); assert.ok(body.code.includes(`min(1.0, ${ATLAS_MARGIN.toFixed(1)} /`)); assert.ok(ATLAS_MARGIN >= 2 && ATLAS_MARGIN <= 8); assert.ok(body.m.map.anisotropy >= 8);
  for (const other of [shoe, old]) { assert.ok(other.code.includes('#include <map_fragment>')); assert.equal(other.m.map.anisotropy, 1); assert.notEqual(other.m.customProgramCacheKey(), body.m.customProgramCacheKey()); }
});

test('issue 2949: the clothes she wears and a twin\'s colours still go into her body\'s shader, after her texture is read, whichever is put on first', async () => {
  const { applyCoachLook, BAKED_LOOK } = await import('../src/devices/display/coach-look.js'), { createWear } = await import('../src/coach/model/wear.js'), { dressTwin, TWINS } = await import('../src/show-kit/twin.js');
  const { loadCharacter } = await import('./helpers/character.js'), three = await import('three');
  const code = (m) => { const shader = { uniforms: {}, vertexShader: three.ShaderLib.standard.vertexShader, fragmentShader: three.ShaderLib.standard.fragmentShader }; m.onBeforeCompile(shader, {}); return shader.fragmentShader; };
  const bodies = (model) => { const found = []; model.traverse(o => { if (o.isMesh && o.material.name === 'Body') found.push(o.material); }); assert.ok(found.length); return found; };
  const after = (text, colour) => { const read = text.indexOf('textureGrad('), own = text.indexOf('#include <map_fragment>'), at = text.indexOf(colour); assert.ok(read > 0 && read < own && own < at, `${colour}: ${read}, ${own}, ${at}`); assert.ok(text.lastIndexOf('#undef USE_MAP', own) > read && text.indexOf('#define USE_MAP', own) > own); };
  for (const lookFirst of [true, false]) {
    const model = await loadCharacter('public/models/luna-v2.glb'), look = () => { for (const m of bodies(model)) { m.map ??= new three.Texture(); applyCoachLook(m, BAKED_LOOK); } };
    if (lookFirst) look(); createWear(model); if (!lookFirst) look();
    for (const m of bodies(model)) after(code(m), 'onBottom(vWear)');
  }
  const model = await loadCharacter('public/models/luna-v2.glb'); for (const m of bodies(model)) { m.map ??= new three.Texture(); applyCoachLook(m, BAKED_LOOK); }
  dressTwin(three, model, TWINS.beach); for (const m of bodies(model)) after(code(m), 'clothTop * clamp');
});
