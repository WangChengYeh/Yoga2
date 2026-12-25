# A half-body picture through the pose model

`half-body-luna.jpg` is Luna from head to chest, as a phone's camera sees someone near it, drawn with the app's own lights: `npm run build && node tools/coach-glb/render_views.mjs public/models/luna-v2.glb <folder>`, its `half.png` saved as a JPEG. No photo of a real person is kept in this repository.

The test runs the repository's SHA-256-verified Pose Landmarker Lite model file on the picture, then feeds its real output into the app's own AI skeleton code.

## Reproduce

Use Python 3.12 in a virtual environment, Node.js 22+, and Linux CPU libraries `libegl1` / `libgles2` where needed:

```sh
npm ci
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r tests/requirements-pose-photo.txt
npm run test:pose-photo
```

The native adapter uses MediaPipe Python 0.10.21; the website uses Tasks Vision. The model weights are identical and verified. This checks the model and the app's skeleton code, not browser rendering.

Landmarks go to ignored `test-results/pose-photo/` and are regenerated on every run. The picture is not modified.

## Observed result

- Input: 900 × 1200; model frame: 384 × 512.
- One pose detected. Nose and both shoulders are visible; the shoulder midpoint is derived from those shoulders.
- Three valid upper-body links: nose → shoulder midpoint, left shoulder → midpoint, right shoulder → midpoint.
- Hips, legs and feet are outside the picture or have insufficient confidence, so they must not be drawn.

## Activation evidence regression

`activation-evidence.json` retains only selected engine/gesture flags and relative timing from the uploaded v0.9.12 debug package. It contains no camera/scene image, transcript, generated greeting, full user agent, report ID or absolute timestamp. It covers first speech without activation, followed by a user-activated system-voice request whose start event arrived 46 ms later. Since both activation and voice selection changed, this evidence does not isolate which browser restriction caused the initial failure, nor prove physical speaker output.

# People for the camera

`camera/*.jpg`: Luna and 阿中 near a phone's camera (face, half body, 下犬式), and the two of them together, drawn by `node scripts/camera-people.mjs`; no photos of real people. The iPhone app's own test shows them to the app in place of the camera's picture: one person must never be called two (issue 1797). `ios/device-test.sh --camera-people` on the iPhone, `ios/test.sh --camera-people` on a simulator.
