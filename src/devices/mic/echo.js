// 麥克風／回音 (docs/MODULES.md, issue 584): the coach's own voice comes back through the microphone. What she
// said is remembered here (letters only) while its echo can still arrive, and what is heard is compared with it.
// Its own state (issue 657: it shared echoText and echoTimer with the conversation); timer / cancelTimer are given.
// A switch turned the other way (issue 2547): 「停止 Full Class」 right after her 「好，開始 Full Class」 is nearly all her own words, but the word that
// matters she has not said.
const TURNS=/^(停止|結束|结束|關閉|关闭|關掉|关掉|取消|不要|打開|打开|開啟|开启|開始|开始)(?=.{2})/;
import { english, heard, tr } from '../language/index.js?v=0.21.24';
const letters=text=>String(text).replace(/[^\p{L}\p{N}]/gu,'').toLowerCase();
/** The words a line of hers tells the person to say: 「可以說「去健身房」，或「回瑜伽館」」, 「準備好可以說開始」. */
export function toldToSay(line){
  if(english())return [...(String(line).match(/\bsay\b([\s\S]*)/i)?.[1]||'').matchAll(/“([^”]+)”/gu)].map(m=>letters(m[1])).filter(w=>w&&w.length<=30);
  const from=String(line).match(/(?:可以說|說(?=「))(.*)/su)?.[1];if(!from)return [];
  const quoted=[...from.matchAll(/「([^」]+)」/gu)].map(m=>m[1]);
  return (quoted.length?quoted:from.split(/[：:、，,。；;]|或/u)).map(letters).filter(w=>w.length>(quoted.length?0:1)&&w.length<=8); // in quotes one letter is a word too: 「對」
}
/** English: words, not letters (any two sentences have the same letters). */
const wordsOf=text=>String(text).toLowerCase().replace(/[’‘]/g,"'").match(/[\p{L}\p{N}']+/gu)||[];
const shared=(value,spoken)=>{const own=new Set(spoken);return value.filter(w=>own.has(w)).length/value.length;};
/** Commands she may just have named herself: only her very words, as she says them, are hers. */
const ORDER=/^(?:停|暫停|繼續|開始|再一次|慢一點|快一點|下一關|回地圖|跳過|下一個動作|上一個動作|好|對|不是)$/;
/** What the microphone hears this soon after her line, or that was first heard as a finished word this long after, can still be her voice (ms). */
export const HER_TAIL=600, FINAL_LAG=1500;
/** A line of hers is forgotten this long after it ended (ms): the recogniser's final words come 1–2 s after the sound (the full test, 2026-12-14: it was 1.2 s and a
 *  line the coach had finished came back as the person's). Each line by itself, though she talks on: 「開始 Full Class」 was dropped for a line of 7 s before (issue 2547). */
const KEPT=3000;
/** A song's own words come back as the coach's do: three letters or more, all of them in the lines just sung, or of six and more nearly all (alone, with no mouth to go by: half). */
export function isSung(text,lines,alone=false){
  const value=letters(text),song=letters(lines||'');if(value.length<3||!song)return false;if(song.includes(value))return true;if(value.length<(alone?4:6))return false;const most=alone?.5:.8;
  if(english()){const w=wordsOf(text);return w.length>=(alone?3:4)&&shared(w,wordsOf(lines))>=most;}
  const own=new Set(song);return [...value].filter(ch=>own.has(ch)).length/value.length>=most;
}
export class Echo {
  /** offered(): the words the person may say now to choose (the buttons on the screen), which she has just read out herself. */
  constructor({ timer, cancelTimer, offered = () => [], now = () => performance.now() }) { this.offered = offered; this.timer = timer; this.cancelTimer = cancelTimer; this.now = now; this.timerId = null; this.forget(); }
  /** line: the one she says now ({ endedAt }); owed: the words to say that have not come back yet, each with the line that said it. */
  forget() { this.lines = []; this.told = []; this.owed = new Map(); }
  /** Her last 80 letters, of the lines that could still come back at that time. */
  still(at) { return this.lines.filter(l => at < l.endedAt + KEPT).map(l => l.letters).join('').slice(english() ? -300 : -80); }
  /** The same lines as words, for English. */
  words(at) { return this.lines.filter(l => at < l.endedAt + KEPT).flatMap(l => l.words).slice(-60); }
  get text() { return this.still(this.now()); }
  clear() { if (this.timerId) this.cancelTimer(this.timerId); this.timerId = null; this.forget(); }
  remember(text){
    if(this.timerId)this.cancelTimer(this.timerId);
    // The line before stays remembered with this one while its echo can still come back: the coach often goes
    // straight on (「膝蓋伸長，到舒服就好」 then 「停在這裡」) and the first line's echo came after the second began.
    const line=letters(text);
    if(!this.text)this.forget();
    this.told=[...this.told,...toldToSay(text)].slice(-24);if(this.line)this.line.endedAt=Math.min(this.line.endedAt,this.now());this.line={endedAt:Infinity,letters:line,words:english()?wordsOf(text):[]};this.lines=[...this.lines.filter(l=>this.now()<l.endedAt+2*KEPT),this.line];
    for(const word of new Set([...this.told,...this.offered().map(o=>letters(tr(o)))]))if(word&&line.includes(word))this.owed.set(word,this.line);
    this.timerId=null;
  }
  expire(){
    if(this.line)this.line.endedAt=Math.min(this.line.endedAt,this.now());
    if(this.timerId)this.cancelTimer(this.timerId);
    this.timerId=this.timer(()=>{this.forget();this.timerId=null;},KEPT);
  }
  /** Half or more of the characters are the coach's last lines (while they are remembered). */
  likely(text){
    const value=letters(text),spoken=this.text;
    if(!value||!spoken)return false;
    if(english()){const w=wordsOf(text);return w.length>0&&shared(w,this.words(this.now()))>=.5;}
    const own=new Set(spoken);let same=0;for(const ch of value)if(own.has(ch))same++;
    return same/value.length>=.5;
  }
  /** With no mouth to go by: finished words that are half or more hers are hers, but for a short order she did not name. */
  hers(text){return !ORDER.test(english()?heard(text):letters(text))&&this.likely(text);}
  /** since: when these words were first heard; final: they are finished. One word she told the person to say, or a choice she read out, heard alone:
   *  the recogniser may cut her own line at its pauses, so while she says it, and just after, it is hers, once. The person
   *  says it when she has finished, or once more. */
  is(text,{since=this.now(),final=false}={}){
    const value=letters(text),spoken=this.still(since);
    // Text-only echo filtering is conservative: do not discard a distinct short command.
    if(!value||!spoken)return false;
    if(since>=(this.line?.endedAt??Infinity)+HER_TAIL)return false; // begun when she had finished: the person's, though the words are hers (「我選先做瑜伽暖身」)
    const order=english()?heard(text):null,stop=/^(暫停|停|停止|等一下)$/.test(order??value),choice=!stop&&(this.told.includes(value)||this.offered().some(o=>letters(tr(o))===value));
    if(choice){
      const hers=since<(this.owed.get(value)?.endedAt??-Infinity)+HER_TAIL;
      if(hers&&final)this.owed.delete(value);
      return hers;
    }
    if(english()){ // a phrase of hers, or most of its words; an order of the person's is one, even where she has said it, unless she named it to be said (above)
      const w=wordsOf(text),own=this.words(since),line=` ${own.join(' ')} `;if(!w.length||ORDER.test(order))return false;
      const turn=/^(?:stop|start|end|turn|open|close|no|don't)$/.test(w[0])&&w.length>1;if(turn&&!own.includes(w[0]))return false;
      return w.length>1&&line.includes(` ${w.join(' ')} `)||w.length>=3&&shared(w,own)>=(w.length>=5?.7:.8);
    }
    const turn=value.match(TURNS)?.[1];if(turn&&!spoken.includes(turn))return false;
    const command=stop||/^(繼續|再一次|慢一點|下一關|回地圖)$/.test(value);
    if(value===spoken||!command&&value.length>=2&&(spoken.includes(value)||value.includes(spoken)))return true;
    // A microphone next to the speaker hears the coach a little wrong (a wrong or simplified
    // character): four or more characters, nearly all of them the coach's own, are the coach.
    if(command||value.length<4)return false;
    // Six or more: 70 % is enough. The recogniser writes the coach's words with sound-alike characters: 「吐氣，非常慢地
    // 前傾」 came back as 「吐氣非常慢的前妻」 (6 of 8), was taken for the person, answered, and the answer heard again,
    // pausing the 沙灘排球 lesson until it ran out of time (the full test, 2026-12-14).
    const own=new Set(spoken);let same=0;for(const ch of value)if(own.has(ch))same++;
    return same/value.length>=(value.length>=6?.7:.8);
  }
}
