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
  const { prepareCoachMeshes, COACH_NORMAL_SCALE, COACH_ROUGHNESS } = await import('../src/practice-scene.js');
  assert.equal(STAGE_LIGHTS.toneMapping, 'NeutralToneMapping');
  assert.ok(STAGE_LIGHTS.hemisphere.intensity <= .25 && STAGE_LIGHTS.environmentIntensity <= .4, 'flat light washes the body out');
  assert.ok(STAGE_LIGHTS.key.intensity / (STAGE_LIGHTS.fill.intensity + STAGE_LIGHTS.hemisphere.intensity) >= 6, 'key must dominate so the body has shape');
  const root = new THREE.Group(), material = new THREE.MeshStandardMaterial({ normalMap: new THREE.Texture() });
  material.normalScale.set(.35, .35); root.add(new THREE.Mesh(new THREE.BoxGeometry(), material));
  prepareCoachMeshes(root);
  assert.equal(material.normalScale.x, COACH_NORMAL_SCALE); assert.equal(COACH_NORMAL_SCALE, .45); assert.equal(COACH_ROUGHNESS, .7);
});
