// 聲音的規則 (the person, 2026-12-15: 「聲音的rule 很簡單：麥克風一直開、看到人開口、才看麥克風輸入、麥克風輸入會停止
// 聲音輸出（避免兩邊同時）」). Three rules between the microphone and the sound-out device, and this is where
// they are written:
//   1. The microphone is always on. Nothing switches it off for a show, music or the coach's own voice.
//      One exception, the phone's own (issue 609, 「表演沒有音樂」): on an iPhone an open microphone silences the
//      page's music. There, while a show's music plays, the program has no use for the microphone until the camera
//      sees the mouth move (micNeeded below): the person's wish and the button stay on, the microphone opens at
//      the first movement of the mouth, and rule 3 then stops the music for what is said. With no mouth in sight
//      it stays shut while that music plays: open, the song would be silent. A tap on it stops the song and listens (tap.js).
//   2. Two cases (ChengYeh, 2027-01-01: 「有兩種：看不到嘴巴，就只靠mic, echo cancel, 看到嘴巴的才是根據嘴巴決定要不要用聲音」):
//      A. The camera sees the person's mouth: the mouth decides. Still, what was heard is dropped unread; moving, it is looked at.
//      B. No mouth is to be seen (the camera off or refused, no face in the picture, turned away, lying down, the face model not there): the microphone
//         alone. Only words count, no sound before them; what is hers or a song's is told by its words, more strictly than in A (listener.js, echo.js),
//         and by the phone's echo cancellation where it has one (docs/VOICE.md).
//      When it is which: coach/watch/mouth-activity.js seen(), 3 s without a face to B, 1.5 s with one back to A.
//      In A, one exception: while the AI thinks. She says nothing then, so nothing of hers can come back. A word to stop (「暫停」, 「不舒服」)
//      counts whether the mouth is seen moving or not: better to stop once too often than not to stop when told (issue 2366). And where the camera
//      has had no reading to tell by, all of it is looked at, and only a command cuts in (voice-session.js, holdWhileThinking).
//   3. Input stops output. From the first word until the coach has answered, everything that sounds or moves
//      stands still (pause.js, held as 'hearing'): her sentence, a show and its music, the cheer music, the
//      lesson. Only her answer is let through. Then it all goes on from where it stood.
// What still counts as "not input" after rule 2, in A for a mouth seen moving by mistake, in B always: sounds
// with no word in them (嗯、啊), and the coach's own last sentence heard back (echo.js).
export const HEARING = 'hearing';

/** Is what the microphone heard to be looked at? Rule 2. seen: there is a mouth to go by; unseen: the camera is on and has had no reading to tell by. stops: it is a word to stop. */
export const mayHear = ({ mouthMoving, seen = true, thinking = false, unseen = false, stops = false }) => Boolean(mouthMoving || !seen || (thinking && (unseen || stops)));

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

/**
 * Does the program have a use for the microphone now? (devices/platform/media-wish.js: the wish, the system and the need are
 * three things.) silencesMusic: this phone plays no music while its microphone is open (an iPhone).
 */
export const micNeeded = ({ silencesMusic = false, musicPlaying = false, mouthMoving = false, asked = false /* the person tapped it: tap.js */ } = {}) => !(silencesMusic && musicPlaying) || Boolean(mouthMoving || asked);

/**
 * Is the mouth to be read from the camera? While the microphone listens (#1592), and while the person wants it but the program
 * holds it back for a show's music (rule 1's exception): the mouth is what opens it again, so it cannot wait for the microphone.
 */
export const mouthWanted = ({ listening = false, wished = false, needed = true } = {}) => Boolean(listening || (wished && !needed));
