import test from 'node:test';
import assert from 'node:assert/strict';
import { createPicture } from '../src/devices/display/picture.js';

// Issue 834: a paused show, the system took the graphics memory and gave it back: nothing was on the screen until 繼續.
test('issue 834: a frame that is gone from the screen is owed until it is drawn', () => {
  const drawn = [], picture = createPicture({ render: () => drawn.push(1), setSize() {}, setPixelRatio() {} });
  assert.equal(picture.owes, false);
  picture.setSize(390, 700); assert.equal(picture.owes, true, 'a new size empties it'); picture.draw(); assert.equal(picture.owes, false);
  picture.wiped(2); picture.wiped(); picture.draw(); assert.equal(picture.owes, true); picture.draw(); assert.equal(picture.owes, false);
  picture.draw(); assert.equal(drawn.length, 4);
});
test('issue 834: everything paused, the frame loop still draws an owed frame, and no other', async () => {
  const { readFile } = await import('node:fs/promises'), app = await readFile('src/app.js', 'utf8');
  assert.match(app, /if \(pause\.reasons\.includes\('menu'\)\) \{ lastPlay = 0; whoMoves\(\);[^\n]*if \(picture\.owes \|\| camera\.matrixWorld\.elements\.some\([^\n]*picture\.draw\(scene, camera\); \} return; \}/ /* and a frame where the person moved the camera (「暫停也可以動鏡頭」) */);
  assert.match(app, /restored: \(\) => \{[\s\S]{0,400}picture\.wiped\(2\)/);
});
