import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Issue 1783: the Mac app asked for the camera the moment it opened; every other app asks when a lesson first opens it.
test('issue 1783: the Mac app asks for nothing at launch; the page asks when it opens the camera', () => {
  const swift = readFileSync(new URL('../mac/Yoga2/main.swift', import.meta.url), 'utf8');
  assert.doesNotMatch(swift, /requestAccess\(for:/, 'no camera or microphone request at launch');
  assert.match(swift, /requestMediaCapturePermissionFor/, 'the page still gets the camera when it asks');
  assert.match(swift, /userPreferredCamera = own/, 'the Mac\'s own camera is still preferred (Continuity Camera)');
});
