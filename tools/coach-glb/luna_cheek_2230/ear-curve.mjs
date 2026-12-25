// Diagnostic only. Reuse the portrait camera of #2207 on each model.
// Look across 6 mm on either side of each point to ignore triangle edges.
import { loadLunaContour, profile } from '../../../tests/helpers/luna-contour.js';
import process from 'node:process';
import console from 'node:console';

for (const path of process.argv.slice(2)) {
  const model = await loadLunaContour(path);
  for (const angle of [0, -0]) {
    const { edge, top, step } = profile(model, angle, .21);
    const span = 6 / step;
    let peak = 0;
    for (let i = (-49 - top) / step; i <= (-15 - top) / step; i++) {
      const up = Math.atan2(edge[i - span] - edge[i], 6);
      const down = Math.atan2(edge[i + span] - edge[i], 6);
      peak = Math.max(peak, Math.abs(up + down) * 180 / Math.PI);
    }
    console.log(path, Object.is(angle, -0) ? 'right' : 'left', peak.toFixed(1) + '°');
  }
}
