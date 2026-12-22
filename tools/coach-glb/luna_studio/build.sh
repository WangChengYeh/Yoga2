#!/bin/sh
set -eu
d=$(dirname "$0")
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
python "$d/edit.py" "$1" "$work/model.glb"
for step in seam_paint weld_seam lip_patch; do
 python "$d/../$step.py" "$work/model.glb" "$work/model.glb"
done
cp "$work/model.glb" "$2"
