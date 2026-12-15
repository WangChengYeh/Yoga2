// 麥克風 (docs/MODULES.md, issue 584): everything the app hears comes in through here, and nothing else in src/
// names the browser's speech recogniser.
//   Recognition   the recogniser the browser or the app gives (null: this browser cannot listen)
//   listener.js   starting, restarting and reading the recogniser
//   echo.js       the coach's own voice, heard back
//   rules.js      the three rules: always on, read only while the mouth moves, input stops output
import { listenerMethods, recognitionMessage, isNoise } from './listener.js?v=0.17.77';
import { echoMethods } from './echo.js?v=0.17.77';
import { HEARING, mayHear, createHearing, micNeeded } from './rules.js?v=0.17.77';

export { listenerMethods, echoMethods, recognitionMessage, isNoise, HEARING, mayHear, createHearing, micNeeded };

export function createMic({ window: w = globalThis.window } = {}) {
  const Recognition = w?.SpeechRecognition || w?.webkitSpeechRecognition || null;
  return { Recognition, get supported() { return Boolean(Recognition); }, native: Boolean(w?.__yoga2NativeSpeech || w?.AppSpeechRecognition) };
}
