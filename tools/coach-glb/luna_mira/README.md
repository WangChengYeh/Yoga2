# Luna Mira

Built from the published Iris binary in Yoga2 commit
9ee88d7e25a47ba1468655337ffa94d69c7eda01. The supplied Violet and Iris
had identical geometry, skinning and expressions. Iris had the newer
seam treatment. The body from PR 1823 is separate.

## Rebuild

Run in Yoga2 after applying the patch. Use bash. The existing project
tools use Python with NumPy, scipy, Pillow and OpenCV. The eye shader
uses Node.js with pngjs. The app itself has no new dependencies.

~~~sh
git show 9ee88d7e25a47ba1468655337ffa94d69c7eda01:public/models/luna-v2.glb > Iris.glb
git show 9ee88d7e25a47ba1468655337ffa94d69c7eda01:public/models/luna-source.json > Iris.json
npm install --prefix tools/coach-glb/luna_mira --no-save --package-lock=false pngjs@7.0.0
python tools/coach-glb/luna_mira/build.py Iris.glb Mira-A.glb
python tools/coach-glb/luna_mira/build.py Iris.glb Mira-B.glb
cmp Mira-A.glb Mira-B.glb
echo "078cb7a668c24b91dce90d7b07c8c38ffd718fbed0f2bfd0ac7325bd92dba6e7  Mira-A.glb" | shasum -a 256 -c   # 這一步當時做出來的，不是現在 App 裡的
python tools/coach-glb/luna_mira/manifest.py Iris.json Mira-A.glb Mira.json
node scripts/glb-ok.mjs Mira-A.glb
~~~

Verified with NumPy 2.3.5, scipy 1.17.0, Pillow 13.0.0, OpenCV 5.1.0,
Node 24.24.0 and pngjs 7.0.0. Source SHA is checked before processing.
Different numerical libraries or encoders can affect binary identity.

## Method

1. Set aside the folded LipPatch. Deform lids, brows, globes, corneas
   and eyelashes together. Central orbital scale is 1.076 horizontally
   and 1.139 vertically, tapering to zero displacement outside the eyes.
   Refine cheeks, nose, chin (up to 3.9 mm lift), and neck. Smooth the
   hair volume and tuck stray hair strands back toward the scalp.
2. Shade chestnut irises on the existing 256 × 256 atlas. Use upper shadow,
   radial fibres, a limbal ring and reflections consistent across both eyes.
3. Smooth the shoulder weights on shared vertices, 21 passes with 0.32
   arm bias. Re-weld all 229 head and body seam vertices.
4. Reuse both baked atlas images without recompressing them. Restore the
   original folded lip sheet in the final slot. Insert two skinned surfaces
   before it to animate the lips and dental arch using existing materials
   and the existing two controls. The default is a closed smile.
5. Refresh bounds including sparse deltas. Clear unused joint indices
   and add buffer targets. The skeleton and 14 material names are preserved.

The upstream build and texture_finish entries describe the earlier authoring
stages. mira_finish records the operation from the pinned Iris GLB. The
candidate reuses the baked skin seams and folded sheet instead of repainting
them. It updates frame data, the page cache key, the WebP and the corresponding
model and picture hashes. The original model license and credits still apply.
