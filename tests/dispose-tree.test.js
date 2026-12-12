import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three';
import { disposeTree } from '../src/show-kit/dispose.js';

// The person, 2026-12-12: 「3D 畫面已暫停」 on the iPhone after some levels — each venue left its
// normal, roughness and AO pictures on the graphics card.
test('disposeTree frees every picture a material holds, each once', () => {
  const freed = [];
  const tex = (name) => { const t = new THREE.Texture(); t.name = name; t.addEventListener('dispose', () => freed.push(name)); return t; };
  const shared = tex('map');
  const a = new THREE.MeshStandardMaterial({ map: shared, normalMap: tex('normal'), roughnessMap: tex('rough'), aoMap: tex('ao'), emissiveMap: tex('glow') });
  const b = new THREE.ShaderMaterial({ uniforms: { pic: { value: tex('uniform') } } });
  const root = new THREE.Group();
  root.add(new THREE.Mesh(new THREE.BoxGeometry(), a), new THREE.Mesh(new THREE.BoxGeometry(), [a, b]), new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ map: shared })));
  disposeTree(root);
  assert.deepEqual(freed.sort(), ['ao', 'glow', 'map', 'normal', 'rough', 'uniform']);
});

test('every venue frees with disposeTree, none frees only m.map', () => {
  for (const f of readdirSync('src/venues').filter(f => f.endsWith('.js'))) {
    const s = readFileSync(`src/venues/${f}`, 'utf8');
    if (!/dispose\(\)/.test(s)) continue;
    assert.ok(s.includes('disposeTree('), `${f} uses disposeTree`);
    assert.ok(!/m\.map\?\.dispose/.test(s), `${f} does not free only m.map`);
  }
});

// 看房 on a phone (2026-12-12): its sun's shadow map and its grass and trees' per-copy positions
// stayed on the graphics card after the level.
test('disposeTree frees shadow maps and repeated objects', () => {
  const events = [];
  const root = new THREE.Group(), sun = new THREE.DirectionalLight();
  sun.shadow.map = new THREE.WebGLRenderTarget(4, 4); sun.shadow.map.addEventListener('dispose', () => events.push('shadow'));
  const grass = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 3);
  grass.addEventListener('dispose', () => events.push('copies'));
  root.add(sun, grass);
  disposeTree(root);
  assert.deepEqual(events.sort(), ['copies', 'shadow']);
});

// A venue's sky light (PMREM) is a render target: freeing only its .texture frees nothing in three.js.
test('venues free their sky light by its render target', () => {
  for (const f of ['house.js', 'gym.js', 'street.js']) {
    const src = readFileSync(new URL(`../src/venues/${f}`, import.meta.url), 'utf8');
    assert.match(src, /ENV\.target\??\.dispose\(\)/, f);
    assert.doesNotMatch(src, /ENV\.texture\??\.dispose/, f);
  }
});
