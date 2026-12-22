# Luna's slimmer body and piped top

`sh build.sh luna-v2.glb out.glb` rebuilds `public/models/luna-v2.glb` from the previous file
(SHA-256 `ddac7c353c056a0dfe3d73753ca8a36929b78f1119d7061e72e0099a5f861c06`, 8,762,272 bytes, 0.19.156).
Two runs on one machine give the same bytes.

Only the Body primitive (positions, normals) and the body texture change. Head, face, hair, lashes, brows,
teeth, lips, skeleton, morph targets, materials and triangle count stay byte-identical.

| step | script | what it does |
|---|---|---|
| 1 | `body_shape.py --lats 0.92 --arm 0.92 --back 0.012` | waist 0.93 (width, half in depth) at navel height; upper back 12 mm flatter; lats 0.92; shoulder caps 0.92; bust line lifted 9 mm, the fold under it eased |
| 2 | `body_back.py --width 0.86 --flat 0.014 --trap 0.012 --delt 0.90` | back from the shoulder blades to the armpits 0.86 wide; upper back 14 mm flatter; trapezius 12 mm lower; shoulder caps 0.90 (upper and outer side only, so the armpits stay closed) |
| 3 | `body_back.py --width 0.92 --flat 0.010 --trap 0.012 --delt 0.80 --deltrad 0.10` | a second, gentler pass of the same (width 0.92, not 0.88: the back's sides by the armpits keep enough skin for tests/slow/back-top.test.js, issue 488; the outline from behind is the same to the pixel) |
| 4 | `arm_slim.py` | upper arm 0.93 left, 0.965 right (evens the two), forearm 0.93; smooth ramps from the shoulder cap to the wrist |
| 5 | `body_tex.py` | top #c7b6e8 -> #ac95df keeping each texel's light and shade (its soft edge too); the front hem carried about 2 mm lower (`HEM_GROW`, default 5 texels), since the darker colour read as a higher hem; white piping 6.5 mm in from the top's own edge and two curved lines down the front; the painted fold under the bust evened |
| 6 | `finish.py` | body vertices within 2.5 cm of the neck seam back to their old place (head and body meet exactly as before); texture in |
| 7 | `armcheck.py` | Python port of tests/helpers/arms.js: girth L 23.9 / R 23.4 cm, forearm 0.836 / 0.794, largest bump 2.1 mm. A port of tests/helpers/back-top.js on the result (before the lip sheet): 237 points on the back's sides (over 200), top share 0.021, hem front 1.070 m, back 1.072 m |

Needs python3 with numpy, scipy and Pillow.

## In the record's order (issue 1534: the lip sheet is the last step)

From the source the order is `... one_sided.py && sh luna_body/build.sh && seam_paint.py && weld_seam.py && lip_patch.py`.
From the shipped 0.19.156 file, `sh from_shipped.sh luna-v2.glb out.glb` does the same: `build.sh`, then
`strip_lip_patch.py` (the old sheet out), `seam_paint.py ... Body` (the head is unchanged and its seams were painted
before, so its texture keeps its bytes), `weld_seam.py`, and `lip_patch.py` last. `NO_LIP=1` stops before the lip sheet
(for a machine without opencv); on the machine that wrote this, that file's SHA-256 is `1411c31c9892d9722ed7b3ca6d6fd3edb7dda3c41914bbb22528a9cc75ea90d5` (other library versions can give other bytes; two runs on one machine give the same).
