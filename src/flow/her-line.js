// 流程層・AI 要教練說的話 (docs/MODULES.md, docs/REMOTE.md). ChengYeh, 2027-01-01: 「LLM 出聲，把MV 聲音壓低是不可以的，要LLM 送文字，MCP 暫停MV , 出LLM 聲音，再回MV」,
// then 「看起來這不只MV, all」. An AI that is let in says what it has to say as text (`say`), and her voice says it. Nothing else sounds or moves meanwhile: the lesson and
// its clock, a show, the party, the MV, a dance, a walk, a ride and their music stand, held in the one pause (pause.js) under HER_LINE, which leaves her voice alone
// (pause-parts.js), and go on from where they stood. Only an AI's lines do this: her own cues and a show's lines are part of what goes on.
//   - lineComes(): such a line has come: all stands before its first word, not a frame after it.
//   - look(), each frame: lines close together are one stop (QUIET); her voice is off: nothing is held; she should be speaking and no voice comes (MUTE): it goes on,
//     and stands again if her voice does begin. The music's clock, which an iPhone stops while she speaks, has AWAKE to run again: the picture would go on without its song.
// Another pause (the person's 「暫停」, the menu, the person talking) is its own: this one never ends it, and while it lasts a line that waits costs no time.
export const HER_LINE = 'her-line', QUIET = 700, MUTE = 5000, AWAKE = 2000;

/** heard(): her voice is on. asked(): such a line waits, is asked for or being said; aloud(): a voice is heard now. ready(): the music's clock runs, or none is wanted. */
export function createHerLine({ pause, heard = () => true, asked, aloud, ready = () => true, now = () => performance.now() }) {
  let silent = null, quiet = null, mute = false; // since when no voice has come; since when nothing is left to say; given up waiting for it
  const holds = () => pause.reasons.includes(HER_LINE);
  const over = () => { silent = quiet = null; mute = false; if (holds()) pause.release(HER_LINE); };
  return {
    lineComes() { if (!heard()) return; silent = quiet = null; mute = false; pause.hold(HER_LINE); },
    look() {
      if (!heard()) return over();
      if (pause.reasons.some(r => r !== HER_LINE)) { silent = quiet = null; return; }
      const t = now();
      if (asked()) {
        quiet = null; if (aloud()) { silent = null; mute = false; } else if (t - (silent ??= t) > MUTE) mute = true;
        if (mute) pause.release(HER_LINE); else if (!holds()) pause.hold(HER_LINE);
      } else if (!holds()) { silent = null; mute = false; }
      else { silent = null; const stood = t - (quiet ??= t); if (stood >= QUIET && (ready() || stood >= QUIET + AWAKE)) over(); }
    },
    get holds() { return holds(); },
  };
}
