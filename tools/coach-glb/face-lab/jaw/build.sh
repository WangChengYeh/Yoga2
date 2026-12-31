#!/bin/bash
set -euo pipefail
export PYTHONPATH=tools/coach-glb
jaw=tools/coach-glb/face-lab/jaw
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
node tools/coach-glb/render_views.mjs "$1" "$work/rest"
node tools/coach-glb/render_views.mjs "$1" "$work/smile" --smile
python3 "$jaw/build.py" "$1" "$work" "$work/J3.glb"
python3 "$jaw/sing.py" "$work/J3.glb" "$work/J3b.glb"
python3 "$jaw/round_jaw.py" "$work/J3b.glb" "$2"
