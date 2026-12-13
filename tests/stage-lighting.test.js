import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { setupStageLighting, STAGE_LIGHTS } from '../src/stage-lighting.js';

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

test('the coach is lit like the person\'s render: neutral tone mapping, little flat fill, skin detail at .45 (2026-12-13)', async () => {
  const { prepareCoachMeshes, COACH_NORMAL_SCALE } = await import('../src/practice-scene.js');
  assert.equal(STAGE_LIGHTS.toneMapping, 'NeutralToneMapping');
  assert.ok(STAGE_LIGHTS.hemisphere.intensity <= .25 && STAGE_LIGHTS.environmentIntensity <= .4, 'flat light washes the body out');
  assert.ok(STAGE_LIGHTS.key.intensity / (STAGE_LIGHTS.fill.intensity + STAGE_LIGHTS.hemisphere.intensity) >= 6, 'key must dominate so the body has shape');
  const root = new THREE.Group(), material = new THREE.MeshStandardMaterial({ normalMap: new THREE.Texture() });
  material.normalScale.set(.35, .35); root.add(new THREE.Mesh(new THREE.BoxGeometry(), material));
  prepareCoachMeshes(root);
  assert.equal(material.normalScale.x, COACH_NORMAL_SCALE); assert.equal(COACH_NORMAL_SCALE, .45);
});

test('coach look (the person\'s render, 2026-12-13): glossy shorts, satin top, even skin with a sheen; hair is not glossed as shorts', async () => {
  const { lookTexel, applyCoachLook } = await import('../src/coach-look.js');
  const { prepareCoachMeshes } = await import('../src/practice-scene.js');
  const skin = lookTexel(.93, .72, .6), pink = lookTexel(.95, .62, .58), shorts = lookTexel(.13, .13, .14), top = lookTexel(.62, .58, .57), hair = lookTexel(.36, .2, .12);
  assert.ok(skin.warm > .9 && skin.cloth < .1 && Math.abs(skin.roughness - .51) < .03, JSON.stringify(skin));
  const spread = (a, b) => Math.abs(a.color[1] / a.color[0] - b.color[1] / b.color[0]);
  assert.ok(spread(skin, pink) < Math.abs(.72 / .93 - .62 / .95) * .6, 'pink blotches are evened toward the skin tone');
  assert.ok(shorts.cloth > .9 && shorts.dark > .9 && shorts.roughness < .4 && shorts.color[0] > .25, JSON.stringify(shorts));
  assert.ok(top.cloth > .9 && top.dark < .1 && Math.abs(top.roughness - .575) < .03, JSON.stringify(top));
  assert.ok(hair.cloth < .1 && hair.roughness > .4, 'hair is warm: skin sheen, not the shorts\' gloss');
  const root = new THREE.Group(), m = new THREE.MeshStandardMaterial({ name: 'Luna' }); root.add(new THREE.Mesh(new THREE.BoxGeometry(), m));
  prepareCoachMeshes(root);
  const shader = { fragmentShader: new THREE.MeshStandardMaterial().onBeforeCompile && THREE.ShaderLib.standard.fragmentShader, vertexShader: '', uniforms: {} };
  m.onBeforeCompile(shader);
  assert.match(shader.fragmentShader, /lookCloth/); assert.match(shader.fragmentShader, /roughnessFactor = mix\(roughnessFactor, want/);
  assert.equal(applyCoachLook(m), m, 'applied once');
});

test('the studio background stays light (the person, 2026-12-13: 「背景不要深色」)', async () => {
  const { readFile } = await import('node:fs/promises');
  const css = await readFile(new URL('../src/style.css', import.meta.url), 'utf8');
  const rule = css.match(/\.studio\{[^}]*\}/)[0], colours = [...rule.matchAll(/#([0-9a-f]{6})/gi)].map(m => parseInt(m[1], 16));
  for (const c of colours) assert.ok(((c >> 16) + ((c >> 8) & 255) + (c & 255)) / 3 > 180, rule);
});
