// All distances in metres. Same strict penetration tolerance as Body Lab's sweep.
import { Box3, Ray, Triangle, Vector3 } from 'three';
const EPS = .00005;
const ray = new Ray(), hit = new Vector3(), tmp = new Vector3();
function crosses(a, b) {
  for (let j = 0; j < 3; j++) {
    const p = a.v[j], q = a.v[(j + 1) % 3];
    const d = tmp.subVectors(p, b.v[0]).dot(b.n), e = tmp.subVectors(q, b.v[0]).dot(b.n);
    if (Math.min(d,e) > -EPS || Math.max(d,e) < EPS) continue;
    ray.origin.copy(p); ray.direction.subVectors(q,p).normalize();
    if (ray.intersectTriangle(...b.v, false, hit) && hit.distanceTo(p) > EPS && hit.distanceTo(q) > EPS) return true;
  }
  return false;
}
export function face(ids, points, part) {
  const v = ids.map(i => points[i]), tri = new Triangle(...v);
  return { ids, v, part, tri, n: tri.getNormal(new Vector3()), box: new Box3().setFromPoints(v) };
}
export function contact(faces) {
  let gap = Infinity, crossings = 0;
  for (let i = 0; i < faces.length; i++) {
    const a = faces[i], near = a.box.clone().expandByScalar(.005);
    for (let j = 0; j < i; j++) {
      const b = faces[j];
      if (!near.intersectsBox(b.box) || a.ids.some(k => b.ids.includes(k))) continue;
      if (crosses(a,b) || crosses(b,a)) crossings++;
      if (a.part * b.part !== -1) continue;
      for (const p of a.v) gap = Math.min(gap, b.tri.closestPointToPoint(p,tmp).distanceTo(p));
      for (const p of b.v) gap = Math.min(gap, a.tri.closestPointToPoint(p,tmp).distanceTo(p));
    }
  }
  return { gap, crossings };
}
// Identify opposing skin by its distance along the original bone, excluding
// the shared knee crease. Test the whole nearby patch for self-intersection.
export function foldedContact(model, pts, knee, rest) {
  const faces = []; let offset = 0;
  model.traverse(m => {
    if (!m.isSkinnedMesh) return;
    const { index, attributes } = m.geometry;
    if (m.material?.name === 'Body') for (let k = 0; k < index.count; k += 3) {
      const i = offset + index.getX(k);
      if (pts[i].distanceToSquared(knee) > .18 ** 2) continue;
      const ids = [i,offset+index.getX(k+1),offset+index.getX(k+2)];
      const part = ids.every(v => rest.shinPatch.has(v)) ? 1 : ids.every(v => rest.thighPatch.has(v)) ? -1 : 0;
      faces.push(face(ids,pts,part));
    }
    offset += attributes.position.count;
  });
  return contact(faces);
}
