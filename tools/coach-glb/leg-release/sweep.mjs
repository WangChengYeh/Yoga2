import { readFileSync } from 'node:fs';
import { Vector3 as V } from 'three';
import { loadCharacter } from '../../../tests/helpers/character.js';
import { ALL_LESSONS, coachMotionAt } from '../../../src/coach/lesson/course.js';
import { prepareStandingCoach } from '../../../src/coach/lesson/rig.js';

export async function sweep(file, inspect) {
  const model = await loadCharacter(file),
    pose = prepareStandingCoach(model, { easeSkin: true });
  let mesh;
  model.traverse((o) => {
    if (o.isSkinnedMesh && o.material.name === 'Body') mesh = o;
  });
  const { position: p, skinWeight: w, skinIndex: s } = mesh.geometry.attributes,
    idx = mesh.geometry.index.array;
  const labels = Array.from({ length: p.count }, (_, i) => {
    let j = 0;
    for (let k = 1; k < 4; k++) if (w.getComponent(i, k) > w.getComponent(i, j)) j = k;
    return mesh.skeleton.bones[s.getComponent(i, j)].name;
  });
  const slices = [],
    vertices = new Set(),
    pts = labels.map(() => new V());
  for (const side of ['Left', 'Right'])
    for (const thigh of [true, false]) {
      const names = [side + 'UpLeg', side + 'Leg', side + 'Foot'];
      const select = labels.map(
        (l, i) => names.some((n) => l.startsWith(n)) && (thigh ? p.getY(i) > 0.452 : p.getY(i) < 0.465),
      );
      const tris = [];
      for (let j = 0; j < idx.length; j += 3) {
        const a = idx[j],
          b = idx[j + 1],
          c = idx[j + 2];
        if (select[a] && select[b] && select[c]) {
          tris.push([a, b, c]);
          vertices.add(a).add(b).add(c);
        }
      }
      const seams = new Map();
      const key = labels.map((_, i) =>
        [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(5)).join(','),
      );
      for (const t of tris)
        for (let k = 0; k < 3; k++) {
          const a = t[k],
            b = t[(k + 1) % 3],
            e = [key[a], key[b]].sort().join('/');
          if (seams.has(e)) seams.delete(e);
          else seams.set(e, [a, b]);
        }
      const band = labels
        .map((_, i) => i)
        .filter((i) => select[i] && Math.abs(p.getY(i) - (thigh ? 0.64 : 0.26)) < 0.036)
        .sort((i, j) => p.getZ(i) - p.getZ(j));
      if (!tris.length || band.length < 20) throw Error('Missing leg geometry ' + side);
      slices.push({ thigh, side, names, tris, seams, front: band.slice(-10), back: band.slice(0, 10) });
    }
  const xyz = labels.map(() => [0, 0, 0]);
  function section({ thigh, side, names, tris, seams, front, back }) {
    const j = names.map((n) => model.getObjectByName(n).getWorldPosition(new V()).multiplyScalar(1000));
    const bend = 180 - (j[0].clone().sub(j[1]).angleTo(j[2].clone().sub(j[1])) * 180) / Math.PI;
    const base = j[thigh ? 0 : 1],
      axis = j[thigh ? 1 : 2].clone().sub(base),
      len = axis.length();
    axis.normalize();
    const z = new V();
    front.forEach((i) => z.add(pts[i]));
    back.forEach((i) => z.sub(pts[i]));
    z.addScaledVector(axis, -z.dot(axis)).normalize();
    const x = axis.clone().cross(z),
      d = new V();
    const cuts = Array.from({ length: 101 }, () => [Infinity, -Infinity, Infinity, -Infinity, 0, 0, 0]);
    for (const i of vertices) {
      d.subVectors(pts[i], base);
      const r = xyz[i];
      r[0] = (d.dot(axis) * 100) / len;
      r[1] = d.dot(x);
      r[2] = d.dot(z);
    }
    for (const tri of tris)
      for (let i = 0; i < 3; i++) {
        const a = xyz[tri[i]],
          b = xyz[tri[(i + 1) % 3]];
        if (a[0] >= b[0]) continue;
        for (let h = Math.max(10, Math.ceil(a[0])); h <= 95 && h < b[0]; h++) {
          const t = (h - a[0]) / (b[0] - a[0]),
            X = a[1] + t * (b[1] - a[1]),
            Z = a[2] + t * (b[2] - a[2]),
            r = cuts[h];
          r[0] = Math.min(r[0], X);
          r[1] = Math.max(r[1], X);
          r[2] = Math.min(r[2], Z);
          r[3] = Math.max(r[3], Z);
          r[4] += X;
          r[5] += Z;
          r[6]++;
        }
      }
    for (const [a, b] of seams.values()) {
      const lo = Math.min(xyz[a][0], xyz[b][0]),
        hi = Math.max(xyz[a][0], xyz[b][0]);
      for (let h = Math.max(10, Math.ceil(lo)); h <= 95 && h < hi; h++) cuts[h][4] = Infinity;
    }
    return [
      side,
      thigh ? 'thigh' : 'calf',
      +bend.toFixed(2),
      cuts
        .slice(10, 96)
        .map((r) =>
          !Number.isFinite(r[4]) ? null : r.slice(0, 4).map((n) => Math.round(n * 100) / 100),
        ),
    ];
  }

  const times = JSON.parse(readFileSync(new URL('./samples.json', import.meta.url), 'utf8'));
  const lessons = Object.values(ALL_LESSONS);
  if (!lessons.length || Object.keys(times).some((id) => !lessons.some((l) => l.id === id)))
    throw Error('Missing lessons');
  for (const l of lessons) {
    const id = l.id;
    const ts = new Set(times[id] || []);
    if (!Number.isFinite(l.duration) || l.duration <= 0) throw Error('Invalid duration ' + id);
    for (const [a, b] of l.holds) ts.add((a + b) / 2);
    for (let t = 0; t <= l.duration; t += 0.5) ts.add(t);
    ts.add(l.duration);
    for (const t of [...ts].sort((a, b) => a - b)) {
      if (t < 0 || t > l.duration) throw Error('Outdated pose time ' + id + ' ' + t);
      pose(t, id, coachMotionAt(id, t));
      model.updateMatrixWorld(true);
      for (const i of vertices)
        mesh.getVertexPosition(i, pts[i]).applyMatrix4(mesh.matrixWorld).multiplyScalar(1000);
      inspect(id, t, slices.map(section));
    }
  }

  // Compare projected widths only. A single photograph cannot give a leg circumference.
  const photos = JSON.parse(readFileSync(new URL('./photos.json', import.meta.url)));
  for (const ref of Object.values(photos)) {
    const { side, id, t, view } = ref;
    pose(t, id, coachMotionAt(id, t));
    model.updateMatrixWorld(true);
    const { names, tris } = slices.find((s) => s.thigh && s.side === side);
    const project = (v) => v.set(view === 'front' ? v.x : -v.z, -v.y, 0);
    const [h, k, a] = names.map((n) =>
      project(model.getObjectByName(n).getWorldPosition(new V()).multiplyScalar(1000)),
    );
    const axis = k.clone().sub(h),
      len = axis.length();
    if (!(len > 1)) throw Error('Foreshortened thigh ' + id);
    axis.normalize();
    const perp = new V(-axis.y, axis.x, 0);
    ref.projectedBend = +((axis.angleTo(a.sub(k)) * 180) / Math.PI).toFixed(1);
    for (const i of vertices) {
      const pt = project(
        mesh.getVertexPosition(i, pts[i]).applyMatrix4(mesh.matrixWorld).multiplyScalar(1000),
      ).sub(h);
      xyz[i][0] = pt.dot(axis) / len;
      xyz[i][1] = pt.dot(perp) / len;
    }
    ref.modelWidths = [0.5, 0.6, 0.7].map((x) => {
      let min = Infinity,
        max = -Infinity;
      for (const tri of tris)
        for (let i = 0; i < 3; i++) {
          const u = xyz[tri[i]],
            v = xyz[tri[(i + 1) % 3]];
          if (u[0] <= x && v[0] > x) {
            const y = u[1] + ((v[1] - u[1]) * (x - u[0])) / (v[0] - u[0]);
            min = Math.min(min, y);
            max = Math.max(max, y);
          }
        }
      if (!(max > min)) throw Error('Invalid projection ' + id);
      return +((max - min) * 100).toFixed(1);
    });
  }
  return photos;
}
