// Downloads the larger official Pose Landmarker models (full, heavy) for the
// closed-loop check only; they are not shipped. Cached in .cache/pose-models.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const MODELS = {
  full: '5134a3aad27a58b93da0088d431f366da362b44e3ccfbe3462b3827a839011b1',
  heavy: '64437af838a65d18e5ba7a0d39b465540069bc8aae8308de3e318aad31fcbc7b',
};
const digest = data => createHash('sha256').update(data).digest('hex');
await mkdir('.cache/pose-models', { recursive: true });
for (const [name, expected] of Object.entries(MODELS)) {
  const path = `.cache/pose-models/pose_landmarker_${name}.task`;
  let data; try { data = await readFile(path); } catch { /* not cached */ }
  if (!data || digest(data) !== expected) {
    const url = `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_${name}/float16/1/pose_landmarker_${name}.task`;
    const response = await fetch(url, { signal: AbortSignal.timeout(120000) });
    if (!response.ok) throw new Error(`${name} model download failed: HTTP ${response.status}`);
    data = Buffer.from(await response.arrayBuffer());
    if (digest(data) !== expected) throw new Error(`${name} model checksum mismatch`);
    await writeFile(path, data);
  }
  console.log(`Pose Landmarker ${name} verified (SHA-256).`);
}
