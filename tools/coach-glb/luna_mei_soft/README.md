# Luna Mei · soft light and face contours

[Before and after at 45°](points.jpg) · [Six views](confirm.jpg) · [Previous model](../luna_mei/README.md)

## Rebuild from the released Mei

Use the dependencies in [GLB_CHANGE](../../../docs/GLB_CHANGE.md) and a checkout
containing #2196. The reference build used Python 3.12, NumPy 2.3.5 and SciPy
1.17.0 on little-endian Linux. Run from the repository root.

```sh
set -eu
work=$(mktemp -d)
git show 5fd9a6fed2968b20710856b602309351fb4ce23e:public/models/luna-v2.glb > "$work/Mei.glb"
for name in a b; do
  python3 tools/coach-glb/luna_mei_soft/model.py "$work/Mei.glb" "$work/$name.glb"
done
cmp "$work/a.glb" "$work/b.glb"
echo "dc60b4f4dbf741a45b37c9d55c868fda06d241154f4b2bd7a9a9cd6c5e06e304  $work/a.glb" | shasum -a 256 -c   # 這一步當時做出來的，不是現在 App 裡的
node scripts/glb-ok.mjs "$work/a.glb"
node --test tests/luna-eye-contour.test.js tests/stage-lighting.test.js
node scripts/luna-contour.mjs "$work/Mei.glb" "$work/before"
node scripts/luna-contour.mjs
```

The last command writes `points.svg`
and its numerical samples under `test-results/luna-contour/` locally.
Both GLBs should match SHA-256
`dc60b4f4dbf741a45b37c9d55c868fda06d241154f4b2bd7a9a9cd6c5e06e304`.

## Geometry and lighting

- `upper.py` interpolates two depth profiles along the cheek. A smooth lateral
  blend fills the shelf below the orbit and draws the centre of the orbit back
  by up to 3.6 mm. Eyelids, lashes, brows and eyeballs follow the same field.
  The skin keeps half the authored normal contribution to soften the transition.
- `lower.py` raises the centre of the lips by up to 1.953125 mm and the chin
  by 1.83 mm. Two opposing smooth displacements ease the cheek into the chin.
  The closed coordinates define the displacement at corresponding contact
  points. The folded sheet stays in place until the closed target unfolds it.
- `model.py` checks the source hash before editing. It restores the lip patch
  last and reuses the existing compact writer. The UVs, atlas, joint weights,
  triangle indices and speech controls are retained.
- The scene extra `yoga2CoachLook=luna-soft-v1` selects the soft left key,
  right fill and broad reflection in `src/devices/display/coach-look.js`.
  They use the existing material pass. The light is specific to Yoga2.
  A standalone glTF viewer uses its own lights.

## Interpreting the points

The camera matches the 1.36 m Yoga2 portrait. Scan the mesh every 0.5 mm
in the target plane. The far cornea sets eye level. Both sides of the front
view and the ±45° and ±90° views are checked with mouthClosed 0.21 and 1.
The front view follows the outer head edge and may include ears. The oblique
traces stop when the silhouette crosses from the chin to the neck.

The map marks every crest and hollow with at least 0.4 mm of prominence
on both sides. The test compares type, order and coordinates against reviewed
points. The tolerance is 2 mm horizontally and 3 mm vertically. The 45°
checks also measure the eye offset, any extra dip and the turn between
adjacent 3 mm chords. Natural nose and lip turns have their own profile
reference. These are projected distances and regression limits for this asset.
Review changed contours visually before updating the reference.
