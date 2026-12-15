# M2 — Pose Evaluation (v0.9.27)

M1 was accepted by the project owner on 2026-11-22 and #6 is closed. This document records the v0.9.27 evaluation contract. In v0.9.28, M2 software #7/#9 is implemented and manual/device validation moves to #11 without blocking later work; M3 shared Hint state is in progress.

## The two numbers on screen (v0.13.1)

`src/coach/watch/pose-score.js` gives the learner, and the AI, two numbers from 0 to 9, shown big in
the top-left corner while the camera is on:

- **在鏡頭 (inFrame)**: how far down the body the camera sees (a joint counts when
  `usableJoint` accepts it). Head and both shoulders, the usual phone selfie, is **5**; both
  hips 6, both knees 7, both ankles 8, and 9 only when all 15 joints the pose check needs
  (`REQUIRED_POINTS`, arms and feet too) are seen. Less than half: nose or one shoulder 2,
  two of the three 3, none 0.
- **像教練 (match)**: how close each measure is to the course target at this moment
  (`coursePoseTarget`): each upper arm's elevation and each elbow (full score to 0 over
  60°; a straight-arm target allows 15° of bend; one arm overhead only counts being lower),
  torso lean (0 over 30°) and, in the star pose, feet width. The mean of the measures it can
  see, times 9. It always has a number (the person, 2026-12-12: 「像教練的值不能是 - 要有值」) and compares
  only what is in the picture; what is not seen is 在鏡頭's job (「沒看到的部分算'在鏡頭'」). Head
  and shoulders only: the shoulder line against the coach's lean (0 over 30°). No person in view is 0.

Unlike the hints, the numbers do not wait for the full-body gate, so a learner who is half
in view sees a low first number at once. A number on screen changes only after the new value
holds for three samples (`ScoreDisplay`). The AI gets both as `human.scores`
(`src/coach/talk/coach-context.js`), explained in the sensor text.

## Folds, squats, twists and lunges (course packs)

Course packs (src/courses/README.md 課程包) add standing poses that a flat front picture cannot measure. `src/coach/watch/pose-body.js` measures them from the camera's 3D joints (MediaPipe `worldLandmarks`). The targets come from the same pose numbers the coach follows (`motion`), so a coach writes no camera rules.

| Pose number | Measured (3D) | Hint when short of the target |
|---|---|---|
| `fold` | angle between the torso (hips→shoulders) and the legs (ankles→hips) | `fold-more`, more than 25° short |
| `knee`, `shin` (squat) | both knee angles, average; target 180 − (knee + shin) | `squat-deeper`, more than 35° straighter |
| `lunge` | the front knee angle; target 180 − the front thigh angle (as `src/coach/lesson/rig.js`) | `left-knee-bend` / `right-knee-bend`, more than 30° straighter |
| `twist` | the shoulder line's turn minus the hip line's, + to the person's left | `twist-direction`, more than 30° short or the other way |

- Only "not far enough" is said, never "go deeper than you are".
- While the body bends forward, turns, or the hands point at the camera, the flat-picture arm, elbow, side-bend and arm-symmetry checks rest, and the 0–9 match uses these measures instead.
- The framing gate does not ask a bent person to face the phone because their torso looks short (`bent`), and a turned person is judged by hip width (`turned`).
- Without 3D joints, these checks rest.
- Tests (`tests/pose-body.test.js`) use the coach as the camera:
  - The coach's own pose at each hold gets no body hint.
  - The coach standing straight gets the hint.
  - A twist the other way is told which way to turn.
- Measured on the coach, the values match the targets within about 10°.
- Not yet checked: real people on a real phone.

## Data and boundaries

`src/coach/watch/pose-evaluation.js` consumes original MediaPipe landmarks, capture time, brightness, image aspect ratio and a course frame/play state. `coursePoseTarget` reads `motionAt`, the same authored movement parameters used by Luna. There is no Three.js, avatar render, LLM or TTS dependency. Inputs remain labelled anatomical left/right whether the image is mirrored. Avatar display mirroring does not change the course target.

All angles are **frontal image-plane** observations. X coordinates are scaled by the camera aspect ratio before angle calculations. World-space MediaPipe estimates are reserved for avatar retargeting, not silently mixed into 2D comparison. A single front view cannot validate 3D anatomical angles, depth, inward/outward rotation, forward knee bending, or the depth of chest opening. No safety/correctness verdict is issued.

The current conservative framing gate requires one person, visible/present major joints including feet, enough light, front orientation, a useful image size and no required joint near the frame edge. Unknown, low-confidence, cropped, multiple-person, degenerate, future or >1.5-second-old inputs produce **no correction**. Partial upper-body display in Debug remains available; it does not make a partial body valid for evaluation.

## Targets and output

Evaluation runs only in course hold windows: reach 6–10 s, side 8–12 s / 20–24 s, open 6–14 s (times within each exercise). Paused/complete/transition states have no corrections. Measurements include both arm elevations relative to torso, elbows, knees, arm elevation asymmetry and anatomical torso lean. Knee angles are diagnostic only in this increment.

| Comparison | Enter error | Exit error | Target |
| --- | --- | --- | --- |
| Upper arm elevation | >25° | ≤18° | Authored course arm angle |
| Elbow bend | >35° | ≤25° | 180° in image plane |
| Left/right arm elevation difference | >25° | ≤18° | 0° |
| Torso direction/lean | >12° | ≤8° | Authored course lean (0° or ±16°) |

These are prototype tolerances, not validated coaching or clinical thresholds. Per-joint world accuracy and tolerance calibration still need real capture evidence.

Output schema 1 includes `source`, `inputMirrored`, `status`, `capturedAt`, `evaluatedAt`, `expiresAt`, `confidence`, `target`, `metrics`, and `hints`. Each hint has code, anatomical joint, severity, confidence, measured value, target, error, active tolerance, TTL, expiry and short text. TTL is bounded by **capture time +1500 ms**, not processing completion. Minimum required-joint visibility/presence supplies confidence; it is not a calibrated probability of correctness.

Three distinct agreeing samples spanning at least 450 ms confirm the full set of hints. Confirmed hints use a narrower exit threshold to avoid threshold flicker. A changed candidate immediately clears old text/hints while stabilizing. Unknown data, duplicate/out-of-order captures, >1200 ms sample gaps, backward clocks or course window/play state changes reset confirmation. The panel also discards results from an old capture context. Corrected observations clear the previous correction and become matched after confirmation. No stale correction or praise is retained while waiting.

## App integration and diagnostics

`coach/watch/pose-panel.js` owns the engine and capture-relative expiry timer. The existing camera feedback card presents the first confirmed hint or an explicitly limited image-plane observation; no extra fullscreen panel is added. Camera off/stale/background, target changes and expiry clear structured state. The text-only coach still receives the current observation/stable code and message through the existing sensor context. A new `evaluation.cpu` task measures synchronous engine computation; report diagnostics include the current structured evaluation. No Hint Manager or speech scheduling changes are part of this increment.


## Acceptance and remaining work

Automated evidence uses synthetic source landmarks with known course targets and controlled deviations, not simulated device acceptance. Tests cover every lesson's holds (each lesson file's `observe`), mirrors, aspect ratios, elbow/elevation/asymmetry/side errors, confidence gates, correction clearing, hysteresis, staleness/duplicates, panel lifecycle and repeated retarget cycles. Existing voice/course tests remain required.

Still open:

- #11: real three-motion captures, false-positive review, threshold adjustment and iPhone Safari practice acceptance; non-blocking.
- #11: before/after device baselines and sustained practice. Owner M1 acceptance is not a new performance measurement.
- M3 shared Hint state is implemented in v0.9.28; full display lifecycle and separate LLM/TTS routing continue under #5/#4.
