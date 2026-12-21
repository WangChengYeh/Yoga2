// issue 1670 (6): exports nobody used. Gone, and kept gone.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as layout from '../src/coach/roam/level-layout.js';
import * as mapView from '../src/devices/stage-camera/map-view.js';
test('issue 1670: level-layout has no blockAt, map-view no NEAREST', () => {
  assert.equal('blockAt' in layout, false); assert.equal('NEAREST' in mapView, false);
});
