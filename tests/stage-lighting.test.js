import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { setupStageLighting, STAGE_LIGHTS } from '../src/stage-lighting.js';

const fakeRenderer = () => ({ shadowMap: {}, toneMappingExposure: 0 });

test('three-point lights: key casts the shadow, rim is behind the coach, fill is weaker than key', () => {
  const scene = new THREE.Scene(); const renderer = fakeRenderer();
  const l = setupStageLighting(THREE, { renderer, scene });
  assert.equal(renderer.toneMapping, THREE.ACESFilmicToneMapping);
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
