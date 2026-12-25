# Coach GLB tools

The coach in Yoga2 (`public/models/luna-v2.glb`) is a released avatar GLB changed directly by a program, never by hand.
These are the tools that make it and look at it. What "OK" means for the result is in [docs/COACH_GLB_OK.md](../../docs/COACH_GLB_OK.md).

| File | What it is |
|---|---|
| `glb_edit.py` | Changes a released avatar GLB: bust, eyes, clothes, wrists, face, belly, limbs, back, arms, elbows. Every option is one change; `public/models/luna-source.json` records the options the current coach was built with (`build`) and why each change was made (`modifications`). |
| `render_views.mjs` | Draws any coach GLB from the front, 45 degrees and the side, as the app draws her and under a hard light from the side, and with her head down, up and turned. |
| `fit_outlines.py` | Fits one smooth change of the chin and jaw to a 45-degree and a side picture at once; `glb_edit.py --shape-field` applies it. `face-outlines-20.json` is the one in the app. |
| `compare_views.py` | How far Luna's chin is from the two AI pictures she was made after, in mm, with limits (`match-limits.json`) and a record (`luna-match.json`) no new Luna gets in without; and pictures one above the other. |
| `face_depth.py` | How deep Luna's face is, in mm: a map from the front and four cuts from above, beside the build before and an average person (`canonical_face_model.obj`). Run for every new Luna (docs/GLB_CHANGE.md, step 5, number 9). |
| `look20.py` | Luna as a woman of 20: small changes of the face's texture and shape, every amount a setting. |
| `same_but.py` | Compares two builds part by part and says what changed: the rig, weights, UVs, body, hair, nose, eyes and mouth must not (Fail), the rest is listed. |
| `outlines.py` | Reads outlines and lays a picture on ours; used by the two above. |
| `mouth_open.py` | Gives a coach GLB its mouth (issue 1347: 「需要對嘴、不一定要露牙」): one morph target, `mouthOpen`, the lower jaw turned down about its hinge below the lips' line, which it finds from the face texture. No teeth are added. Stored sparse. `src/coach/watch/mouth.js` opens it with each syllable she says. |
| `teeth.py` | Gives a coach with `mouthOpen` the photo's own teeth in 3D (issue 1347: 「照片牙做成立體牙片」): two pieces of the face's skin in the mouth's opening, wearing the photo, cut where the teeth end; the upper teeth stay, the lower lip opens with the jaw; the skin behind is painted the mouth's dark. Run after `mouth_open.py`: `python3 tools/coach-glb/teeth.py in.glb out.glb`. |
| `teeth_rays.py` | Checks a coach made by `teeth.py` from below: rays from in front and under her closed mouth, how many first reach the dark painted behind the photo teeth; 0 passes (issue 1534 「黑」, seen on an iPhone from below). |
| `man_vest.mjs` | 阿中: the hem of his vest drawn up to just over the waist of his shorts (issue 2105). |
| `mouth_closed.py` | Adds `mouthClosed` to a coach made by `mouth_open.py` and `teeth.py` (issue 1549 「先把牙齒藏起來，然後才開始講話」): the lower lip and chin up, the upper lip a little down, the photo's teeth back; the app keeps it at 1 while she is not speaking (src/coach/watch/mouth.js). |
| `one_sided.py` | Draws her skin (Head, Body) from the front side only (issue 1534: dark strokes on her jaw seen from below): the two meshes overlap in a zigzag under the jaw, and the back of the overlapping edge showed through. Only the two materials' `doubleSided` changes: `python3 tools/coach-glb/one_sided.py in.glb out.glb`. |
| `seam_paint.py` | Repaints the seams of her skin's pictures (issue 1534: thin grey zigzag lines under her eyes and at her brow tails): the two texels along each island's edge take the colour of their own island just behind them, and the texels outside, out to 12, the nearest island texel; nothing deeper in an island changes. Runs last, after anything that repaints the skin: `python3 tools/coach-glb/seam_paint.py in.glb out.glb [Head,Body] [RIM] [PAD]`. |
| `weld_seam.py` | Welds the ring where her Head and Body meet under the jaw (issue 1534: black specks along her jaw in a close-up): each Body vertex of the ring takes its Head partner's position, normal, joints, weights and morph moves, so no crack opens in any pose: `python3 tools/coach-glb/weld_seam.py in.glb out.glb`. |
| `lip_patch.py` | Draws her closed lips again (issue 1534: 「Luna 嘴不是很好看」, a jagged line where they met and her mouth's inside at the corners): her closed mouth is drawn from the front from her own textures, the lips' line laid onto one smooth curve ending in her mouth's corners, the corners painted over, a soft crease drawn; the picture goes into a free place of her face's texture and a thin sheet (`LipPatch`, Head's material) carries it just in front of her face, brought out by `mouthClosed` only (folded inside her head at rest). Last step; built again, the sheet is drawn again. |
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

The face's shape, step by step: [docs/COACH_FACE.md](../../docs/COACH_FACE.md).
