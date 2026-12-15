import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const path = 'public/models/pose_landmarker_lite.task';
const url = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const expected = '59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a';
const digest = (data) => createHash('sha256').update(data).digest('hex');
let data;
try { data = await readFile(path); } catch (error) { if (error.code !== 'ENOENT') throw error; }
if (!data || digest(data) !== expected) {
  const response = await fetch(url, { signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw new Error(`Pose model download failed: HTTP ${response.status}`);
  data = Buffer.from(await response.arrayBuffer());
  if (digest(data) !== expected) throw new Error('Pose model checksum mismatch');
  await mkdir('public/models', { recursive: true });
  await writeFile(path, data);
}
console.log('Pose Landmarker Lite model verified (SHA-256).');

// The face model, for the mouth only (src/coach/watch/mouth-activity.js: the microphone is listened to only while the mouth moves).
{
  const path = 'public/models/face_landmarker.task';
  const url = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
  const expected = '64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff';
  let data;
  try { data = await readFile(path); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (!data || digest(data) !== expected) {
    const response = await fetch(url, { signal: AbortSignal.timeout(60000) });
    if (!response.ok) throw new Error(`Face model download failed: HTTP ${response.status}`);
    data = Buffer.from(await response.arrayBuffer());
    if (digest(data) !== expected) throw new Error('Face model checksum mismatch');
    await writeFile(path, data);
  }
  console.log('Face Landmarker model verified (SHA-256).');
}
