// 麥克風／回音 (docs/MODULES.md, issue 584): the coach's own voice comes back through the microphone. What she
// said is remembered here (letters only) while its echo can still arrive, and what is heard is compared with it.
// Methods of one conversation (voice-session.js), sharing echoText and echoTimer.
export const echoMethods = {
  rememberSpeech(text){
    if(this.echoTimer)this.cancelTimer(this.echoTimer);
    // The line before stays remembered with this one while its echo can still come back: the coach often goes
    // straight on (「膝蓋伸長，到舒服就好」 then 「停在這裡」) and the first line's echo came after the second began.
    const line=String(text).replace(/[^\p{L}\p{N}]/gu,'').toLowerCase();
    this.echoTimer=null;this.echoText=((this.echoText||'')+line).slice(-80);
  },
  expireEcho(){
    if(this.echoTimer)this.cancelTimer(this.echoTimer);
    // 3 s: the recogniser's final words come 1–2 s after the sound (the full test, 2026-12-14: it was 1.2 s and a
    // line the coach had finished came back as the person's).
    this.echoTimer=this.timer(()=>{this.echoText='';this.echoTimer=null;},3000);
  },
  /** Half or more of the characters are the coach's last lines (while they are remembered). */
  likelyEcho(text){
    const value=String(text).replace(/[^\p{L}\p{N}]/gu,'').toLowerCase(),spoken=this.echoText;
    if(!value||!spoken)return false;
    const own=new Set(spoken);let same=0;for(const ch of value)if(own.has(ch))same++;
    return same/value.length>=.5;
  },
  isEcho(text){
    const value=String(text).replace(/[^\p{L}\p{N}]/gu,'').toLowerCase(),spoken=this.echoText;
    // Text-only echo filtering is conservative: do not discard a distinct short command.
    const command=/^(暫停|停|停止|等一下|繼續|再一次|慢一點)$/.test(value);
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
  },
};
