#!/usr/bin/env bash
# Run from the Yoga2 root in a disposable checkout. Historical figures are regenerated in place.
set -euo pipefail
L=tools/coach-glb/face-lab
G=$L/strict/glb
F=$G/ai-fit
V=$F/v2
C=$V/v3
E=$C/v4
W=$E/v5
J=$W/v6
export PYTHONPATH="tools/coach-glb:$L"
for script in "$G/build.py" "$F/build.py" "$V/build.py" "$C/build_v3.py" "$E/build_v4.py" "$W/build_v5.py" "$J/build.py" "$J/release-check/finish.py" "$J/release-check/inspect_mesh.py" "$V/profile_check.py" "$E/compare.py" "$W/report.py" "$W/occlusion.py" "$G/loomis.py"; do
    echo "$script"
    python "$script"
done
(cd "$L" && node guides-v11.cjs && node guides-canthus.cjs && node fifths-demo.cjs && node luna-match.cjs)
(cd "$G" && node guide.cjs && node loomis.cjs)
python "$L/audit/render.py"
python "$L/audit/check.py"
for glb in "$V/Luna-AI-match-v2.glb" "$C/Luna-depth-v3.glb" "$E/Luna-depth-v4.glb" "$W/Luna-depth-v5.glb"; do
    node "$L/render.cjs" "$glb" "$(dirname "$glb")"
done
python "$C/report.py"
for dir in "$C" "$E" "$W"; do python "$dir/detail.py"; done
node "$W/head.cjs"
node "$J/head.cjs"
python "$J/report.py"
node "$J/mouth.cjs"
python "$J/measure_mouth.py"
python "$L/verify_replay.py"
