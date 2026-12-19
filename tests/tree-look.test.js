// Issue 1188 (「樹的貼圖不夠真實」): every tree, bush and hill plant wears one skin (tree-look.js), and its shader is one that compiles.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { treeSkin } from '../src/coach/roam/tree-look.js';

const read = f => readFileSync(new URL(`../src/coach/roam/${f}`, import.meta.url), 'utf8');

test('issue 1188: every place that grows a tree, a bush or a hill plant puts the one skin on it', () => {
  for (const [file, n] of [['play-world.js', 2], ['play-decor.js', 4], ['town-garden.js', 2], ['town-look.js', 1], ['mountains.js', 1]]) {
    assert.equal((read(file).match(/treeSkin\(/g) || []).length, n, file);
  }
});

test('issue 1188: the skin goes into the shader once, and names nothing GLSL keeps for itself (「patch」 hid every tree)', () => {
  const m = treeSkin(new THREE.MeshStandardMaterial(), 'leaves'), shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  m.onBeforeCompile(shader);
  assert.match(shader.vertexShader, /vTreePos = position;/); assert.match(shader.fragmentShader, /treeNoise\(/);
  const RESERVED = ['patch', 'sample', 'filter', 'input', 'output', 'common', 'partition', 'active', 'superp', 'buffer', 'resource', 'subroutine', 'noise', 'half', 'fixed', 'cast', 'namespace', 'using', 'packed', 'goto', 'inline', 'external', 'interface', 'long', 'short', 'double', 'unsigned', 'template', 'this', 'class', 'union', 'enum', 'typedef', 'sizeof', 'static', 'volatile', 'public', 'precise', 'shared', 'coherent', 'restrict', 'readonly', 'writeonly'];
  const own = readFileSync(new URL('../src/coach/roam/tree-look.js', import.meta.url), 'utf8').match(/`[\s\S]*?`/g).join('\n');
  for (const word of RESERVED) assert.doesNotMatch(own, new RegExp(`\\b(float|vec3|int)\\s+([^;]*,\\s*)?${word}\\b`), word);
  assert.equal(m.customProgramCacheKey(), 'yoga2-tree-1');
});
