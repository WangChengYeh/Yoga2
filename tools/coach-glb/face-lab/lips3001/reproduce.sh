#!/usr/bin/env bash
# Run at the Yoga2 root with a built website and the GLB Python environment.
set -euo pipefail
export PYTHONPATH=tools/coach-glb
P=$PYTHONPATH/face-lab/lips3001
J=$PYTHONPATH/face-lab/cheek2954
A=$(mktemp -d)
echo "$A"
base=8caf277db
model=public/models/luna-v2.glb
git show "$base:$model" >"$A/base.glb"
mkdir "$A/live"
for f in mouth.js sing-mouth.js; do
  git show "$base:src/coach/watch/$f" >"$A/live/$f"
done
echo '{"type":"module"}' >"$A/live/package.json"
python3 "$J/build.py" "$A/base.glb" "$A/k.glb"
python3 "$P/build.py" "$A/k.glb" "$A/lips.glb"
python3 "$P/light.py" "$A/lips.glb" "$A/test.glb"
echo "d7a2d2b479d24764f5e2b17d08c4336b2a7b87b95ccbe101a30e365bb7474d61  $A/test.glb" | shasum -a 256 -c
python3 "$P/fit.py" "$A/test.glb" >"$A/fit.json"
cmp "$P/coefficients.json" "$A/fit.json"
node "$P/poses.mjs" "$A/base.glb" "$A/live" >"$A/w.json"
node "$P/poses.mjs" "$A/test.glb" >"$A/weights"
python3 "$P/verify.py" "$A/base.glb" "$A/test.glb" "$A/weights"
python3 "$P/cover.py" "$A/test.glb" "$A/weights"
python3 "$J/check.py" "$A/base.glb" "$A/test.glb"
node "$PYTHONPATH/render_views.mjs" "$A/base.glb" "$A/before" --lip-poses "$A/w.json"
node "$PYTHONPATH/render_views.mjs" "$A/test.glb" "$A/test" --lip-poses "$A/weights"
python3 "$P/sheet.py" "$A"
node "$PYTHONPATH/render_views.mjs" "$A/base.glb" "$A/rest-before"
node "$PYTHONPATH/render_views.mjs" "$A/test.glb" "$A/rest-new"
python3 "$J/compare.py" "$A"
python3 "$J/compare.py" "$A" --detail
echo "$A/compare.html and $A/face.png"
