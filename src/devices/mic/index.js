// 麥克風 (docs/MODULES.md, issue 584): everything the app hears comes in through here, and nothing else in src/
// names the browser's speech recogniser.
//   Recognition   the recogniser the browser or the app gives (null: this browser cannot listen)
//   listener.js   starting, restarting and reading the recogniser
//   echo.js       the coach's own voice, heard back
//   rules.js      the three rules: open in a lesson and by a press elsewhere, the mouth decides where it is seen, input stops output
//   tap.js        everywhere but in a lesson: one press, one sentence
import { Listener, recognitionMessage, isNoise } from './listener.js?v=0.21.31';
import { Echo } from './echo.js?v=0.21.31';
import { createPressToTalk } from './tap.js?v=0.21.31';
import { HEARING, mayHear, createHearing, micNeeded, mouthWanted } from './rules.js?v=0.21.31';

export { Listener, Echo, recognitionMessage, isNoise, HEARING, mayHear, createHearing, micNeeded, mouthWanted, createPressToTalk };

export function createMic({ window: w = globalThis.window } = {}) {
  const Recognition = w?.SpeechRecognition || w?.webkitSpeechRecognition || null;
  return { Recognition, get supported() { return Boolean(Recognition); }, native: Boolean(w?.__yoga2NativeSpeech || w?.AppSpeechRecognition) };
}
