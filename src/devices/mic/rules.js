// 聲音的規則 (the person, 2026-12-15: 「聲音的rule 很簡單：麥克風一直開、看到人開口、才看麥克風輸入、麥克風輸入會停止
// 聲音輸出（避免兩邊同時）」). Three rules between the microphone and the sound-out device, and this is where
// they are written:
//   1. The microphone is always on. Nothing switches it off for a show, music or the coach's own voice.
//   2. What it hears is looked at only while the camera sees the person's mouth moving. With the mouth still
//      (or no face in the picture, or the camera off) what was heard is dropped unread.
//   3. Input stops output. From the first word until the coach has answered, everything that sounds or moves
//      stands still (pause.js, held as 'hearing'): her sentence, a show and its music, the cheer music, the
//      lesson. Only her answer is let through. Then it all goes on from where it stood.
// What still counts as "not input" after rule 2, as a safety net for a mouth seen moving by mistake: sounds
// with no word in them (嗯、啊), and the coach's own last sentence heard back (echo.js).
export const HEARING = 'hearing';

/** Is what the microphone heard to be looked at? Rule 2. */
export const mayHear = ({ mouthMoving }) => Boolean(mouthMoving);

/**
 * Rule 3 as two calls for whoever runs the conversation: started() when input begins, ended() when the answer
 * is over (or the input turned out to be nothing). Each may be called any number of times.
 */
export function createHearing({ hold = () => {}, release = () => {}, onChange = () => {} } = {}) {
  let hearing = false;
  return {
    started() { if (hearing) return false; hearing = true; hold(HEARING); onChange(true); return true; },
    ended() { if (!hearing) return false; hearing = false; release(HEARING); onChange(false); return true; },
    get hearing() { return hearing; },
  };
}
