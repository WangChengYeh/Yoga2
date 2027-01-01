// The picture changed, and the AI is told by MCP's own standard (issue 2477): the Events extension, SEP-3415, by polling (flow/remote-events.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRemoteEvents, KEPT } from '../src/flow/remote-events.js';
import { createRemoteHttp, MCP_NOW } from '../src/flow/remote-http.js';

const make = () => {
  let t = 1e12; const at = { screen: { place: '瑜伽館', phase: '', coach: 'Luna', question: '', options: [], screen: '瑜伽館裡。' }, lesson: { playing: false, course: '一', number: 1, name: '上舉', seconds: 0, finished: false } };
  const events = createRemoteEvents({ now: () => structuredClone(at), clock: () => t, epoch: 'abc' }), http = createRemoteHttp({ version: '1', events, commands: { list: () => [] } });
  const ask = async (method, params = {}, headers = {}) => { const a = await http.handle({ method: 'POST', path: '/mcp', headers: { 'mcp-protocol-version': MCP_NOW, 'mcp-method': method, ...(params.name ? { 'mcp-name': params.name } : {}), ...headers }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: { ...params, _meta: { 'io.modelcontextprotocol/protocolVersion': MCP_NOW, 'io.modelcontextprotocol/clientCapabilities': {} } } }) }); return { status: a.status, ...JSON.parse(a.body) }; };
  return { at, events, http, ask, pass: ms => { t += ms; } };
};

test('issue 2477: the extension is offered, its three events are listed, and older connections are as they were', async () => {
  const { ask, http } = make(); assert.deepEqual((await ask('server/discover')).result.capabilities, { tools: {}, extensions: { 'io.modelcontextprotocol/events': {} } });
  const { events } = (await ask('events/list')).result; assert.deepEqual(events.map(e => e.name), ['screen.changed', 'lesson.changed', 'coach.speech', 'person.said']); for (const e of events) { assert.deepEqual(e.delivery, ['poll']); assert.equal(e.inputSchema.type, 'object'); assert.equal(e.payloadSchema.type, 'object'); }
  const old = async method => JSON.parse((await http.handle({ method: 'POST', path: '/mcp', headers: {}, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: { name: 'screen.changed' } }) })).body); assert.deepEqual((await old('initialize')).result.capabilities, { tools: {} }); assert.equal((await old('events/poll')).error.code, -32601); assert.equal((await ask('events/stream', { name: 'screen.changed' })).error.code, -32601, 'not offered');
});

test('issue 2477: from now on, only what changed, once, in its order; nothing while nothing does', async () => {
  const { at, ask, events, pass } = make(), poll = async (cursor, more = {}) => (await ask('events/poll', { name: 'screen.changed', cursor, ...more })).result;
  let r = await poll(null); assert.deepEqual([r.events, r.truncated, r.hasMore], [[], false, false]); assert.ok(r.cursor && r.nextPollMs >= 1000); r = await poll(r.cursor); assert.deepEqual(r.events, []);
  Object.assign(at.screen, { place: '第 8 關：Cosplay 館', phase: 'choose', question: '想讓誰當教練？', options: ['Luna', '阿中'], screen: '第 8 關。' }); events.look(); pass(1000); at.screen.coach = '阿中'; at.lesson = null; const from = r.cursor; r = await poll(from);
  assert.deepEqual(r.events.map(e => [e.name, e.data.place, e.data.coach]), [['screen.changed', '第 8 關：Cosplay 館', 'Luna'], ['screen.changed', '第 8 關：Cosplay 館', '阿中']]); assert.equal(new Set(r.events.map(e => e.eventId)).size, 2); assert.match(r.events[0].timestamp, /^\d{4}-.*Z$/); assert.deepEqual((await poll(r.cursor)).events, []);
  const one = await poll(from, { maxEvents: 1 }); assert.equal(one.events.length, 1); assert.equal(one.hasMore, true); assert.equal((await poll(one.cursor)).events.length, 1); assert.equal((await poll(from, { maxAgeMs: 500 })).truncated, true);
  const lesson = (await ask('events/poll', { name: 'lesson.changed', cursor: from })).result.events; assert.deepEqual(lesson.map(e => e.data.playing), [false]);
});

test('issue 2477: what was missed is said, and what is asked wrongly is refused as the standard has it', async () => {
  const { at, ask, events } = make(), poll = p => ask('events/poll', p); const from = (await poll({ name: 'screen.changed' })).result.cursor; for (let i = 0; i < KEPT + 20; i++) { at.screen.question = `第 ${i} 題`; events.look(); }
  const r = (await poll({ name: 'screen.changed', cursor: from })).result; assert.equal(r.truncated, true); assert.ok(r.events.length > 0 && r.hasMore); assert.equal((await poll({ name: 'screen.changed', cursor: 'other.5' })).result.truncated, true, 'the page was loaded again');
  assert.equal((await poll({ name: 'nothing' })).error.code, -32023); assert.equal((await poll({ name: 'screen.changed', arguments: { a: 1 } })).error.code, -32602); const wrong = await ask('events/poll', { name: 'screen.changed' }, { 'mcp-name': 'lesson.changed' }); assert.equal(wrong.status, 400); assert.equal(wrong.error.code, -32020);
});
test('issue 2808: through a relay the AI is told to ask less often: every 15 s, not 3', async () => {
  const { createRemoteEvents } = await import('../src/flow/remote-events.js'), events = createRemoteEvents({ now: () => ({ screen: { place: '', phase: '', coach: '', question: '', options: [], screen: '' }, lesson: { playing: false, course: '', number: 1, name: '', seconds: 0, finished: false } }) });
  const first = events.poll({ name: 'lesson.changed' }, { relay: true }).result; assert.equal(first.nextPollMs, 15000); assert.equal(events.poll({ name: 'lesson.changed', cursor: first.cursor }, { relay: true }).result.nextPollMs, 15000); assert.equal(events.poll({ name: 'lesson.changed' }).result.nextPollMs, 3000);
});
