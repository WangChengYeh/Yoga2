import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createPracticeView } from '../src/devices/stage-camera/practice-view.js';

test('issue 956: without 自動取景 the lesson\'s camera also stays before a wall, with a wider lens, and goes back when there is none', () => {
  const camera = new THREE.PerspectiveCamera(30, .46, .1, 60), stood = []; let far = Infinity;
  const stageCamera = { camera, person: { set() {} }, project() {}, set magnify(k) { camera.zoom = k; }, stand: at => stood.push(at), laid(shot, eyes, { wall } = {}) { const r = 8, most = wall ? wall(eyes, shot.pos, { r }) : r; return { ...shot, r: Math.min(r, most), cut: Math.min(1, most / r) }; } };
  const view = createPracticeView({ document: {}, picture: {}, stageCamera, camera, farthest: (from, pos, wanted) => { assert.ok(from.isVector3 && pos.isVector3); return Math.min(wanted, far); } });
  view.step(); assert.equal(stood.at(-1).r, 8); assert.equal(camera.zoom, 1);
  far = 4; view.step(); assert.equal(stood.at(-1).r, 4); assert.equal(camera.zoom, .5);
  far = Infinity; view.step(); assert.equal(camera.zoom, 1);
});
