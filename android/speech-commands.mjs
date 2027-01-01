// The short commands for the app's own recognizer (LocalSpeech.java), as a small decoding graph beside its model
// (issue 2110: 「慢一點」 was heard right from 1 of 8 voices). The model takes no hot words (it is a CTC model), but
// sherpa-onnx decodes along a graph: either anything at all, as before, or, from the first word to the last, exactly one
// of these commands, which then counts BONUS more. So a command in the middle of a sentence gets nothing, and talk stays talk.
//   node android/speech-commands.mjs <tokens.txt> <commands.fst>      (run by fetch-speech.sh)
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** As the model writes them (Simplified); each does something when said alone (tests/speech-commands.test.js). */
export const COMMANDS = ['慢一点', '慢点', '放慢', '太快了', '快一点', '正常速度', '再一次', '再来一次', '重来', '暂停', '停一下', '等一下', '停', '停止',
  '继续', '开始', '准备好了', '下一个', '上一个', '看正面', '看侧面', '看背面', '怎么做', '还有多久', '跳过', '下一关', '回地图'];
/** How much more a sentence of one, two, three, four characters counts (natural log): the longer, the more there is to tell it
 *  by. Measured on recorded computer voices (docs/VOICE.md): at 10 for all, noise was taken for 「停」. */
export const BONUS = [4, 6, 8, 9];
/** Said most and heard worst (issue 2110); slower by mistake does no harm. */
const MORE = { 慢一点: 10 };
/** Everyday words that sound almost like a command: they count as much more as it does, so that the sound alone decides.
 *  「太慢了」 was heard as 「太快了」 and she went slower still.
 *  「听」 and 「听一下」 are not here: with them 「停」 was missed by 6 voices of 9, and to stop matters more. */
export const ALIKE = { 晚一点: '慢一点', 忙一点: '慢一点', 很慢: '放慢', 有一个: '下一个', 开会: '开始', 在一起: '再一次', 急需: '继续', 太慢了: '太快了', 上一次: '上一个', 下一次: '下一个', 再说一次: '再一次', 上一关: '下一关', 不要开始: '开始', 不要继续: '继续' };
/** And this much more than that, where the sound alone still chose the command: 「上一次」 was taken for 「上一個」. Measured with 58 computer voices, in quiet and
 *  in noise (116 times each): 「上一次」 taken for a command 16 times, with it 9; 「下一次」 21 and 2; 「上一個」 heard right 80 and 75, 「下一個」 102 and 101. More than this costs the commands. */
const SURER = { 上一次: 2, 下一次: 2 };
export const moreOf = command => MORE[command] ?? BONUS[Math.min([...command].length, BONUS.length) - 1];
/** Every sentence of the graph and how much more it counts. */
export const SENTENCES = new Map([...COMMANDS.map(c => [c, moreOf(c)]), ...Object.entries(ALIKE).map(([word, command]) => [word, moreOf(command) + (SURER[word] ?? 0)])]);

// The model's pieces are written as bytes shown as letters (icefall's byte BPE): the printable ASCII as it is, the others from Ā on, without those NFKC changes.
const LETTER = []; { let c = 256; for (const b of [...Array(32).keys(), ...Array.from({ length: 129 }, (_, i) => i + 127)]) { while (String.fromCharCode(c).normalize('NFKC') !== String.fromCharCode(c)) c++; LETTER[b] = String.fromCharCode(c++); } for (let b = 32; b < 127; b++) LETTER[b] = String.fromCharCode(b); }
export const readTokens = text => new Map(text.split('\n').filter(Boolean).map(l => { const at = l.lastIndexOf(' '); return [l.slice(0, at), Number(l.slice(at + 1))]; }));
/** The ways to write a character in as few pieces as there are. */
export function piecesOf(char, tokens) {
  const s = '▁' + [...Buffer.from(char)].map(b => LETTER[b]).join(''), found = [];
  const from = (i, ids) => { if (i === s.length) return void found.push(ids); for (let j = i + 1; j <= s.length; j++) { const id = tokens.get(s.slice(i, j)); if (id !== undefined) from(j, [...ids, id]); } };
  from(0, []); if (!found.length) throw new Error(`the model cannot write ${char}`);
  const least = Math.min(...found.map(f => f.length)); return found.filter(f => f.length === least);
}
/** An OpenFst file (vector, standard). A label is the token's number + 1, 0 is no label; blank is token 0. */
export function commandGraph(tokens, sentences = SENTENCES) {
  const states = [], add = (last = Infinity) => states.push({ last, arcs: [] }) - 1, arc = (from, label, cost, to) => states[from].arcs.push([label, cost, to]);
  const start = add(0), any = add(0), end = add(0), BLANK = 1, count = Math.max(...tokens.values()) + 1;
  arc(start, BLANK, 0, start); arc(start, 0, 0, any); arc(any, BLANK, 0, any); arc(end, BLANK, 0, end);
  for (let k = 2; k < count; k++) { const s = add(0); arc(any, k + 1, 0, s); arc(s, k + 1, 0, s); arc(s, 0, 0, any); }
  for (const [sentence, more] of sentences) {
    let from = start; const chars = [...sentence];
    chars.forEach((char, i) => {
      const lastChar = i === chars.length - 1, to = lastChar ? end : add(); if (!lastChar) arc(to, BLANK, 0, to);
      for (const ids of piecesOf(char, tokens)) {
        let at = from;
        ids.forEach((id, j) => { const lastPiece = j === ids.length - 1, s = add(), next = lastPiece ? to : add();
          arc(at, id + 1, lastChar && lastPiece ? -more : 0, s); arc(s, id + 1, 0, s); arc(s, 0, 0, next); if (!lastPiece) arc(next, BLANK, 0, next); at = next; });
      }
      from = to;
    });
  }
  const arcs = states.reduce((n, s) => n + s.arcs.length, 0), out = Buffer.alloc(4 + 4 + 6 + 4 + 8 + 4 + 4 + 8 * 4 + states.length * 12 + arcs * 16); let at = 0;
  const int = v => { at = out.writeInt32LE(v, at); }, long = v => { at = out.writeBigInt64LE(BigInt(v), at); }, float = v => { at = out.writeFloatLE(v, at); }, text = s => { int(s.length); at += out.write(s, at, 'latin1'); };
  int(2125659606); text('vector'); text('standard'); int(2); int(0); long(3); long(start); long(states.length); long(arcs);
  for (const s of states) { float(s.last); long(s.arcs.length); for (const [label, cost, to] of s.arcs) { int(label); int(label); float(cost); int(to); } }
  return out;
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [, , from, to] = process.argv; writeFileSync(to, commandGraph(readTokens(readFileSync(from, 'utf8'))));
}
