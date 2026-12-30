// Sample all lesson holds plus peak joint excursions, including transitions.
// All distances in mm. No angle excludes a triangle from these checks.

import { Ray, Vector3 } from 'three';
import { loadCharacter } from '../../../tests/helpers/character.js';
import { bentCoach } from '../../../tests/helpers/bent-body.js';

export async function kneeContacts(file, samples, baseline) {
  const model = await loadCharacter(file),
    coach = bentCoach(model);
  coach.stand();
  let mesh;
  model.traverse((o) => {
    if (o.isSkinnedMesh && o.material.name === 'Body') mesh = o;
  });
  const {
    index,
    attributes: { position, skinWeight, skinIndex },
  } = mesh.geometry;
  const points = Array.from({ length: position.count }, () => new Vector3());
  const parts = points.map((_, i) => {
    let j = 0;
    for (let k = 1; k < 4; k++) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, j)) j = k;
    return mesh.skeleton.bones[skinIndex.getComponent(i, j)].name.replace(/Hand.*/, 'Hand');
  });
  const faces = [],
    edges = new Map();
  for (let i = 0; i < index.count; i += 3) {
    const ids = Array.from(index.array.slice(i, i + 3)),
      f = {
        ids,
        p: ids.map((j) => points[j]),
        normal: new Vector3(),
        part: parts[ids[0]],
        neighbors: [],
      };
    for (let j = 0; j < 3; j++) {
      const a = ids[j],
        b = ids[(j + 1) % 3],
        k = Math.min(a, b) * points.length + Math.max(a, b);
      if (edges.has(k)) f.neighbors.push(edges.get(k));
      edges.set(k, f);
    }
    faces.push(f);
  }
  const ray = new Ray(),
    hit = new Vector3(),
    tmp = new Vector3();
  // Strict edge crossings only. Tangencies, seams and coplanar contact are excluded.
  function crosses(f, g) {
    for (let j = 0; j < 3; j++) {
      const a = f.p[j],
        b = f.p[(j + 1) % 3];
      const d = tmp.subVectors(a, g.p[0]).dot(g.normal),
        e = tmp.subVectors(b, g.p[0]).dot(g.normal);
      if (Math.min(d, e) > -0.05 || Math.max(d, e) < 0.05) continue;
      ray.origin.copy(a);
      ray.direction.subVectors(b, a).normalize();
      if (
        ray.intersectTriangle(...g.p, false, hit) &&
        hit.distanceTo(a) > 0.05 &&
        hit.distanceTo(a) < a.distanceTo(b) - 0.05
      )
        return true;
    }
    return false;
  }
  function measure(rest = false) {
    points.forEach((p, i) =>
      mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld).multiplyScalar(1000),
    );
    const grid = new Map(),
      regions = new Map();
    function region(key) {
      if (!regions.has(key)) regions.set(key, { fold: 0, compressed: 0, stretched: 0, crossings: 0 });
      return regions.get(key);
    }
    for (const f of faces) {
      const [a, b, c] = f.p;
      f.normal.subVectors(b, a).cross(tmp.subVectors(c, a));
      const area = f.normal.length() / 2;
      if (!Number.isFinite(area)) throw Error('Invalid skinned surface');
      if (rest) f.area = area;
      f.normal.normalize();
      const r = region(f.part);
      if (f.area >= 1) {
        if (area < 0.35 * f.area) r.compressed++;
        if (area > 2 * f.area) r.stretched++;
        for (const g of f.neighbors)
          if (g.area >= 1 && area > 0)
            r.fold = Math.max(r.fold, (f.normal.angleTo(g.normal) * 180) / Math.PI);
      }
      for (const k of ['x', 'y', 'z']) {
        f[k] = Math.min(a[k], b[k], c[k]);
        f[k + '1'] = Math.max(a[k], b[k], c[k]);
      }
      // Each pair is tested in its first shared cell only.
      for (let x = Math.floor(f.x / 20); x <= Math.floor(f.x1 / 20); x++)
        for (let y = Math.floor(f.y / 20); y <= Math.floor(f.y1 / 20); y++)
          for (let z = Math.floor(f.z / 20); z <= Math.floor(f.z1 / 20); z++) {
            const key = x * 1e6 + y * 1000 + z;
            if (!grid.has(key)) grid.set(key, []);
            const cell = grid.get(key);
            for (const g of cell) {
              if (f.x > g.x1 || g.x > f.x1 || f.y > g.y1 || g.y > f.y1 || f.z > g.z1 || g.z > f.z1)
                continue;
              if (
                Math.max(f.x, g.x) < x * 20 ||
                Math.max(f.y, g.y) < y * 20 ||
                Math.max(f.z, g.z) < z * 20
              )
                continue;
              if (f.ids.some((i) => g.ids.includes(i))) continue;
              if (crosses(f, g) || crosses(g, f)) {
                for (const { side, point } of targets)
                  if (
                    [f, g].some((o) => o.part.startsWith(side) && o.part.includes('Leg')) &&
                    hit.distanceTo(point) < 150
                  )
                    count[side]++;
                r.crossings++;
                if (g.part !== f.part) region(g.part).crossings++;
              }
            }
            cell.push(f);
          }
    }
    return regions;
  }

  let targets = [],
    count = {};
  measure(true);

  const rows = [],
    metrics = [],
    issues = [],
    seen = new Set();
  const limits = [10, 5, 5, 10];
  const fields = ['fold', 'compressed', 'stretched', 'crossings'];
  const special = new Map([
    ['y1-squat/13', ['Left', 'Right']],
    ['y1-tree/12', ['Right']],
    ['y1-tree/26', ['Right']],
    ['y1-tree/43', ['Left']],
    ['y1-tree/57', ['Left']],
    ['y1-child/48.5', ['Left', 'Right']],
  ]);
  for (const [id, times] of Object.entries(samples))
    for (const t of times) {
      coach.hold(id, t);
      const sides = special.get(id + '/' + t) || [];
      count = { Left: 0, Right: 0 };
      targets = sides.map((side) => ({ side, point: coach.joint(side + 'Leg') }));
      const regions = measure();
      for (const [part, r] of regions) {
        const key = [id, t, part].join('/');
        if (seen.has(key)) throw Error('Duplicate ' + key);
        seen.add(key);
        const values = [+r.fold.toFixed(1), r.compressed, r.stretched, r.crossings];
        if (!values.every(Number.isFinite)) throw Error('Nonfinite ' + key);
        metrics.push([id, t, part, ...values]);
        if (!baseline[key]) throw Error('Unknown part ' + key);
        values.forEach((v, i) => {
          if (v - baseline[key][i] >= limits[i])
            issues.push(key + ' ' + fields[i] + ' ' + baseline[key][i] + ' -> ' + v);
        });
      }
      for (const side of sides) {
        const fold = regions.get(side + 'LegHalf')?.fold;
        rows.push({ id, t, side, fold: fold == null ? null : +fold.toFixed(1), pairs: count[side] });
      }
    }
  if (seen.size !== Object.keys(baseline).length || seen.size !== 5292)
    throw Error('Incomplete mesh comparison');
  return { rows, mesh: metrics, issues };
}
