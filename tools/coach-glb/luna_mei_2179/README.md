# Luna Mei · #2179

[Smile](smile.jpg) · [Armholes](armholes.jpg) · [Shorts](hems.jpg) · [Hair and neck](warrior.jpg) · [Six views](confirm.jpg)

[Checks](checks.md) · [Contour landmarks](points.svg) · [Outline overlay](outline.svg) · [Recorded samples](../luna-outline.json)

These edits start from the soft-lit Mei in #2207. The two AI images
[three-quarter](ai-45.png) and [profile](ai-side.png) are visual references
from the earlier Luna work. The first is the original oblique portrait
used for the 45° comparison. Its camera is not calibrated. Neither image
supplies texture pixels or guides a change in face geometry.

## Rebuild

Run from the repository root with the dependencies in
[GLB_CHANGE](../../../docs/GLB_CHANGE.md), a C++17 compiler and the libjpeg
development files. The reference build used little-endian Linux, Node 24.24.0,
Python 3.12, NumPy 2.3.5, SciPy 1.17.0, Pillow 13.0.0 and libjpeg-turbo 2.1.5
for the coefficient transfer. These tools are only used during authoring.
The checkout must contain commit f118b60. If shallow, obtain that commit first.

```sh
set -eu
dir=tools/coach-glb/luna_mei_2179
work=$(mktemp -d)
git show f118b60fb39c4461360c2779c79fcc1f4f0b39c6:public/models/luna-v2.glb > "$work/MeiSoft.glb"
c++ -O2 -std=c++17 "$dir/blocks.cpp" -ljpeg -o "$work/blocks"
for i in first second; do
  python3 "$dir/model.py" "$work/MeiSoft.glb" "$work/$i.glb" "$work/blocks"
done
cmp "$work/first.glb" "$work/second.glb"
echo "d1d09cb2f00a1ac69f1289cd05e2345573621ee0db325f12b8d29e37a07d1ede  $work/first.glb" | shasum -a 256 -c   # 這一步當時做出來的，不是現在 App 裡的
node "$dir/check-sleeves.mjs" "$work/MeiSoft.glb" "$work/first.glb"
python3 "$dir/check_cuffs.py" "$work/MeiSoft.glb" "$work/first.glb"
node scripts/glb-ok.mjs public/models/luna-v2.glb
node scripts/coach-outline.mjs --record --pictures "$dir/ai-45.png,$dir/ai-side.png"
node --test tests/luna-eye-contour.test.js tests/coach-outline.test.js
node scripts/luna-contour.mjs "$work/MeiSoft.glb" "$work/before"
node scripts/luna-contour.mjs "$work/first.glb" "$work/after"
cmp "$work/before/points.json" "$work/after/points.json"
npm run build && npm run test:pose-sheet -- --only y1-tree
ONLY=y1-warrior-2 COACH=luna ZOOM=3 npm run test:pose-review
```

## What changes

1. Verify the source SHA-256 and detach the folded lip sheet. In
   `sleeve-uv.mjs`, pose the original body at 17 s of tree pose and
   interpolate positions for the Body atlas texels across UV islands.
   `sleeves.py` blends the front and side arcs with a small rest-pose
   correction for the raised left arm. Sample neighbouring cloth and skin
   on the posed surface and extend colour into unused padding at the seams.
2. In `shorts.py`, follow the existing cuff on each of eight atlas sections.
   A five-sample median rejects dark specks. Smooth the line with a
   3.5-texel Gaussian and feather the cloth-to-skin transition across 1.12
   texels. The edit fades out within six texels of the hem.
3. In `blocks.cpp`, take new JPEG coefficients only for 8 × 8 blocks
   intersecting the edits. The Body atlas uses 4:4:4 sampling. For the
   4:2:0 Head atlas transfer only luminance, preserving both chroma planes.
   Verify that decoded pixels in every unmarked block are identical.
4. In `smile.py`, reduce the yellow-green tint in the two corner regions
   on the cheek, lip surround and closed lip sheet. Adjust enamel colour
   on the eight crowns and a small swatch in the TeethPhoto PNG. Preserve
   its alpha and the highlights on the teeth.
5. In `hair.py`, soften the lighting transition from the scalp to the hair
   below the bun and carry the local hair texture across the strips behind
   the ears. The silhouette and overall lighting stay fixed.
6. In `tuck.py`, pull the two outer edges of the hidden tongue root inward.
   It follows the head, while the skin blends neck and head movement.
   The two pink spots in Warrior II were parts of the root poking through
   the skin. Check both holds at 19.5 and 54.5 seconds from behind.
7. Restore the folded lip sheet last. Check the changed buffer views,
   compact the file and reload every view. External positions, UVs,
   indices, skin weights, bones, speech targets, materials and the Yoga2
   lighting tag are unchanged.

## Measuring the edges

The two diagnostic scripts report where the cloth-to-skin boundary is
missing or crosses the same scan more than once. Compare the old and
new files in that order. The armhole check scans 161 horizontal lines per
side in tree pose at 0.5 mm spacing, with the original colour and the
show's `paintTexel` classifier. The cuff check follows 680 radial directions
per thigh, sampling every 0.2 mm from 671 to 706 mm above the origin. It
uses the red channel and the warm skin weight from the show shader. The
rendered views also check how filtering and the four outfits affect edges.
