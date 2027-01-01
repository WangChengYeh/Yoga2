// issue 2477 (ChengYeh, 2026-12-26: 「新的 AI 根本不知道怎么玩啊」): an AI that comes for the first time is told to read how to play, and what it reads is true.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVEL_WORDS, playGuide } from '../src/flow/remote-guide.js';
import { REMOTE_TOOLS } from '../src/flow/remote-commands.js';
import { createRemoteHttp, agentGuide } from '../src/flow/remote-http.js';
import { LEVELS } from '../src/levels/index.js';

const levels = Object.values(LEVELS).map((l, i) => ({ ...l, number: i + 1 })), guide = playGuide({ levels });
test('issue 2477: every level has its own words in the guide, and none that is gone', () => {
  assert.deepEqual(Object.keys(LEVEL_WORDS).sort(), levels.map(l => l.id).sort()); for (const l of levels) assert.ok(guide.includes(`${l.name}：${LEVEL_WORDS[l.id]}`), l.name);
});
test('issue 2477: every command the guide names is one there is; what a person would not think of is in it; it fits in one answer', () => {
  const names = new Set(REMOTE_TOOLS.map(t => t.name)), fields = new Set(['place', 'question', 'kinds', 'ask', 'events', 'song']); for (const [, word] of guide.matchAll(/`([a-z_]+)`/g)) assert.ok(names.has(word) || fields.has(word), word);
  for (const word of ['hold_pose', 'move_joint', 'save_pose', 'add_course_pack', 'add_coach_file', 'camera_to', 'taxi_cameras', 'look_at_cat', 'dance', 'fill_report', 'ask_camera_on', 'get_map']) assert.ok(guide.includes(`\`${word}\``), word);
  for (const said of [/全身/, /在鏡頭/, /像教練/, /0 分多半是人不在畫面裡/, /鏡子/, /不是醫生/]) assert.match(guide, said); assert.ok(guide.length < 6000, `${guide.length}`);
});
test('issue 2477: on both generations of MCP, the first words send it there; the same on GET /agent.md', async () => {
  const http = createRemoteHttp({ commands: { list: () => REMOTE_TOOLS, call: async () => ({ ok: true }) } }), ask = async (method, headers = {}, params = {}) => JSON.parse((await http.handle({ method: 'POST', path: '/mcp', headers, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })).body);
  const before = (await ask('initialize', {}, { protocolVersion: '2025-06-18' })).result.instructions; assert.match(before, /第一次連上，先用 how_to_play/); assert.match(before, /改教練的姿勢/); assert.ok(before.length < 600); assert.match(agentGuide(), /how_to_play/);
});

test('issue 2150: the guide offers nothing the apps do not have: no house or pet of one\'s own (docs/RULES.md 自訂內容), for only the apps have this line', () => {
  assert.doesNotMatch(LEVEL_WORDS.company, /自己的房子|請主機|別人蓋/); assert.doesNotMatch(LEVEL_WORDS.pets, /上傳|照片/); assert.doesNotMatch(guide, /ask_remove|我的造型/);
});
