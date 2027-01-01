import test from 'node:test';
import assert from 'node:assert/strict';
import { LESSONS, looksRight, SHOWS, SONGS } from './helpers/looks-lists.js';
import { LEVELS } from '../src/levels/index.js';
import { keyPosesOf } from '../src/show-kit/key-poses.js';

// 外型 (docs/RULES.md 「基本檢查」). ChengYeh, 2027-01-01: 「外型在哪個動作需要檢查是 MV 要 MV 訂，是瑜伽需要瑜伽訂，選美需要選美訂」. Each mode says in which poses, in its own data: a
// song and a show in `keyPoses`, a lesson in `checkAt`. This one check reads them all and looks at every coach in them: no arm in the head, the skirt whole and outside the legs.
// Songs that do not say theirs yet. This list only gets shorter (Gemini gives them, docs/RULES.md); a new song without its list does not pass.
const WITHOUT = ['neon-heartbeat', 'sugar-wink', 'moonlight-blossom', 'street-crown', 'disco-flash', 'tropic-sway', 'city-flow', 'neon-groove'];

test('issue 3035: every lesson, show and song says in which poses the looks are checked', () => {
  const listed = (list, seconds) => Array.isArray(list) && list.length > 0 && list.every(([name, t], i) => name && t >= 0 && t <= seconds && (!i || t >= list[i - 1][1]));
  assert.deepEqual(LESSONS.filter((l) => !l.checkAt?.length).map((l) => l.id), [], 'a lesson without');
  for (const level of Object.values(LEVELS)) if (level.show) assert.ok(SHOWS[level.show], `${level.show} is looked at`);
  for (const [id, show] of Object.entries(SHOWS)) { if (id === 'nightclub') continue; if (show.play) for (const act of Object.keys(show.play.acts)) assert.ok(listed(show.actAsShow(act).keyPoses, show.actAsShow(act).seconds), `${id} ${act}`); else assert.ok(listed(show.keyPoses, show.seconds), `${id}: keyPoses, in the order they come`); }
  assert.deepEqual(SONGS.filter((s) => !s.keyPoses).map((s) => s.id).filter((id) => !WITHOUT.includes(id)), [], 'a new song without keyPoses: [[name, second], …]'); assert.deepEqual(WITHOUT.filter((id) => SONGS.find((s) => s.id === id)?.keyPoses), [], 'it says its own now: take it off WITHOUT');
  for (const s of SONGS) if (s.keyPoses) { assert.ok(listed(s.keyPoses, s.duration), `${s.id}: in the order they come, within the song`); for (const part of s.sections) assert.ok(s.keyPoses.some(([, t]) => t >= part.start && t < part.end), `${s.id}: none in the part from ${part.start} s`); }
});
test('issue 3035: a pose of a show is found at the first second she is in it, and not where the show cuts it out', () => {
  const keys = [[0, 'stand'], [2, 'bow'], [4, 'kick'], [6, 'bow'], [8, 'wave']]; assert.deepEqual(keyPosesOf(keys, 10), [['stand', 0], ['bow', 2], ['kick', 4], ['wave', 8]]);
  assert.deepEqual(keyPosesOf(keys, 7, (s) => (s < 1 ? s : s + 3)), [['stand', 0], ['kick', 1], ['bow', 3], ['wave', 5]]);
});
for (const who of ['luna', 'man']) test(`issue 3035: ${who} looks right in every pose the lessons, the shows and the songs name`, () => looksRight(who));
