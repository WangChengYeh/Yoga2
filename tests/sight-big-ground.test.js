// issue 1969: 沙灘排球's show stood still about a second at its end on the phone: each look at her, and each point of the pet's seat, sent a
// ray through all 832 000 triangles of the sand. sight.js now asks only the stretches of a mesh the line goes through; nothing it says may
// change. Asked of the real beach (its textures and scanned things left out: no network, no canvas here), against three.js's own answer.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { lineIsClear, seesHer, solids, HER } from '../src/show-kit/sight.js';
import { SEATS } from '../src/coach/roam/pet-follow.js';

// What lineIsClear was before: every triangle of everything.
const all = Object.assign(new THREE.Raycaster(), { camera: new THREE.PerspectiveCamera() });
const hides = o => { const m = [o.material].flat()[0]; return Boolean(m && m.visible && m.blending !== THREE.AdditiveBlending && !(m.transparent && m.opacity < .03)); };
function plainly(from, to, things, { short = 0, deep = true } = {}) {
  const far = from.distanceTo(to); all.set(from, new THREE.Vector3().subVectors(to, from).normalize()); all.near = .02; all.far = Math.max(.03, far - short);
  return !all.intersectObjects(things, deep).some(h => { if (h.object.isSprite || !hides(h.object)) return false; for (let o = h.object; o; o = o.parent) if (!o.visible) return false; return true; });
}
const drawing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : drawing), apply: () => drawing, set: () => true });
async function beach() {
  const was = globalThis.document; globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => drawing, addEventListener() {}, removeEventListener() {} }), createElementNS: () => { throw new Error('no pictures'); } };
  try { const { default: shore } = await import('../src/venues/shore.js'); const place = await shore.build({ THREE, quality: 'high' }); place.group.updateMatrixWorld(true); return place; } finally { globalThis.document = was; }
}
const place = await beach(), things = solids(place.group), V = (...a) => new THREE.Vector3(...a);
const sand = things.reduce((m, o) => ((o.geometry.index?.count || 0) > (m.geometry.index?.count || 0) ? o : m));

test('issue 1969: every line of sight and every seat on the real beach gets the answer it had', () => {
  assert.ok(sand.geometry.index.count / 3 > 800000, 'the whole sand is here');
  let clear = 0, blocked = 0; const same = (from, to, list, how) => { const now = lineIsClear(from, to, list, how); assert.equal(now, plainly(from, to, list, how), `${from.toArray()} → ${to.toArray()}`); now ? clear++ : blocked++; };
  // As settleAt asks: the lesson's camera before her, wherever the show left her; beside the net, the palms, the hut, low on the sand.
  for (const [x, z] of [[-3, 5.6], [4.6, -.9]]) for (const [cx, cy, cz] of [[0, 1.1, 4.2], [1.5, .3, 3]]) for (const [w, h] of [HER[0], HER[4]]) same(V(x + cx, cy, z + cz), V(x + w, h, z), things, { short: .3 });
  // As the pet's seat asks: straight down, each mesh alone.
  for (const s of SEATS.slice(0, 3)) for (const low of [.08, -.2]) same(V(s.x - 3, 2.5, s.z + 5.6), V(s.x - 3, low, s.z + 5.6), [sand], { deep: false });
  // Along the bumps of the sand, where a line only just meets it or not.
  for (let i = 0; i < 8; i++) same(V(-8 + i * .7, .03 + (i % 5) * .012, 6), V(-7 + i * .5, .01 + (i % 3) * .01, -3 + i * .2), [sand]);
  assert.ok(clear > 2 && blocked > 2, `both answers are asked for: ${clear} clear, ${blocked} not`);
});
test('issue 1969: turned, stretched and moved, a big mesh answers as before; drawn in part, posed or changed it does too', () => {
  const g = new THREE.TorusKnotGeometry(1, .3, 200, 24), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); m.position.set(.4, 1, -.3); m.rotation.set(.5, 1.1, .2); m.scale.set(1.4, -.6, 2); m.updateMatrixWorld(true);
  let n = 0, seed = 7; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647 * 8 - 4, both = why => { let hit = 0; for (let i = 0; i < 60; i++) { const a = V(r(), r(), r()), b = V(r(), r(), r()), now = lineIsClear(a, b, [m]); assert.equal(now, plainly(a, b, [m]), why); hit += !now; } n += hit; };
  both('turned'); assert.ok(n > 5); g.attributes.position.array.forEach((v, i, all) => { all[i] = v * 1.5; }); g.attributes.position.needsUpdate = true; g.computeBoundingSphere(); g.computeBoundingBox(); both('its points moved');
  g.setDrawRange(300, 6000); both('drawn in part'); assert.deepEqual({ ...g.drawRange }, { start: 300, count: 6000 }); g.setDrawRange(0, Infinity); both('whole'); assert.deepEqual({ ...g.drawRange }, { start: 0, count: Infinity }, 'left as it was');
});
test('issue 1969: a line looks at a small part of the sand', () => {
  let asked = 0; const own = THREE.Mesh.prototype._computeIntersections; THREE.Mesh.prototype._computeIntersections = function (...a) { asked += Math.min(this.geometry.drawRange.count, (this.geometry.index || this.geometry.attributes.position).count) / 3; return own.apply(this, a); };
  try { lineIsClear(V(-3, 2.5, 5.6), V(-3, .08, 5.6), [sand]); assert.ok(asked < 5000, `down: ${asked} triangles`); asked = 0; seesHer(V(-3, 1.1, 9.8), { x: -3, z: 5.6 }, [sand]); assert.ok(asked < 40000, `six looks at her: ${asked} triangles`); }
  finally { THREE.Mesh.prototype._computeIntersections = own; }
});
