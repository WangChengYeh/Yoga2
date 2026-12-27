# Pose Evaluation

更新日期：2026-12-26（對照到 v0.20.89）。

The evaluation contract. Checks with real people on real devices: #11.

## The two numbers on screen

`src/coach/watch/pose-score.js` (在鏡頭) and `pose-compare.js` (像教練) give the learner, and the AI, two numbers from 0 to 9, shown big in
the top bar while the camera is on:

- **在鏡頭 (inFrame)**: how far down the body the camera sees (a joint counts when
  `usableJoint` accepts it). Head and both shoulders, the usual phone selfie, is **5**; both
  hips 6, both knees 7, both ankles 8, and 9 only when all 15 joints the pose check needs
  (`REQUIRED_POINTS`, arms and feet too) are seen. In a floor lesson the body hides the far arm
  and leg: the near side counts for both (`sidePoints`). A joint at the picture's edge
  (`atEdge`) is not judged, so it is not a 9 either. Side-on she is told to move toward her head or her feet. Less than half: nose or one shoulder 2,
  two of the three 3, none 0.
- **像教練 (match)**: how much of the coach's pose at this moment the learner does (`src/coach/watch/pose-compare.js`,
  issue 1445). Twelve joint angles are compared, left and right: shoulder, elbow, wrist, hip, knee, ankle. The target is
  the lesson done by Luna's build, mirrored (in a floor lesson seen from the side). Another coach's limbs are not the person's, so
  while another coach teaches, `luna-frame.js` (her joints and outermost skin, made by `scripts/luna-frame.mjs`) does the lesson unseen. Arms
  between hers and those of the coach on the screen are right too: 阿橘's go round his big head, and the person copies what they see (issue 2099). Each joint starts at 100 and loses 1.7 for
  every degree off; the joints seen are averaged. The whole may be at most 30 above the worst shoulder, elbow, hip or
  knee, so one of those far off is never 「很接近」. The whole body's part (the step, the turn, how far down) has no such room: the whole is at most that part's own score, and while it is told at most 69 (`NOT_GREEN`: 6 of 9; the big number is green from 7). While a warning on what can hurt holds (below), the whole is at most 35 (`DANGER`), 3 of 9: the big number is red (4 to 6 is yellow), because from two metres its colour is all that is read.
  **A wrong pose has no score** (the person, 2026-12-27, issue 2614: 「錯誤的姿勢，就沒有分數，左上兩個數字要紅色打差！X X」): in a hold, once the same thing has been read four times in a row, both numbers are a red **X** when it can hurt, when the whole body's part is not done, or when the number would be red (3 or less). Only readings of the hold itself count to the four (who comes two seconds after her is still on the way), and 戰士二式 with the feet a little too near is told with its number (`STEPPED`). In 手臂旋轉 an arm under 40° hangs and is on no circle (`HANGS`). A reading that had to be put right (`createFacing`) gets no X. The line under the camera then has no 吻合, those seconds count 0 in the move's average and are not held, and the AI is told `wrong`. An elbow a little off keeps its yellow number. The X goes with the reading that is right again.
  With the coach's upper arm level and her forearm up (仙人掌), a forearm that hangs or points ahead is at least 45° off, though the elbow's angle is the same (`raisedFore`). That 0–100 (「吻合 N%」 on the line under the camera) becomes 0–9.
  It always has a number (the person, 2026-12-12: 「像教練的值不能是 - 要有值」) and compares
  only what is in the picture; what is not seen is 在鏡頭's job (「沒看到的部分算'在鏡頭'」). Nobody in view is 0.

On the camera picture two skeletons are drawn (`pose-debug.js`): orange is the learner, green is the learner's own bone
lengths in the coach's pose, so whoever does the pose right lies on it, whatever their build. A bone that points at the phone in the coach's pose (戰士一式, the front thigh) is drawn as short as it looks (`shownOf`). The joint most off (over
16°: the pose model reads the coach's own picture up to 15° off) has a red ring. Wrists and ankles, read up to 60° off, are drawn but not judged. Each lesson's own card, from the lesson file, is shown
in turns on the line at the bottom while the move plays: first whom it may hurt, then how to breathe and 現在用力, then how it is done well, the cue, how long to hold, what it trains.

Unlike the hints, the numbers do not wait for the full-body gate, so a learner who is half
in view sees a low first number at once. A jump of 2 or more shows at once; a change of 1 shows after two
samples in a row (`ScoreDisplay`). The AI gets both as `human.scores`
(`src/coach/talk/coach-context.js`), explained in the sensor text.

## Folds, squats, twists and lunges (course packs)

Course packs (src/courses/README.md 課程包) add standing poses that a flat front picture cannot measure. `src/coach/watch/pose-body.js` measures them from the picture and the camera's 3D joints (MediaPipe `worldLandmarks`). The targets come from the same pose numbers the coach follows (`motion`), so a coach writes no camera rules.

| Pose number | Measured | Told when (`pose-compare.js`) |
|---|---|---|
| `fold` | 3D: the angle between the torso and the legs (a standing body reads 14–17°, taken off) | the hips more than 16° short; a lesson without `anyDepth` has 25° more room (`FOLD_ROOM`) |
| `knee`, `shin` (squat) | picture: how much shorter the legs are than when this person stands | under about 44 % of her depth (37 % where the words say 「減少深度」) |
| `lunge` | 3D front knee, and the front foot nearer and lower in the picture; the other foot in front is no bend. With the phone on the floor both feet are as low in the picture: then the 3D alone says which is in front, 25 cm at least | the front knee under about 37 % of her bend, and always under about 33° (`STEP_LEAST`): a step of 25 cm is standing. Her bend counts her back knee going down too (`lungeThigh`) |
| `twist` | picture: how far the nose is over the shoulders, and which shoulder is nearer, + to the person's left; in a twist no more than the nose's own share, since arms held toward the phone make one shoulder read nearer on a chest that never turned; with both hands round to that side the shoulders alone, since the face may stay to the phone | under about a quarter of her turn, or the other way |

The 3D joints cannot be used for more than that: from in front they read a 46° turn as 5°, and a squat three quarters down
as a slight bend. `Standing` (pose-body.js) keeps how this person looks standing to this phone — leg height and turn — while
the lesson asks nothing of legs or chest, so long legs or a phone to one side are not a pose.

- **手臂旋轉**: an arm anywhere on her largest circle (20° over or under level, `CIRCLE`) is right: whoever is a second or two behind her is at another place of the same circle.
- Only "not far enough" is said, never "go deeper than you are".
- **How deep a fold has to be is the lesson's** (`anyDepth: true`: 站姿前彎, 前彎柔軟度, 晚間放鬆前彎, 深度前彎, 兩腿水平拉筋, whose words say not to chase depth): from `FOLD_ENOUGH` on (18° as the pose model reads it: a flat-backed bend of 50° reads 17–33°, one of 39° under 10°), any fold is right, shallower or deeper than the coach's; standing up is not. Without it (a course pack that does not write it) her own depth is the goal. `bodyTarget` turns it into `foldLeast`, `foldShort` says how far short.
- **What can hurt comes first** (`warningOf`): the knees caving in in a squat (`knees-in`), a lunge's front knee falling in (`front-knee-in`), the tree's sole on the standing knee (`tree-foot-knee`). The comparison (`pose-compare.js` `evaluate`) puts it in the place of the joint most off, so the words, the voice, the red ring and the AI all have it, and no seconds are held while it is so. With the other foot in front, the other knee bent or the other foot up, that comes first (「前後腳換過來」): the knee read would be the back one. In the tree with both feet on the floor the words are 「左腳抬起來，腳掌貼右腿內側」. Each is judged only where the front picture can tell:
  - `knees-in`: each knee by itself, so one fallen in alone counts as both do (less how far the other is out over its foot: a phone to one side moves both the same way); feet apart, facing the phone, and at least 44 % of her way down, 36 % where the lesson's words allow less depth, as all three squat lessons do (straight legs apart have the knees closer than the feet too).
  - `front-knee-in`, front to back: the knee inside its ankle, along her own upright: how far the phone stands askew (`askew`: the least that trunk, shoulders and hips all lean the same way) is taken off first. Side to side (warrior II) the knee bends in the picture's plane, and one not bent far enough is inside its ankle too, its thigh and shin seen as long as the back leg's; caving in, it leaves that plane and one of them is seen shorter. Both must be so by 15 %: the smaller of the two is the measure. A knee over its ankle is right however long the two legs look. Small caving in, or a knee that only turns toward the phone, cannot be told from the front and is not said.
  - Each has two limits (`bodyChecks` enter/exit): a warning that holds stays until under the lower one (`warningOf` holding), so at the edge it does not come and go.
  - `tree-foot-knee`: the sole, from the ankle to the ball of the foot, at the height of the standing knee (the ankle alone is a hand's width to the side of it).
  - It is drawn on Luna too, to be read from across the mat (`src/coach/body/warning-marks.js`): ✕ on the joint that is wrong and a thick white-edged arrow to where it goes; no words. `knees-in`: both knees out; `front-knee-in`: the front knee out, across its foot to the little toe's side; `tree-foot-knee`: a foot's print and ✕ at the standing knee, one arrow up to the thigh, one down to the calf. She turns while it shows so that the arrow goes across the screen: to the front, and in warrior II, where the front foot points to the side, that foot toward the phone.
    - Which one holds is `createWarningHold` (`pose-compare.js`): it begins with the words (three readings that agree) and goes 1.2 s after the last reading that had it (`WARNING_HOLD_MS`; on a slower phone 2.2 of its readings, `WARNING_HOLD_GAPS`), so one missed reading is no flicker. On pause, in a transition and with the camera closed it goes at once, as the words do.
    - It is on the limb that mirrors the person's: their right knee, her left. A floor lesson is no mirror (none of the three is judged there).
- 「放胸前」 (`handsAtChest`): both wrists in front of the chest, no lower than the elbows. Arms hanging, or hands on the hips, are not that.
- Whom a pose may hurt, and what to do instead, is the line's first text (5 s), before the arms are up or the chest turns: 「肩頸傷、高血壓：手放胸前，不要舉過頭」, 「先諮詢醫師：孕期、骨質疏鬆」.
- 「不要舉過頭」 (站姿上舉伸展, 左右單手上舉, 晨光山式): an arm anywhere from about level (60° from the body) up where hers is overhead is right too (`underHead`); bent or hanging is still told.
- In a fold the arms are not compared (they hang, or rest on the legs or the floor), and in an `anyDepth` lesson the hips go by the 3D fold, not by the flat picture (in the deep fold too, when the knees are hidden). A wide shirt or loose hair hangs before the legs then and the model reads them at .08: that they are inside the picture is enough (`inPicture`), but not close to the lower edge, where the model puts feet that are cut off (`cutOff`): then she is asked to step back. The fold is measured from the ankles whatever their visibility.
- 弓箭步 and 戰士一式: with both feet found and neither the depth nor the picture putting the front one ahead (`NO_STEP`), there is no step, however far the knee bends: sitting on a chair was praised. The two have a limit each: with the phone 20 to 30 cm up both feet are as low in the picture, and only the depth, 7 degrees of it, tells a right 戰士一式; with the phone on the floor not even that, and the two thighs, both short in the picture (`THIGHS`), tell it. The asked foot clearly higher in the picture than the other one is the other foot in front (「換右腳在前」), whatever the depth says: a right step never reads so. In 戰士一式 with the phone 10 to 15 degrees aside the front leg hides the back one and every reading says half a step: knees and ankles read on one another with the asked foot 10 degrees ahead by the depth (`HIDDEN_LEG`) are the whole step, since a quarter of one, or standing, shows both legs. When the depth puts neither foot ahead (under 5 degrees behind), hips as low as only a whole step takes them, with the face on the front leg's side, are one too. Which foot is in front is not sure then: legs on one another read the same with the other foot in front, and only the turn of the body tells them apart, by a few hundredths of the shoulders' width. A head turned a little undoes that, so it is never used to say the foot is wrong, and the wrong foot passes there.
- A folded or squatting person is about half as tall in the same place: the "too small" gate is 0.16 of the picture for them, 0.26 in a wide stance or a lunge, 0.2 on the floor and 0.35 standing, so who was large enough standing is not asked to step nearer in the hold.
- Floor lessons, filmed from the side, use none of these, only what their own words allow (`floorBody`): the cobra's chest anywhere from about 6 cm off the mat to her high one, whichever she shows, bent knees in the downward dog, a towel in the child's pose. Whoever is not down on the mat yet is told only how to get there.
- While the body bends forward, turns, or the hands point at the camera, the flat-picture arm, elbow, side-bend and arm-symmetry checks rest, and the 0–9 match uses these measures instead.
- The framing gate does not ask a bent person to face the phone because their torso looks short (`bent`), and a turned person is judged by hip width (`turned`).
- Without 3D joints only the fold rests and the lunge goes by the feet in the picture; the squat, the twist and the warnings are read from the picture.
- Tests: `tests/pose-warnings.test.js` follows a person in the lesson from the joints to the words shown, `tests/pose-comfort.test.js` and `tests/pose-comfort-low.test.js` one who does only as much as the lesson's words allow (both through `tests/helpers/lesson-told.js`), `tests/warning-marks.test.js` to what is drawn on Luna. `tests/pose-body.test.js` uses the coach as the camera:
  - The coach's own pose at each hold gets no body hint.
  - The coach standing straight gets the hint.
  - A twist the other way is told which way to turn.
- Measured on the coach through the real MediaPipe: [LOOP_QA.md](LOOP_QA.md), `scripts/score-check.mjs`.
- Not yet checked: real people on a real phone.

## Data and boundaries

`src/coach/watch/pose-evaluation.js` consumes original MediaPipe landmarks, capture time, brightness, image aspect ratio and a course frame/play state. `coursePoseTarget` reads `motionAt`, the same authored movement parameters used by Luna. What is told comes from the coach's own skeleton at this moment (`pose-compare.js`); without it the status is `no-coach` and nothing is judged. There is no Three.js, avatar render, LLM or TTS dependency. Inputs remain labelled anatomical left/right whether the image is mirrored. Avatar display mirroring does not change the course target.

Joint angles are **image-plane** observations (from the side in a floor lesson); only the fold and the lunge also use the 3D joints (the table above). X coordinates are scaled by the camera aspect ratio before angle calculations. A single front view cannot validate 3D anatomical angles, depth, inward/outward rotation, forward knee bending, or the depth of chest opening. No safety/correctness verdict is issued.

The current conservative framing gate requires one person, visible/present major joints including feet, enough light, front orientation, a useful image size and no required joint near the frame edge. A second person counts only when found in every reading for a second, three readings or more (`createCompany` in `seen.js`, #1797); until then the judging goes on with the first. The debug bundle's `camera.people` has how often the model found two, how many were kept, and their joints. Unknown, low-confidence, cropped, multiple-person, degenerate, future or >1.5-second-old inputs produce **no correction**. Partial upper-body display in Debug remains available; it does not make a partial body valid for evaluation. In 戰士二式 the head is turned to the front hand, and at times the pose model takes that for somebody seen from behind (left and right swapped, the trunk narrow, the face behind the shoulders): who was seen from the front within the last 3 s still faces the phone, and the reading is put right (`createFacing`, `seen.js`). On the way into a pose and out of it, legs that are in the picture and not clear get no word about the light: in a forward bend her arms hide them, and the line keeps 「慢慢起身」.

## Targets and output

Evaluation runs only in course hold windows: every lesson's own `holds` (reach 6–10 s, side 8–12 s / 20–24 s, open 6–14 s, counted within the exercise). Paused/complete/transition states have no corrections. Measurements include both arm elevations relative to torso, elbows, knees, arm elevation asymmetry and anatomical torso lean. Knees are compared and told too (`KEY_JOINTS`).

One correction at a time (`pose-compare.js`): what is wrong for the whole pose first (front and back foot changed over, the wrong arm or leg up, 戰士二式 with the feet too close), then the joint most off.

| Part | Told when it is off by more than | Once told |
| --- | --- | --- |
| A joint | 16° (`CLOSE`); an arm to be level 6° more upward (`BROAD`: broad shoulders read higher). On the floor, filmed from the side: 下犬式's elbows 14° more bent (a straight arm beside the head reads 153–161°); 貓牛式's hips 14° more closed, 4° more open (`roomFor`); of the two hips, and of the two knees, the one read nearer to hers counts, because the far one is behind the body (`worseRead`); in 貓式, her head hanging, of the two elbows too: the near shoulder is read at the chin and that straight arm looks 116–143° bent, and there the hidden arm counts from a visibility of .3 (`FAINT`); 眼鏡蛇式's arms rest from 10° to 64° of chest (`CHEST_UP`, `CHEST_HIGH`) | it stays the one told until another is 8° further off (`STAYS`) |
| A part of the whole body (squat, turn, side bend, feet) | 8 after its allowance (`CLOSE_WHOLE`) | it must come 4 closer to be right (`LEAVES`) |

Whoever has their back to the phone is asked to turn round, and nothing is judged. A lesson's own words widen the limits (`bodyTarget` in `pose-body.js` reads 「放胸前」, 「扶牆」, 「減少深度」, 「不要舉過頭」 and the like): changing the words changes what is told.

These are prototype tolerances, not validated coaching or clinical thresholds. Per-joint world accuracy and tolerance calibration still need real capture evidence.

Output schema 1 includes `source`, `inputMirrored`, `status`, `capturedAt`, `evaluatedAt`, `expiresAt`, `confidence`, `target`, `metrics`, and `hints`. Each hint has code, anatomical joint, severity, confidence, measured value, target, error, active tolerance, TTL, expiry and short text. TTL runs from **capture time**, not processing completion: 1500 ms, or longer on a phone that reads slower, until the next reading has had time to come at the pace measured (`readingLife`: the detection's time and 1.5 × the time between readings). Minimum required-joint visibility/presence supplies confidence; it is not a calibrated probability of correctness.

Three distinct agreeing samples spanning at least 450 ms confirm the full set of hints. A changed candidate immediately clears old text/hints while stabilizing. Unknown data, duplicate/out-of-order captures, >3 s sample gaps (`READING_GAP_MAX`: the slowest camera still on time), backward clocks or course window/play state changes reset confirmation. The panel also discards results from an old capture context. Corrected observations clear the previous correction and become matched after confirmation. No stale correction or praise is retained while waiting. When the TTL runs out the panel takes back the words, the hint and the mark on her, and keeps the count: the next reading goes on from it. So a phone whose detection takes over a second still says how the person does. Analysis never runs under 2 FPS (`MIN_ANALYSIS_FPS`).

The seconds held (「保持 N 秒」, `pose-compare.js`) are real seconds, counted only in the lesson's holds (`holds`, `pose-rules.js` `holdOf`; so are the average, the best and the curve, and the way in and out is in none of them), while the lesson plays, the match is good enough (`HOLD_AT`), what the whole body does is done (the step, the squat, the turn, the side bend), no warning holds and the last reading could be judged (framing, light). A reading without the person lets their points go, not the seconds or the curve: the move goes on when they are seen again, and the time away is not held. A move's result is given when the next move begins or when the course ends on it.

## App integration and diagnostics

`coach/watch/pose-panel.js` owns the engine and capture-relative expiry timer. The existing camera feedback card presents the first confirmed hint or an explicitly limited image-plane observation; no extra fullscreen panel is added. Camera off/stale/background, target changes and expiry clear structured state. The text-only coach still receives the current observation/stable code and message through the existing sensor context. A new `evaluation.cpu` task measures synchronous engine computation; report diagnostics include the current structured evaluation. No Hint Manager or speech scheduling changes are part of this increment.


## Acceptance and remaining work

Automated evidence uses synthetic source landmarks with known course targets and controlled deviations, not simulated device acceptance. Tests cover every lesson's holds (against the coach's own pose; the lesson files' old `observe` is not run in a lesson), mirrors, aspect ratios, elbow/elevation/asymmetry/side errors, confidence gates, correction clearing, hysteresis, staleness/duplicates, panel lifecycle and repeated retarget cycles. Existing voice/course tests remain required.

Still open:

- #11: real three-motion captures, false-positive review, threshold adjustment and iPhone Safari practice acceptance; non-blocking.
- #11: before/after device baselines and sustained practice. Owner M1 acceptance is not a new performance measurement.

### The trunk falling forward in lunges, warriors and the triangle: measured, no reminder

Nothing is said when the trunk leans forward in 弓箭步, 戰士一式, 戰士二式 or 三角式. From the front a lean toward the phone changes the
picture's shoulder and hip points very little, so it has to be read from the model's depth (world points 11, 12, 23, 24).
Measured on pictures of Luna drawn by the app and read by the pose model:

| Lean she was drawn with | Forward angle read |
|---|---|
| the pose as taught | 7–17° |
| 25° more | 21–40° |
| 40° more | 39–62° |

So 40° can be told from the right pose, 25° cannot always. It is left out because a phone that stands tilted moves the same angle,
and no real person has tried it: a right pose could be corrected. To pick it up: take the person's own angle in a standing
move of the same visit as zero, speak only from about 25° over it for the whole of a correction's usual wait, and try it with people
and a tilted phone first.
