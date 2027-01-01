// The short commands of the app's own recognizer (Android without Google's; issue 2110): the graph android/speech-commands.mjs
// writes for sherpa-onnx, followed here the way the decoder follows it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ALIKE, COMMANDS, SENTENCES, commandGraph, piecesOf } from '../android/speech-commands.mjs';
import { classifyUtterance } from '../src/coach/talk/voice-intents.js';
import { parseLevelPhrase, parseShowPhrase } from '../src/coach/talk/coach-tools.js';
import { classifyControl } from '../src/coach/talk/voice-controls.js';

// A small model that writes every byte by itself: 「▁」, then the letters of icefall's byte BPE.
const letters = (() => { const out = []; let c = 256; for (const b of [...Array(32).keys(), ...Array.from({ length: 129 }, (_, i) => i + 127)]) { while (String.fromCharCode(c).normalize('NFKC') !== String.fromCharCode(c)) c++; out[b] = String.fromCharCode(c++); } return out; })();
const small = new Map([['<blk>', 0], ['<sos/eos>', 1], ['<unk>', 2], ['▁', 3], ...letters.flatMap((l, b) => b > 126 ? [[l, 4 + b - 127]] : [])]);

function read(file) {
  let at = 4; const int = () => (at += 4, file.readInt32LE(at - 4)), long = () => (at += 8, Number(file.readBigInt64LE(at - 8))), float = () => (at += 4, file.readFloatLE(at - 4)), text = () => { const n = int(); at += n; return file.toString('latin1', at - n, at); };
  assert.equal(file.readInt32LE(0), 2125659606); assert.deepEqual([text(), text(), int(), int(), long()], ['vector', 'standard', 2, 0, 3]);
  const start = long(), count = long(), arcs = long(), states = [];
  for (let s = 0; s < count; s++) { const last = float(), n = long(); states.push({ last, arcs: Array.from({ length: n }, () => ({ in: int(), out: int(), cost: float(), to: int() })) }); }
  assert.equal(at, file.length); assert.equal(states.reduce((n, s) => n + s.arcs.length, 0), arcs);
  return { start, states };
}
/** The least cost of these tokens, one a frame, to a state a sentence may end in; Infinity where there is no way. */
function cost({ start, states }, tokens) {
  const open = at => { const todo = [...at.keys()]; while (todo.length) { const s = todo.pop(); for (const a of states[s].arcs) if (a.in === 0 && at.get(s) + a.cost < (at.get(a.to) ?? Infinity)) { at.set(a.to, at.get(s) + a.cost); todo.push(a.to); } } return at; };
  let at = open(new Map([[start, 0]]));
  for (const t of tokens) { const next = new Map(); for (const [s, c] of at) for (const a of states[s].arcs) if (a.in === t + 1 && c + a.cost < (next.get(a.to) ?? Infinity)) next.set(a.to, c + a.cost); at = open(next); }
  return Math.min(Infinity, ...[...at].filter(([s]) => Number.isFinite(states[s].last)).map(([, c]) => c));
}
const said = text => [...text].flatMap(c => piecesOf(c, small)[0]);

test('issue 2110: a command said alone counts more; in a sentence, or anything else, it counts as before', () => {
  const graph = read(commandGraph(small));
  for (const [c, more] of SENTENCES) {
    assert.ok(more > 0, c);
    assert.equal(cost(graph, said(c)), -more, c);
    assert.equal(cost(graph, [0, 0, ...said(c).flatMap(t => [t, t, 0]), 0]), -more, `${c}, slowly, with quiet around it`);
    assert.equal(cost(graph, said(`我说${c}`)), 0, `我说${c}`);
    assert.equal(cost(graph, said(`${c}吃饭`)), 0, `${c}吃饭`);
  }
  assert.equal(cost(graph, said('今天天气很好')), 0); assert.equal(cost(graph, [0, 0, 0]), 0, 'quiet is no command');
});
test('issue 2110: a word that only sounds like a command counts at least as much as it, and is none itself', () => {
  for (const [word, command] of Object.entries(ALIKE)) { assert.ok(COMMANDS.includes(command), command); assert.ok(!COMMANDS.includes(word), word); assert.ok(SENTENCES.get(word) >= SENTENCES.get(command), word); }
  assert.equal(ALIKE['太慢了'], '太快了', 'said to go faster, it was heard as its opposite');
});
test('issue 3041: 「上一次」 and 「下一次」 count more than the commands that were heard in their place', () => {
  for (const [word, command] of [['上一次', '上一个'], ['下一次', '下一个']]) assert.ok(SENTENCES.get(word) > SENTENCES.get(command), word);
});
test('issue 2110: each of them does something when said', () => {
  for (const c of COMMANDS) assert.ok(classifyUtterance(c) !== 'unknown' || classifyControl(c) || parseLevelPhrase(c) || parseShowPhrase(c), c);
});
test('issue 2110: the graph is made with the model and given to the recognizer', () => {
  assert.match(readFileSync('android/fetch-speech.sh', 'utf8'), /speech-commands\.mjs "\$ASR\/tokens\.txt" "\$ASR\/commands\.fst"/);
  const java = readFileSync('android/app/src/main/java/io/github/wangchengyeh/yoga2/LocalSpeech.java', 'utf8');
  assert.match(java, /COMMANDS = "asr\/commands\.fst"/); assert.match(java, /setCtcFstDecoderConfig\(new OnlineCtcFstDecoderConfig\(commands/);
});
