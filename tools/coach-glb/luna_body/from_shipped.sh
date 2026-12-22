#!/bin/sh
# Rebuilds the new Luna from the shipped 0.19.156 file in the record's order: the body steps, then the seam paint, the
# jaw weld and the lip sheet last (issue 1534). The head's texture keeps its old bytes until lip_patch.py draws the sheet.
#   sh from_shipped.sh luna-v2.glb(0.19.156, ddac7c35...) out.glb
# Needs python3 with numpy, scipy, Pillow, and opencv for lip_patch.py.
set -e
D=$(cd "$(dirname "$0")" && pwd); T=$(cd "$D/.." && pwd); IN=$1; OUT=$2; TMP=$(mktemp -d)
sh "$D/build.sh" "$IN" "$TMP/1.glb"
python3 "$D/strip_lip_patch.py" "$TMP/1.glb" "$TMP/2.glb"
python3 "$T/seam_paint.py" "$TMP/2.glb" "$TMP/3.glb" Body       # the head's seams were painted before and it is unchanged
python3 "$T/weld_seam.py" "$TMP/3.glb" "$TMP/4.glb"
[ -n "$NO_LIP" ] && cp "$TMP/4.glb" "$OUT" || python3 "$T/lip_patch.py" "$TMP/4.glb" "$OUT"
rm -r "$TMP"
