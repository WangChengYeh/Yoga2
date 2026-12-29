#!/usr/bin/env bash
# From Yoga2 root, with the Body Lab Python environment and a fresh npm run build.
set -euo pipefail
d=tools/coach-glb/body-lab
src=public/models/luna-v2.glb
out=${1:?Pass a new output directory}
mkdir "$out"
glb="$out/Luna-Fitness-v1.glb"
python "$d/fitness.py" "$src" "$glb"
node scripts/glb-ok.mjs "$glb" >"$out/glb-ok.txt"
node scripts/coach-outline.mjs "$glb" >"$out/outline.txt"
python "$d/measure.py" "$src" "$out/original"
python "$d/measure.py" "$glb" "$out/after"
node "$d/views.cjs" "$glb" "$out/after"
python "$d/report.py" "$out/after"
node "$d/stand.cjs" "$src" "$out/before"
node "$d/stand.cjs" "$glb" "$out/trial"
node tools/coach-glb/luna_legs_2232/legs.mjs "$src" "$out/before" holds
node tools/coach-glb/luna_legs_2232/legs.mjs "$glb" "$out/trial" holds
python "$d/compare.py" "$out"
echo "$out/compare.html"
