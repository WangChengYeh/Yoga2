# Luna Studio

This rebuild starts from the shipped Luna at commit `122a34314512030bb212684a1b00eae3674005db`. Use the root of the Yoga2 checkout. The two PNG inputs are synthetic texture sources generated for the fictional adult character. There are no photographs of real people.

## Rebuild

The tested Linux environment uses Python 3.12.16, NumPy 2.3.5, SciPy 1.17.0, Pillow 13.0.0, OpenCV 5.1.0 and a C++17 compiler. JPEG encoding and floating point can differ between toolchains.

```sh
git show 122a34314512030bb212684a1b00eae3674005db:public/models/luna-v2.glb > /tmp/luna-in.glb
for n in 1 2; do
  sh tools/coach-glb/luna_studio/build.sh /tmp/luna-in.glb "/tmp/luna-$n.glb"
done
sha256sum /tmp/luna-[12].glb
cmp /tmp/luna-1.glb /tmp/luna-2.glb
echo "4deea48a70d887dade70fb884bc6b8717343dabb80da1b3373f1604a298ea12a  /tmp/luna-1.glb" | shasum -a 256 -c   # 這一步當時做出來的，不是現在 App 裡的
```

The expected digest is `4deea48a70d887dade70fb884bc6b8717343dabb80da1b3373f1604a298ea12a`. The source manifest also records where the edit goes in the full pipeline from the author's original avatar. The commands above reproduce the shipped-file route.

## Operations

1. Check the previous SHA-256 and remove its final folded LipPatch and private buffers. The direct pre-patch input to edit.py omits this step.
2. Project the synthetic face and hair onto the existing UV islands with barycentric interpolation in project.cpp. Coordinates are millimetres relative to the face centre. Preserve the mouth, ears and rear bun in the blend. Lower the separate brow and lash overlay alpha to 0.04 to avoid drawing them twice. Use roughness 0.96 on the head. Repair the charcoal waistband and inseam between heights 698 and 979.5 mm, keeping the existing outfit palette.
3. Apply smooth local cheek, chin, eye socket and ear displacements. Reshape the forehead, nasal tip and jaw in profile. Rotate and smooth the bun toward the nape, soften the shoulder line and bring the fingertips closer together. Transform the normals with the inverse transpose. Preserve the skeleton and mouth target definitions.
4. Smooth the top in nine weighted passes with a 7 mm displacement limit and ten normal passes. Reject any remaining reversed body triangle. Keep the arm and leg weights.
5. Run seam_paint.py, weld_seam.py and finally lip_patch.py. Follow docs/GLB_CHANGE.md before accepting a replacement.
