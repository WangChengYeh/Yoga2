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
export class Echo {
  /** offered(): the words the person may say now to choose (the buttons on the screen), which she has just read out herself. */
  constructor({ timer, cancelTimer, offered = () => [] }) { this.offered = offered; this.timer = timer; this.cancelTimer = cancelTimer; this.text = ''; this.told = []; this.timerId = null; }
  clear() { if (this.timerId) this.cancelTimer(this.timerId); this.timerId = null; this.text = ''; this.told = []; }
  remember(text){
    if(this.timerId)this.cancelTimer(this.timerId);
    // The line before stays remembered with this one while its echo can still come back: the coach often goes
    // straight on (「膝蓋伸長，到舒服就好」 then 「停在這裡」) and the first line's echo came after the second began.
    const line=letters(text);
    this.told=[...(this.text?this.told:[]),...toldToSay(text)].slice(-24);
    this.timerId=null;this.text=((this.text||'')+line).slice(-80);
  }
  expire(){
    if(this.timerId)this.cancelTimer(this.timerId);
    // 3 s: the recogniser's final words come 1–2 s after the sound (the full test, 2026-12-14: it was 1.2 s and a
    // line the coach had finished came back as the person's).
    this.timerId=this.timer(()=>{this.text='';this.told=[];this.timerId=null;},3000);
  }
  /** Half or more of the characters are the coach's last lines (while they are remembered). */
  likely(text){
    const value=letters(text),spoken=this.text;
    if(!value||!spoken)return false;
    const own=new Set(spoken);let same=0;for(const ch of value)if(own.has(ch))same++;
    return same/value.length>=.5;
  }
  is(text){
    const value=letters(text),spoken=this.text;
    // Text-only echo filtering is conservative: do not discard a distinct short command.
    // One choice alone, whole, or what she has just told them to say: the person's answer. Her echo is the line with all of them in it.
    const command=/^(暫停|停|停止|等一下|繼續|再一次|慢一點|下一關|回地圖)$/.test(value)||this.told.includes(value)||this.offered().some(o=>letters(o)===value);
    if(!value||!spoken)return false;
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
