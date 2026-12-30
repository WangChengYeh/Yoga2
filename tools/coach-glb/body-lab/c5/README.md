# Luna C5 candidate · PR #2961

Body Lab builds this candidate separately from the production model history. The input is #2958 (`ee0df645`), the output is `d9e5c17d`. Both full hashes are checked in build.py. From the repository root, with NumPy, SciPy, Pillow, Node 22 and Chrome available, run

```sh
npm ci
npm run build
D=tools/coach-glb/body-lab/c5
out=$(mktemp -d)
python3 "$D/build.py" public/models/luna-v2.glb "$out/C5.glb"
python3 "$D/shoot.py" "$out/C5.glb" "$out/photos"
```

The 16 views include P01–P10, Y01–Y04, default and locked P01. Compare standing.json, curves.csv and palm.csv. Use separate instances for photo.mjs and c5.mjs. Review all eight high-flexion samples in knee8.csv alongside the images. Zero intersections alone cannot establish a natural curve. See flex.csv and review.csv for limitations.

Shipping requires runtime integration, GLB provenance, #2218 review and the production history entry described in docs/GLB_CHANGE.md. Merging the tools alone leaves the active coach unchanged.

## Reproduction check after #2958 landed

The base GLB downloaded from GitHub Pages at main commit `3ceb7de3a` matched BASE in build.py. Rebuilding the candidate before and after relocating the tools produced byte-identical GLBs. All 16 views rendered after the move and the complete standing.json matched byte for byte. This verifies the poses and measured curves, without requiring identical pixel rounding across GPU drivers.

To repeat with the same input and environment, run the commands above twice with separate temporary directories, save their paths as first and second, then run

```sh
cmp "$first/C5.glb" "$second/C5.glb"
cmp "$first/photos/standing.json" "$second/photos/standing.json"
```

## Follow-up to Agent 3's review of #2961

Use a fresh instance per studio. After building C5 above, run the following commands in separate processes. The loader wraps only the offline rig entry point. The active app, metrics, limits, release model and release record are unchanged.

```sh
node --loader "./$D/preview-loader.mjs" "$D/verify.mjs" "$out/C5.glb" > "$out/check.json"
node --loader "./$D/preview-loader.mjs" scripts/bent-body.mjs "$out/C5.glb"
```

The driver calibrates joint preparation against sparse positions from the matching #2958 topology, then restores C5. Flexion and leg separation control the local corrections. Squat variants, tree and child also blend paired contact offsets in millimetres by knee angle. The pose driver must be used for every frame. Copying the GLB alone loses this behaviour. verify.mjs checks hashes, replay order, reset of positions and normals, threshold failures and significant regressions against the release record.

The root screenshots and CSVs above document the earlier trial. Current evidence is in [recheck](recheck/). In each image the columns are #2958, #2961 and the revised preview at identical camera settings.

- [Knee contact](recheck/knees.png) and [eight samples](recheck/knee8.csv)
- [Hip corners](recheck/hips.png) and [bent knees and abduction](recheck/bends.png)
- [All 116 release measurements](recheck/places.csv) with units as in scripts/bent-body.mjs. Zero regressions means zero flagged by worse(), not identical geometry.
- Trial leg audit at 8111913ae91c057ec5747457316a329e9f4ca1a5, tools/coach-glb/leg-release/gate.mjs, run with the same loader. Across 2,920 frames and 5,292 mesh checks its separate trial baseline gives 49 notices [before](recheck/before.txt) and 186 [after](recheck/after.txt). Status REVIEW. The eight local knee samples still have zero intersecting pairs. Review the additional folds, contacts and shape changes before considering integration. Phone performance, face review and in-app playback are outstanding.
