// 麥克風／回音 (docs/MODULES.md, issue 584): the coach's own voice comes back through the microphone. What she
// said is remembered here (letters only) while its echo can still arrive, and what is heard is compared with it.
// Its own state (issue 657: it shared echoText and echoTimer with the conversation); timer / cancelTimer are given.
const letters=text=>String(text).replace(/[^\p{L}\p{N}]/gu,'').toLowerCase();
/** The words a line of hers tells the person to say: 「可以說「去健身房」，或「回瑜伽館」」, 「準備好可以說開始」. */
export function toldToSay(line){
  const from=String(line).match(/(?:可以說|說(?=「))(.*)/su)?.[1];if(!from)return [];
  const quoted=[...from.matchAll(/「([^」]+)」/gu)].map(m=>m[1]);
  return (quoted.length?quoted:from.split(/[：:、，,。；;]|或/u)).map(letters).filter(w=>w.length>1&&w.length<=8);
}
/** What the microphone hears this soon after her line, or that was first heard as a finished word this long after, can still be her voice (ms). */
export const HER_TAIL=600, FINAL_LAG=1500;
/** A line of hers is forgotten this long after it ended (ms): the recogniser's final words come 1–2 s after the sound (the full test, 2026-12-14: it was 1.2 s and a
 *  line the coach had finished came back as the person's). Each line by itself, though she talks on: 「開始 Full Class」 was dropped for a line of 7 s before (issue 2547). */
const KEPT=3000;
export class Echo {
  /** offered(): the words the person may say now to choose (the buttons on the screen), which she has just read out herself. */
  constructor({ timer, cancelTimer, offered = () => [], now = () => performance.now() }) { this.offered = offered; this.timer = timer; this.cancelTimer = cancelTimer; this.now = now; this.timerId = null; this.forget(); }
  /** line: the one she says now ({ endedAt }); owed: the words to say that have not come back yet, each with the line that said it. */
  forget() { this.lines = []; this.told = []; this.owed = new Map(); }
  /** Her last 80 letters, of the lines that could still come back at that time. */
  still(at) { return this.lines.filter(l => at < l.endedAt + KEPT).map(l => l.letters).join('').slice(-80); }
  get text() { return this.still(this.now()); }
  clear() { if (this.timerId) this.cancelTimer(this.timerId); this.timerId = null; this.forget(); }
  remember(text){
    if(this.timerId)this.cancelTimer(this.timerId);
    // The line before stays remembered with this one while its echo can still come back: the coach often goes
    // straight on (「膝蓋伸長，到舒服就好」 then 「停在這裡」) and the first line's echo came after the second began.
    const line=letters(text);
    if(!this.text)this.forget();
    this.told=[...this.told,...toldToSay(text)].slice(-24);if(this.line)this.line.endedAt=Math.min(this.line.endedAt,this.now());this.line={endedAt:Infinity,letters:line};this.lines=[...this.lines.filter(l=>this.now()<l.endedAt+2*KEPT),this.line];
    for(const word of new Set([...this.told,...this.offered().map(letters)]))if(word&&line.includes(word))this.owed.set(word,this.line);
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
    const own=new Set(spoken);let same=0;for(const ch of value)if(own.has(ch))same++;
    return same/value.length>=.5;
  }
  /** since: when these words were first heard; final: they are finished. One word she told the person to say, or a choice she read out, heard alone:
   *  the recogniser may cut her own line at its pauses, so while she says it, and just after, it is hers, once. The person
   *  says it when she has finished, or once more. */
  is(text,{since=this.now(),final=false}={}){
    const value=letters(text),spoken=this.still(since);
    // Text-only echo filtering is conservative: do not discard a distinct short command.
    if(!value||!spoken)return false;
    if(since>=(this.line?.endedAt??Infinity)+HER_TAIL)return false; // begun when she had finished: the person's, though the words are hers (「我選先做瑜伽暖身」)
    const stop=/^(暫停|停|停止|等一下)$/.test(value),choice=!stop&&(this.told.includes(value)||this.offered().some(o=>letters(o)===value));
    if(choice){
      const hers=since<(this.owed.get(value)?.endedAt??-Infinity)+HER_TAIL;
      if(hers&&final)this.owed.delete(value);
      return hers;
    }
    const command=stop||/^(繼續|再一次|慢一點|下一關|回地圖)$/.test(value);
    // To stop or start something she has just named (issue 2547: 「停止 Full Class」 right after her 「好，開始 Full Class」, 「開始 Full Class」 after 「Full Class 停了」):
    // nearly all of it is her words, but not the stopping or starting. Better to stop once too often than not to stop when told (rules.js, rule 2).
    const turn=value.match(/^(?:停止|結束|结束|stop|開始|开始|start)|(?:停止|結束|结束)$/)?.[0];if(turn&&value.length<=16&&!spoken.includes(turn))return false;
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
