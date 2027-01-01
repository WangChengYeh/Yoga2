// Three of app.js's stage rules, moved out (#1785) so tests/app-wiring.test.js runs them.
import { HER_LINE } from './her-line.js?v=0.21.16';

// The person may turn and zoom the 3D once it is ready, but not while her glide to the mat runs (it gives way at their touch,
// endGlide) or while a live game steers with the finger.
export const personMayMove = ({ ready, gliding, fingersForGame }) => Boolean(ready && !gliding && !fingersForGame);

// The scene shown, by name: town or hall, the level's part (its way in, the outfits, the show, the lesson after it) and the
// course. A new name, and the person's turn and zoom go back to zero (the person, 2026-12-19: 「換場景就歸零」, issue 305):
// stageCamera.scene is the one place; nothing else resets it but a double tap. A kitten looked at is not a scene.
export const sceneName = ({ town, level, course }) => `${town ? 'town' : 'hall'}|${level || ''}|${course}`;

// The screen stays on (devices/display/awake.js) while something plays that is watched without a touch: a lesson, or a show nobody
// holds. With the ⋯ menu open, or the show paused, the phone locks after its usual minute. Only while she is spoken to
// (`hearing`), or all stands for an AI's line (her-line.js), the show is about to go on. `ai`: an outside AI had her do something in the last minutes (flow/remote.js): nobody touches
// the phone then, and one that locks ends the AI's line (issue 2651).
export const screenAwake = ({ playing, show, held = [], ai = false }) => Boolean(playing || ai || (show && held.every(reason => reason === 'hearing' || reason === HER_LINE)));

// Has the program a use for the camera now? (docs/RULES.md 「每一段什麼要在顯示卡上」; ChengYeh, 2026-12-29: 「那個門進去的時候，它不需要，要把相機先關掉」, 「靜音的時候它也不需要 camera」.)
// At a level's door nobody looks at it: it is shut while the level's place loads. In a show only the mouth is read, for the microphone: with the microphone off it stays shut.
// Everywhere else (the hall, a lesson, the town) the person's wish decides, as ever. opensAlone: this device opens it again without a tap (an iPhone's Safari does not:
// there it would stay shut in the lesson, so it is left on).
export const cameraNeeded = ({ phase = 'map', hears = false, opensAlone = true } = {}) => !opensAlone || !(phase === 'enter' || (phase === 'show' && !hears));
