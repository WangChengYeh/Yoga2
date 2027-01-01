# Luna Sport 01

Luna in sportswear uses the 1,019 absolute Body positions and normals of outfit 01.
Start with J4 from 23613c3c0. No head, skeleton, skin weights, UVs, texture or
mouth target edits. The 01 JSON also includes a 0.04 mm forward adjustment to
vertex 763 (rounded to Float32) relative to #3110 to keep triangle 445 above
5% of its J4 area. Both outfits therefore use exactly the same surface.

Run in this checkout from the repository root with dependencies installed.
Use a new output path. The builder refuses to overwrite files.

    git show 23613c3c0:public/models/luna-v2.glb > /tmp/J4.glb
    node tools/coach-glb/body-lab/sport01/build.mjs /tmp/Sport01.glb /tmp/J4.glb
    cmp /tmp/Sport01.glb public/models/luna-v2.glb
    node tools/coach-glb/body-lab/sport01/baseline.mjs /tmp/J4.glb
    node tools/coach-glb/body-lab/sport01/compare.mjs /tmp/J4.glb /tmp/Sport01.glb
    node --test tests/petal.test.js tests/luna-bend.test.js

The C9 standing correction fades when the legs bend. Its index set also
contains 125 positions and 215 normals in the wardrobe adjustment. Store
the J4 values at this intersection in sport01-bind.js so only the original
standing correction fades. The additional torso delta stays active. Body Lab
uses the same J4 coordinates to adapt the offline C5 reference independently.
The neck fixture measures the original forward change against J4 even though
switching clothing now leaves the entire body surface unchanged.

The comparison applies the actual wardrobe selection to J4 and checks every
Body position and normal against the sports candidate in mountain, squat,
warrior II, tree and child pose. The two GLBs are required, in that order.

[Same cameras before and after](standing.png) · [Six candidate views](confirm.jpg)

The new sports top follows the lower chest more closely. Its hem is slightly
wavy in front. Neck height, head, arms, hips, and the standing leg contours
are unchanged. See the release record for the separate AI head comparisons.

[Sports and Petal](comparison.png) · [Matched motion frames](motion.png)

## Skinning and regression data

- The old rig compressed the new surface in cat-cow, especially where vertices
  721 and 763 approach within a fraction of a millimetre. Fit the influences
  around the short edges together, distribute abdominal flexion over the
  neighbouring rings, and feather the neck correction below the head seam.
  The fixed Float32 table in weights.json stores the fitted result, not a new
  rig. It was selected by joint sweeps and held-pose checks. No skin index,
  bone, or triangle changed. The largest individual weight change is 0.10569.
- Run `python3 tools/coach-glb/body-lab/sport01/verify_skin.py /tmp/J4.glb /tmp/Sport01.glb`.
  same_but.py accepts only the exact J4 to Sport 01 Body weight arrays, checks
  the 604 changed rows against the table, and checks normalization, signs and
  the 0.106 delta bound. Other weight changes still fail, including a single
  changed float in an allowed row. The table is limited to the 01 surface.
- The two Dunhuang actions changed in bb54f413c after the 55-clip reference
  in 72a277073. To isolate model changes, record only those two motions on
  c5f80140a with the unchanged released J4 model. Compare frame 157 of
  dunhuang and frames 21 and 735 of dunhuang-lotus in motion.png. Reference
  data for the other 53 actions and all isolated joints stays unchanged.
  The 0.5 percentage point, 0.4 peak increase and 8x hard caps are unchanged.
  The following commands use a separate checkout of that revision.

    mkdir -p /tmp/J4motion
    node tools/coach-glb/body-lab/joints/motion.mjs /tmp/J4motion 40 55
    node tools/coach-glb/body-lab/joints/motion.mjs /tmp/J4motion 54 55

  Read each file's regions[name].peaks in reference.names order. The test
  below compares the new reference against those J4 results without writing.
    node tools/coach-glb/body-lab/sport01/verify_reference.mjs /tmp/J4motion
