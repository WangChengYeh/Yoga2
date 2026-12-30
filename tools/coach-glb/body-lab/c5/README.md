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
