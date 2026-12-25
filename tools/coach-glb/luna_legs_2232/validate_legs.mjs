// #2232. Run at the repo root. Check file scope and compare corresponding
// triangles in the same poses. A positive normal dot is an orientation
// check against the source, not proof that two parts never touch.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const fromRoot = name => import(pathToFileURL(resolve(name)));
const { loadCharacter } = await fromRoot('tests/helpers/character.js');
const { prepareStandingCoach } = await fromRoot('src/coach/lesson/rig.js');
const { ALL_LESSONS } = await fromRoot('src/courses/index.js');
const { coachMotionAt } = await fromRoot('src/coach/lesson/course.js');
const [source, output] = process.argv.slice(2);
assert.ok(source && output, 'usage: node validate_legs.mjs <source.glb> <output.glb>');

// Repacking the Body atlas moves later buffer views. Compare payloads by
// view, ignoring only their offsets and the one authorized JPEG length.
// verify_knees independently reproduces the complete JPEG from the source.
function unpack(bytes) {
  assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
  assert.equal(bytes.readUInt32LE(4), 2);
  assert.equal(bytes.readUInt32LE(8), bytes.length);
  const end = 20 + bytes.readUInt32LE(12);
  assert.equal(bytes.readUInt32LE(end) + end + 8, bytes.length);
  const json = JSON.parse(bytes.subarray(20, end).toString());
  const bin = bytes.subarray(end + 8);
  assert.equal(json.buffers.length, 1);
  assert.equal(json.buffers[0].byteLength, bin.length);
  const views = json.bufferViews.map(view => {
    assert.equal(view.buffer, 0);
    const start = view.byteOffset ?? 0;
    const data = bin.subarray(start, start + view.byteLength);
    assert.equal(data.length, view.byteLength);
    delete view.byteOffset;
    return data;
  });
  delete json.buffers[0].byteLength;
  delete json.bufferViews[json.images[0].bufferView].byteLength;
  return { json, views };
}
const { json: doc, views: originalViews } = unpack(readFileSync(source));
const { json: out, views: updatedViews } = unpack(readFileSync(output));
assert.deepEqual(out, doc, 'changed the scene, materials, accessor layout or rig');
const body = doc.meshes[0].primitives.find(p => doc.materials[p.material].name === 'Body');
const count = doc.accessors[body.attributes.POSITION].count;
function viewIndex(name) {
  const acc = doc.accessors[body.attributes[name]];
  assert.equal(acc.type, 'VEC3');
  assert.equal(acc.componentType, 5126);
  assert.equal(acc.count, count);
  assert.equal(acc.byteOffset ?? 0, 0);
  assert.equal(originalViews[acc.bufferView].length, count * 12);
  return acc.bufferView;
}
const pView = viewIndex('POSITION'), nView = viewIndex('NORMAL'), atlas = doc.images[0].bufferView;
for (const [i, data] of originalViews.entries()) {
  if (i === pView || i === nView) continue;
  if (i === atlas) assert.ok(!data.equals(updatedViews[i]), 'missing knee shading');
  else assert.ok(data.equals(updatedViews[i]), 'unexpected change to view ' + i);
}
const vectors = views => Buffer.concat([views[pView], views[nView]]);
const before = vectors(originalViews), after = vectors(updatedViews);
const copy = Buffer.from(before);
const pos = 0, normal = count * 12;
const changed = new Set(), seam = new Map();
let duplicates = 0;
for (let i = 0; i < count; i++) {
  const p = pos + i*12, n = normal + i*12, y = before.readFloatLE(p + 4);
  if (y <= .147 || y >= .650) continue;
  if (!before.subarray(p,p+12).equals(after.subarray(p,p+12)) ||
      !before.subarray(n,n+12).equals(after.subarray(n,n+12))) changed.add(i);
  after.copy(copy, p, p, p+4);
  after.copy(copy, p+8, p+8, p+12);
  after.copy(copy, n, n, n+12);
  const original = before.toString('hex', p, p+12);
  const current = after.toString('hex', p, p+12);
  if (seam.has(original)) {
    assert.equal(seam.get(original), current, 'a seam split');
    duplicates++;
  }
  seam.set(original, current);
}
assert.ok(changed.size > 0 && copy.equals(after), 'empty change or edited outside the exposed legs');

async function reader(file) {
  const model = await loadCharacter(file);
  model.updateMatrixWorld(true);
  let mesh;
  model.traverse(o => {
    if (o.isSkinnedMesh && o.geometry.attributes.position.count === count) {
      assert.ok(!mesh, 'ambiguous Body mesh');
      mesh = o;
    }
  });
  assert.ok(mesh, 'missing Body mesh');
  const ids = Array.from(mesh.geometry.index.array), faces = [];
  for (let i = 0; i < ids.length; i += 3) {
    const face = ids.slice(i,i+3);
    if (!face.some(id => changed.has(id))) continue;
    for (const id of face) {
      const y = mesh.geometry.attributes.position.getY(id);
      assert.ok(y > .122 && y < .685, 'touched a foot or hem triangle');
    }
    faces.push(face);
  }
  const used = [...new Set(faces.flat())];
  const pose = prepareStandingCoach(model);
  function sample(id, t, motion) {
    pose(t,id,motion);
    model.updateMatrixWorld(true);
    const points = [];
    for (const i of used) {
      points[i] = mesh.getVertexPosition(i, model.position.clone()).applyMatrix4(mesh.matrixWorld);
    }
    return faces.map(([i,j,k]) => points[j].clone().sub(points[i]).cross(points[k].clone().sub(points[i])));
  }
  return { faces, sample };
}

const a = await reader(source), b = await reader(output);
assert.deepEqual(a.faces, b.faces);
const distinct = new Set();
let minDot = Infinity, minAreaRatio = Infinity, holds = 0, worst;
for (const lesson of Object.values(ALL_LESSONS)) {
  for (const [start, stop] of lesson.holds || []) {
    const t = (start+stop)/2, motion = coachMotionAt(lesson.id,t);
    holds++;
    distinct.add(JSON.stringify(motion));
    const old = a.sample(lesson.id,t,motion), current = b.sample(lesson.id,t,motion);
    for (let i = 0; i < old.length; i++) {
      const p = old[i], q = current[i], dot = p.dot(q)/(p.length()*q.length());
      assert.ok(dot > 0, JSON.stringify({ lesson:lesson.id, t, face:a.faces[i], dot }));
      if (dot < minDot) {
        minDot = dot;
        worst = { lesson:lesson.id, t, face:a.faces[i] };
      }
      minAreaRatio = Math.min(minAreaRatio, q.length()/p.length());
    }
  }
}
assert.ok(holds > 0 && a.faces.length > 0);
console.log(JSON.stringify({ changed:changed.size, duplicates, triangles:a.faces.length, holds,
  distinct:distinct.size, minDot, minAreaRatio, worst }, null, 2));
