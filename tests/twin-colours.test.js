// After Luna's new colours (0.19.122: lavender top, charcoal shorts, dark brown hair) the second person in a show still read
// her clothes by the old ones (coral, yellow): the top counted as white, the shorts as top. Found by the pose sheet (#1648).
import test from 'node:test';
import assert from 'node:assert/strict';
import { paintTexel } from '../src/show-kit/twin.js';

const rgb = (hex, k = 1) => [((hex >> 16) & 255) / 255 * k, ((hex >> 8) & 255) / 255 * k, (hex & 255) / 255 * k];
const TOP = [1, 0, 0], LEGS = [0, 1, 0], HEAD = [0, 0, 1];
test('the second person: Luna\'s lavender top, charcoal shorts and brown hair are each recoloured; skin is not', () => {
  for (const k of [.8, 1]) assert.ok(paintTexel(...rgb(0xc7b6e8, k), TOP).top > .9, `lavender top ×${k}`);
  for (const k of [.8, 1, 1.2]) {
    assert.ok(paintTexel(...rgb(0x3a3a48, k), LEGS).legs > .9, `charcoal shorts ×${k}`);
    const band = paintTexel(...rgb(0x3a3a48, k), TOP); assert.ok(band.legs > .9 && band.top < .1, `the waistband on the spine is the shorts ×${k}`);
  }
  for (const k of [.4, .8, 1]) assert.ok(paintTexel(...rgb(0x3b2a22, k), HEAD).hair > .5, `brown hair ×${k}`);
  for (const skin of [0xe8b896, 0xd9a27e, 0xf1c9ad]) { const s = paintTexel(...rgb(skin), TOP); assert.ok(s.top < .05 && s.legs < .05, `skin ${skin.toString(16)} stays`); assert.ok(paintTexel(...rgb(skin), HEAD).hair < .1, `face ${skin.toString(16)} is not hair`); }
});

test('issue 2116: the cooler stripe above the ear and the wisps change colour, brows and face keep theirs', () => {
  for (const shade of [0x594947, 0x584952, 0x362c2a, 0x606060]) {
    assert.equal(paintTexel(...rgb(shade), HEAD, 'Head').hair, 1);
    assert.equal(paintTexel(...rgb(shade), HEAD, 'LashesBrows', .286).hair, 1);
    assert.equal(paintTexel(...rgb(shade), HEAD, 'LashesBrows', .230).hair, 0);
  }
  for (const skin of [0xe8b896, 0xd9a27e, 0xf1c9ad]) assert.equal(paintTexel(...rgb(skin), HEAD, 'Head').hair, 0);
});

test('issue 2150: with a coach in fur (阿橘) the second one of each show has a coat of its own; a person\'s skin is as given', async () => {
  const THREE = await import('three'), { dressTwin, TWINS } = await import('../src/show-kit/twin.js');
  const tone = (who, twin) => { const g = new THREE.BoxGeometry(), n = g.attributes.position.count, root = new THREE.Group(), bone = new THREE.Bone();
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(n * 4).fill(0), 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Array(n * 4).fill(0).map((_, i) => i % 4 ? 0 : 1), 4));
    const mesh = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial({ name: who })); mesh.add(bone); mesh.bind(new THREE.Skeleton([bone])); root.add(mesh);
    if (who === 'Cat') root.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name: 'Whiskers' })));
    dressTwin(THREE, root, twin); const shader = { fragmentShader: THREE.ShaderLib.standard.fragmentShader, vertexShader: THREE.ShaderLib.standard.vertexShader, uniforms: {} }; mesh.material.onBeforeCompile(shader); return shader.uniforms.skinTone.value.toArray(); };
  const coats = Object.values(TWINS).map((twin) => { assert.deepEqual(tone('Luna', twin), twin.skin || [1, 1, 1]); return tone('Cat', twin); });
  for (const c of coats) assert.ok(Math.max(...c.map((x) => Math.abs(x - 1))) > .3, String(c)); assert.equal(new Set(coats.map(String)).size, 3);
});
