// Issue 984: what is said to a show works the show, not the lesson behind it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseShowPhrase } from '../src/coach/talk/coach-tools.js';

test('a show\'s buttons, said', () => {
  for (const [name, words] of Object.entries({ show_pause: ['暫停', '先暫停一下', '停一下', '等一下', '停下來'], show_resume: ['繼續', '好，繼續', '繼續吧', '開始', '接著演'], show_skip: ['跳過', '跳過表演', '我不想看了', '直接上課', '去做瑜伽'], show_photo: ['拍照', '幫我拍照', '拍張照片', '拍一張照片', '拍照吧'], show_faster: ['快一點', '快點', '講快一點'] }))
    for (const said of words) assert.equal(parseShowPhrase(said)?.name, name, said);
  for (const said of ['回地圖', '你好', '慢一點', '下一個動作', '停車場在哪', '我想從旁邊看教練', '拍手', '開始的時候是誰', '']) assert.equal(parseShowPhrase(said), null, said);
});

test('each does what its button does, and nothing outside a show', async () => {
  const { createShowSaid, SHOW_PAUSE } = await import('../src/flow/show-said.js'), log = []; let phase = 'show', ended = false, can = false;
  const said = createShowSaid({ phase: () => phase, player: { waitsForTap: false }, photo: { view: { get can() { return can; } }, press: w => log.push(w) }, game: () => ({ view: { ended, acting: false } }), pause: { hold: r => log.push('hold ' + r), release: r => log.push('release ' + r) }, dispatch: e => log.push(e.type), render() {} });
  assert.ok(said('show_pause')); assert.ok(said('show_resume')); assert.match(said('show_photo'), /鐵塔/); can = true; said('show_photo'); said('show_skip'); ended = true; said('show_skip'); assert.equal(said('show_faster'), null);
  assert.deepEqual(log, ['hold ' + SHOW_PAUSE, 'release ' + SHOW_PAUSE, 'take', 'skip', 'show-done']); phase = 'lesson'; assert.equal(said('show_pause'), null); assert.equal(log.length, 5); assert.equal(said('go_level'), null);
});
