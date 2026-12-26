# Luna Mei

[Willow and Mei, same camera](portrait.jpg) · [Six confirmation views](confirm.jpg) · [Model checks](../../../docs/GLB_CHANGE.md)

Mei starts with [Willow](../luna_willow/README.md) in Yoga2 0.20.47.
The same 52 bones, skin weights, triangle indices, 14 materials and two
speech controls drive the model. The geometry has 190,259 triangles.
The file size goes from 12,471,000 to 12,377,776 bytes.

## Rebuild

From the repository root, use the dependencies in
[GLB_CHANGE](../../../docs/GLB_CHANGE.md). The measured environment was
little-endian Linux, Python 3.12, NumPy 2.3.5, SciPy 1.17.0 and OpenCV 5.1.0.
The source commit must be available locally.

```sh
set -eu
base=1f7755545b43be6babed5965f8b8a03b57aae196
work=$(mktemp -d)
git show "$base:public/models/luna-v2.glb" > "$work/Willow.glb"
for name in first second; do
    python3 tools/coach-glb/luna_mei/model.py "$work/Willow.glb" "$work/$name.glb"
done
cmp "$work/first.glb" "$work/second.glb"
echo "e0a2f244dca1d306c18eab57f9897e6e00c72db823f6122f0def8bf3ff6d7d28  $work/first.glb" | shasum -a 256 -c   # 這一步當時做出來的，不是現在 App 裡的
node scripts/glb-ok.mjs "$work/first.glb"
node --test tests/luna-lip-patch.test.js tests/coach-picture.test.js
```

Expected SHA-256 for both outputs is
`e0a2f244dca1d306c18eab57f9897e6e00c72db823f6122f0def8bf3ff6d7d28`.

## Source layers

1. `model.py` verifies Willow's SHA-256 before indexing its vertices.
   `lin.npz` stores the intermediate Lin portrait as 68 editable sets of
   vertex samples. For example, `p1_POSITION_rows` holds the zero-based
   vertex numbers on the head and `p1_POSITION` their coordinates in metres.
   The other fields use the original glTF units and types. Positions, normals,
   UVs, vertex colours and speech offsets are applied to the existing parts.
   Changes include the jaw, eyes, oral cavity and lashes.
   Unlisted rows come from Willow. The archive contains no executable objects.
2. `head.jpg` is the painted UV atlas shared by the face, hair and lip sheet.
   `iris.png` contains the two warm irises. These are authored inputs.
   Keeping their encoded bytes avoids recompressing the face on each build.
   All portrait assets remain covered by [LICENSE-LUNA](../../../LICENSE-LUNA.md).
3. `sculpt.py` works in millimetres. It first sets the closed lip contour
   (gain 0.97), then adds smile and cheek motion (0.91) and chin motion
   (0.83). The closed target cancels the smile displacement. Eight upper
   crowns follow the upper lip at the preview expression (mouthClosed 0.21).
   Crown height gain is 1.04 and the lip colour adjustment uses 0.90.
   The contact rows share a grid of 2⁻¹⁹ m. The last rounding step checks
   triangle orientation near complete closure. Vertex colours attenuate
   the old painted corners when the jaw opens.
4. The folded LipPatch comes back last. Its mouthOpen displacement stays
   exactly zero. Only mouthClosed can unfold it. Willow's compact writer
   packs shared data and verifies all views after reloading.

The source manifest records this stage as `mei_finish` after `willow_finish`.
The rear hair keeps Willow’s positions and UVs. The full width of the gathered hair
uses its original region in the head atlas. This prevents a mirrored centre streak.
Only the GLB and regenerated application assets ship to players.
