# Sport 01 local candidate

From Yoga2 23613c3c0 use a new destination file. Keep the original J4 as the live reference for comparison.

    node tools/coach-glb/body-lab/sport01/build.mjs /tmp/Sport01.glb
    node tools/coach-glb/body-lab/sport01/compare.mjs /tmp/Sport01.glb
    node scripts/glb-ok.mjs /tmp/Sport01.glb
    node --test tests/petal.test.js

The 1,019 absolute Body rows come from #3110. The original GLB supplies sports UVs, textures, rig, and face. The runtime patch identifies the candidate and keeps shared torso offsets independent of the fading standing correction. sport01-bind.js stores original J4 values for the intersection of Petal rows with the position and normal indices of LUNA_BEND. The comparison exercises the actual outfit switch on original Luna and checks all Body position and normal entries in five pose samples against the sports candidate. No production assets or release manifests replaced.
