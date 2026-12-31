#!/usr/bin/env bash
# Run at repo root after npm run build. No production data or controller edits.
set -euo pipefail
export PYTHONPATH=tools/coach-glb
K=tools/coach-glb/face-lab/lips3001
D=$(mktemp -d)
echo "$D"
base=3029a78018b6095cc74acdc9a6763efbff22e590
git show "$base:public/models/luna-v2.glb" >"$D/base.glb"
python3 "$K/build.py" "$D/base.glb" "$D/test.glb"
mkdir "$D/live" "$D/preview"
for file in mouth.js sing-mouth.js; do
  git show "$base:src/coach/watch/$file" >"$D/live/$file"
done
for folder in live preview; do
  echo '{"type":"module"}' >"$D/$folder/package.json"
done
cp "$D/live/sing-mouth.js" "$D/preview/"
python3 "$K/fit.py" "$D/test.glb" "$D/live/mouth.js" "$D/preview/mouth.js" >"$D/coef"
node "$K/poses.mjs" "$D/base.glb" "$D/live" >"$D/w.json"
node "$K/poses.mjs" "$D/test.glb" "$D/preview" >"$D/weights"
python3 "$K/verify.py" "$D/base.glb" "$D/test.glb" "$D/weights"
python3 "$K/cover.py" "$D/test.glb" "$D/weights"
python3 tools/coach-glb/luna_chin_2230/lip_cover.py "$D/test.glb"
node tools/coach-glb/render_views.mjs "$D/base.glb" "$D/before" --lip-poses "$D/w.json"
node tools/coach-glb/render_views.mjs "$D/test.glb" "$D/test" --lip-poses "$D/weights"
python3 "$K/sheet.py" "$D"
echo "$D/compare.html"
