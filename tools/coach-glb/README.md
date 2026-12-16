# Coach GLB tools

The coach in Yoga2 (`public/models/luna-v2.glb`) is a released avatar GLB changed directly by a program, never by hand.
These are the tools that make it and look at it. What "OK" means for the result is in [docs/COACH_GLB_OK.md](../../docs/COACH_GLB_OK.md).

| File | What it is |
|---|---|
| `glb_edit.py` | Changes a released avatar GLB: bust, eyes, clothes, wrists, face, belly, limbs, back, arms, elbows. Every option is one change; `public/models/luna-source.json` records the options the current coach was built with (`build`) and why each change was made (`modifications`). |
| `fit_outlines.py` | Fits one smooth change of the chin and jaw to a 45-degree and a side picture at once; `glb_edit.py --shape-field` applies it. `face-outlines-20.json` is the one in the app. |
| `viewer.html` | A page that shows a GLB in the app's own poses from any angle and hands the pictures to `recv.py`. For looking at a build before it is released. |
| `recv.py` | Receives the viewer's pictures and writes them to `./look/`. |

## Build the coach

`glb_edit.py` needs the avatar project's Python environment and its `body3d` package (the body model the avatar was built from), the avatar's released GLB and its `model_lock.json`. None of those are in this repository.

```bash
python tools/coach-glb/glb_edit.py avatar_001_rigged_lit.glb luna.glb --lock model_lock.json <the options in luna-source.json's "build">
```

Then check it and put it in place:

```bash
node scripts/glb-ok.mjs luna.glb
```

```bash
cp luna.glb public/models/luna-v2.glb
```

## Look at a build

Copy a built app (`dist/`) to a folder, put `viewer.html` in it as `zz-hand.html` and the GLB in its `models/`, serve the folder on port 8767 and run `recv.py` beside it. Open `http://localhost:8767/zz-hand.html?glb=./models/luna.glb`; in the page, `send('name', shot(time, 'lesson id', angle, height, distance))` saves a picture.

Look at every change standing, with the arms up, open and bent, from the front, 45 degrees, the side and the back, before it is released: a change that is right at rest can be wrong in a pose.
