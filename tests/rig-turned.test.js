// A coach imported facing any way is turned to the front camera. The rest of how she stands: rig.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { loadCharacter, position } from './helpers/character.js';

test('issue 2148: orientation: default and rotated imported assets face the front camera', async () => {
  for (const yaw of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
    const model = await loadCharacter(); model.rotation.y = yaw;
    prepareStandingCoach(model);
    const forward = position(model, 'LeftToeBase').sub(position(model, 'LeftFoot'))
      .add(position(model, 'RightToeBase').sub(position(model, 'RightFoot')));
    assert.ok(forward.z > 0, 'feet face the +Z front camera');
    assert.ok(Math.abs(forward.x) < 1e-5, 'no sideways default orientation');
    assert.ok(position(model, 'Head').y - position(model, 'LeftFoot').y > 1.2, 'orientation preserves vertical stance');
  }
});
