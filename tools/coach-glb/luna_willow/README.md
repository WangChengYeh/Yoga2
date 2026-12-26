# Luna Willow

[Six confirmation views](confirm.jpg) · [GLB checks](../../../docs/GLB_CHANGE.md)

Start with **Petal**, the GLB in Yoga2 0.20.37. The source hash is checked before changing any data. For a rebuild from an earlier model, follow the [Petal instructions](../luna_petal/README.md) first. `willow_finish` in the source manifest records the step after `petal_finish`.

## Rebuild

Run at the repository root on little-endian Linux. Use the Python dependencies in [GLB_CHANGE](../../../docs/GLB_CHANGE.md), a C++17 compiler, libjpeg-turbo development headers and Node with pngjs 7.0.0. There is no new runtime dependency. The release bytes were produced with NumPy 2.3.5, libjpeg-turbo 2.1.5 and Node 24.24.0. Other JPEG encoders or math libraries can change the hash.

```sh
set -eu
dir=tools/coach-glb/luna_willow
base=82c03149424e696c6a716f12dc07543e79e7535e
git show "$base:public/models/luna-v2.glb" > Petal.glb
git show "$base:public/models/luna-source.json" > Petal.json
npm install --prefix "$dir" --no-save --package-lock=false pngjs@7.0.0
g++ -std=c++17 -O2 -ffp-contract=off -Wall -Wextra "$dir/groom.cpp" -o groom -ljpeg
python "$dir/model.py" Petal.glb Willow.glb ./groom
python "$dir/model.py" Petal.glb repeat.glb ./groom
cmp Willow.glb repeat.glb
python "$dir/manifest.py" Petal.json Willow.glb Willow.json
echo "e3ef2c1402b6a133617e1f60d76d19b426d5b8ca2e4b7e65fb772078d6cc1f76  Willow.glb" | shasum -a 256 -c   # 這一步當時做出來的，不是現在 App 裡的
node scripts/glb-ok.mjs Willow.glb
```

## Hair and nape

1. Set aside the folded LipPatch. The rear panel uses a 71 × 85 grid. Map its full length once to the unused rectangle (1752,64)–(2360,472) on the 4096 px Head atlas. The lower 19 rows taper inward by up to 18 mm so the outer shell meets the scalp inside the roots. Recompute those normals. The bun keeps its spiral.
2. Rasterize the scalp, gathered layer and rear neck in the same rest coordinates in millimetres. The strand direction follows a sweep around the ears and up to the knot. Vary the hairline and fine hairs over the nape. Match the skin below it on both sides of the welded neck seam. Use the existing top rows of LashesBrows for the brows, warming the three strand swatches below row 140. The face, body geometry, joints, speech shapes and 14 materials are unchanged.
3. Remove old submerged locks and low-bun wisps, keeping the three exposed crown locks and all lashes. Collapse 16 alternating interior rows of the gathered layer and eight buried rings in the knot. Retain boundary samples, the visible knot and all nonzero speech deltas. Put the unmodified folded LipPatch back last. The welded head/body mesh is never split or re-painted across the face.
4. Retain original JPEG coefficients outside edited blocks on all referenced surfaces. Discard only high frequencies of unused blocks outside the UV coverage plus a two-block margin. Keep average colours there for mipmaps. Share identical binary prefixes via distinct buffer views. Reload and compare every view byte for byte.

The result is **12,471,000 bytes and 190,259 triangles**, down 3,370,972 bytes and 25,176 triangles from Petal. These measurements set the inclusive production caps in `tests/helpers/coach-ok.js`.

## Colour samples

Index the Body texture with the mesh UVs in GLB rest space, in millimetres. Select whole triangles whose three vertices meet the criteria. Rasterize at the original 3960 px resolution with integer pixel coordinates and take the per-channel median of the covered texels, counting each texel once.

| Front panel | Position | Texels | RGB |
|---|---|---:|---|
| Top | abs(x − 2) < 49, 1130 < y < 1220, z > 25 | 18,158 | #C9B9EA |
| Shorts | abs(x − 82) < 39, 745 < y < 840, z > 10 | 14,345 | #3A3947 |
