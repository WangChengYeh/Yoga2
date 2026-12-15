// The real pose model's output on a real half-body photo (scripts/analyze-pose-photo.py),
// passed through the app's own skeleton code.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {aiSkeleton} from '../src/coach/watch/skeleton.js';
const dir=process.env.YOGA_POSE_PHOTO_OUTPUT||'test-results/pose-photo';
const meta=JSON.parse(readFileSync(join(dir,'result.json'),'utf8'));
test('the real photo and model output match the repository input and the camera frame size',()=>{
  const input=readFileSync('tests/fixtures/half-body-portrait.jpg');
  assert.equal(createHash('sha256').update(input).digest('hex'),meta.sourceSha256);
  assert.deepEqual([meta.width,meta.height],[384,512]);assert.equal(meta.landmarks.length,1);
});
test('real pose output draws visible upper-body AI bones and excludes offscreen hips/legs/feet',()=>{
  const pose=aiSkeleton(meta.landmarks);assert.ok(pose.edges.length>=3,'upper-body AI bones must be visible');
  assert.ok(pose.points[0]&&pose.points[11]&&pose.points[12]);
  for(const i of [23,24,25,26,27,28,29,30,31,32])assert.equal(pose.points[i],null,`offscreen joint ${i} must not be invented`);
  assert.ok(pose.edges.every(([a,b])=>pose.points[a]&&pose.points[b]));
});
