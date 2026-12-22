#!/bin/sh
# Luna's slimmer body and the piped lavender top (the person, 2026-12-22/23: 「身形，不要虎背熊腰」「背太粗」「再收一輪」,
# then 「Ok」 to put only the body and the top into the app). Head, face, hair, skeleton and morph targets are not touched.
#   sh build.sh in.glb out.glb     (in: luna-v2.glb with SHA-256 ddac7c35..., 0.19.156)
# Needs python3 with numpy, scipy and Pillow.
set -e
D=$(cd "$(dirname "$0")" && pwd); IN=$1; OUT=$2; TMP=$(mktemp -d)
python3 "$D/body_shape.py" "$IN" "$TMP/1.glb" --lats 0.92 --arm 0.92 --back 0.012                       # waist 0.93, bust line +9 mm
python3 "$D/body_back.py" "$TMP/1.glb" "$TMP/2.glb" --width 0.86 --flat 0.014 --trap 0.012 --delt 0.90    # back narrower and flatter
python3 "$D/body_back.py" "$TMP/2.glb" "$TMP/3.glb" --width 0.92 --flat 0.010 --trap 0.012 --delt 0.80 --deltrad 0.10
python3 "$D/arm_slim.py" "$TMP/3.glb" "$TMP/4.glb"                                                       # upper arm L 0.93, R 0.965, forearm 0.93
python3 "$D/body_tex.py" "$TMP/4.glb" "$TMP/body.jpg"                                                     # top #ac95df, white piping
python3 "$D/finish.py" "$IN" "$TMP/4.glb" "$TMP/body.jpg" "$OUT"                                          # neck seam as before, texture in
python3 "$D/armcheck.py" "$OUT"
rm -r "$TMP"
