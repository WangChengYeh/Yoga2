# Coach GLB tools

The coach in Yoga2 (`public/models/luna-v2.glb`) is a released avatar GLB changed directly by a program, never by hand.
These are the tools that make it and look at it. What "OK" means for the result is in [docs/COACH_GLB_OK.md](../../docs/COACH_GLB_OK.md).

| File | What it is |
|---|---|
| [Body Lab C5](body-lab/c5/README.md) | Candidate derived from #2958 for pose and silhouette review, outside the active model lineage. |
| `glb_edit.py` | Changes a released avatar GLB: bust, eyes, clothes, wrists, face, belly, limbs, back, arms, elbows. Every option is one change; `public/models/luna-source.json` records the options the current coach was built with (`build`) and why each change was made (`modifications`). |
| `render_views.mjs` | Draws any coach GLB from the front, 45 degrees and the side, as the app draws her and under a hard light from the side, and with her head down, up and turned. |
| `fit_outlines.py` | Fits one smooth change of the chin and jaw to a 45-degree and a side picture at once; `glb_edit.py --shape-field` applies it. For a face more than about 1 mm off ([docs/COACH_FACE.md](../../docs/COACH_FACE.md)). `face-outlines-20.json` is the fit of 2026-12-16. |
| `compare_views.py` | How far Luna's chin is from the two AI pictures she was made after, in mm, with limits (`match-limits.json`) and a record (`luna-match.json`) no new Luna gets in without; and pictures one above the other. |
| `face_depth.py` | How deep Luna's face is, in mm: a map from the front and four cuts from above, beside the build before and an average person (`canonical_face_model.obj`). Run for every new Luna (docs/GLB_CHANGE.md, step 5, number 9). |
| `look20.py` | Luna as a woman of 20: small changes of the face's texture and shape, every amount a setting. |
| `same_but.py` | Before and after, for any edit: compares two builds part by part. After a face edit the rig, weights, UVs, body, hair, nose, eyes and mouth must be the same (Fail), the rest is listed; another edit names with `--may` what it was meant to change. Her skin and the seam at the neck are looked at in nine shapes of her mouth. 阿中 and 阿橘 have no Head and Body: every part of theirs is locked until `--may` names it. |
| `outlines.py` | Reads outlines and MediaPipe's points; used by `compare_views.py` and `luna_chin_2230/measure.py`. |
| `mouth_open.py` | Gives a coach GLB its mouth (issue 1347: 「需要對嘴、不一定要露牙」): one morph target, `mouthOpen`, the lower jaw turned down about its hinge below the lips' line, which it finds from the face texture. No teeth are added. Stored sparse. `src/coach/watch/mouth.js` opens it with each syllable she says. |
| `teeth.py` | Gives a coach with `mouthOpen` the photo's own teeth in 3D (issue 1347: 「照片牙做成立體牙片」): two pieces of the face's skin in the mouth's opening, wearing the photo, cut where the teeth end; the upper teeth stay, the lower lip opens with the jaw; the skin behind is painted the mouth's dark. Run after `mouth_open.py`: `python3 tools/coach-glb/teeth.py in.glb out.glb`. |
| `teeth_rays.py` | Casts rays from below Luna's mouth. The dark backing stays hidden. The teeth must be present, hidden at rest and visible in speech (#1534, #2421). |
| `man_vest.mjs` | 阿中: the hem of his vest drawn up to just over the waist of his shorts (issue 2105). |
| `mouth_closed.py` | Adds `mouthClosed` to a coach made by `mouth_open.py` and `teeth.py` (issue 1549 「先把牙齒藏起來，然後才開始講話」): the lower lip and chin up, the upper lip a little down, the photo's teeth back; the app keeps it at 1 while she is not speaking (src/coach/watch/mouth.js). |
| `one_sided.py` | Draws her skin (Head, Body) from the front side only (issue 1534: dark strokes on her jaw seen from below): the two meshes overlap in a zigzag under the jaw, and the back of the overlapping edge showed through. Only the two materials' `doubleSided` changes: `python3 tools/coach-glb/one_sided.py in.glb out.glb`. |
| `seam_paint.py` | Repaints the seams of her skin's pictures (issue 1534: thin grey zigzag lines under her eyes and at her brow tails): the two texels along each island's edge take the colour of their own island just behind them, and the texels outside, out to 12, the nearest island texel; nothing deeper in an island changes. Runs last, after anything that repaints the skin: `python3 tools/coach-glb/seam_paint.py in.glb out.glb [Head,Body] [RIM] [PAD]`. |
| `weld_seam.py` | Welds the ring where her Head and Body meet under the jaw (issue 1534: black specks along her jaw in a close-up): each Body vertex of the ring takes its Head partner's position, normal, joints, weights and morph moves, so no crack opens in any pose: `python3 tools/coach-glb/weld_seam.py in.glb out.glb`. |
| `lip_patch.py` | Draws her closed lips again (issue 1534: 「Luna 嘴不是很好看」, a jagged line where they met and her mouth's inside at the corners): her closed mouth is drawn from the front from her own textures, the lips' line laid onto one smooth curve ending in her mouth's corners, the corners painted over, a soft crease drawn; the picture goes into a free place of her face's texture and a thin sheet (`LipPatch`, Head's material) carries it just in front of her face, brought out by `mouthClosed` only (folded inside her head at rest). Last step; built again, the sheet is drawn again. |
| `viewer.html` | A page that shows a GLB in the app's own poses from any angle and hands the pictures to `recv.py`. For looking at a build before it is released. |
| `recv.py` | Receives the viewer's pictures and writes them to `./look/`. |

## 哪個資料夾是現在的

App 裡的 Luna 是從上往下一步一步做出來的，最後一列就是現在的。每個資料夾只有那一步的程式和當時的紀錄：裡面的圖和數字是**那一版**的，不是現在的。現在的數字看 `luna-outline.json`、`luna-match.json`。要改 Luna，從最後一列的「做出來」（就是 `public/models/luna-v2.glb`）開始，做法見 [GLB_CHANGE.md](../../docs/GLB_CHANGE.md)。

| | 資料夾或程式 | 改了什麼 | 在哪裡合併 | 從 | 做出來 |
|---|---|---|---|---|---|
| 歷史 | `luna_studio` | 臉、髮型、衣服的整理 | #1827 | `ddac7c35` | `4deea48a` |
| 歷史 | `lunar_texture.py` | 短褲接縫、髮際、換裝用的貼圖 | `03f613ea7` | `41c2b1d5` | `f60bbdd8` |
| 歷史 | `luna_mira` | 臉和說話的嘴形 | #2132 | `f60bbdd8` | `078cb7a6` |
| 歷史 | `luna_aurora` | 臉的弧線、髮絲、眼睛 | #2132 | `078cb7a6` | `9f41488e` |
| 歷史 | `luna_petal` | 輪廓和牙齒 | #2132 | `9f41488e` | `deb16b6a` |
| 歷史 | `luna_willow` | 後面的頭髮和髮際 | #2174 | `deb16b6a` | `e3ef2c14` |
| 歷史 | `luna_mei` | 臉、虹膜、微笑 | #2196 | `e3ef2c14` | `e0a2f244` |
| 歷史 | `luna_mei_soft` | 眼窩、臉頰、下巴 | #2207 | `e0a2f244` | `dc60b4f4` |
| 歷史 | `luna_mei_2179` | 袖口、褲管、牙齒的顏色 | #2218 | `dc60b4f4` | `d1d09cb2` |
| 歷史 | `luna_top_2222` | 上衣背後和領口 | #2222 | `d1d09cb2` | `5ab12315` |
| 歷史 | `luna_chin_2230` | 整個頭照三張圖 | #2230 | `5ab12315` | `6bc96203` |
| 歷史 | `luna_legs_2232` | 雙腿 | #2273 | `6bc96203` | `ebd6efd2` |
| 歷史 | `luna_cheek_2230` | 臉頰、瀏海、圓臉 | #2377 | `ebd6efd2` | `cdc17c3e` |
| 歷史 | `luna_relief_2371` | 下巴加寬 | #2466 | `cdc17c3e` | `44ac1edf` |
| 歷史 | `luna_fibres_2371` | 髮絲、小腿、下巴底下 | #2466 | `44ac1edf` | `f3fdd0dd` |
| 歷史 | `luna_jaw_2371` | 下顎弧線、睫毛 | #2480 | `f3fdd0dd` | `42e3292a` |
| 歷史 | `luna_arc_2371` | 閉嘴的下顎、睫毛尖 | #2484 | `42e3292a` | `c4e761cb` |
| 歷史 | `luna_light_2371` | 仰視時兩頰的明暗 | #2522 | `c4e761cb` | `639516ca` |
| 歷史 | `luna_contour_2371.py` | 閉嘴時臉頰到下巴的線 | #2576 | `639516ca` | `5b4f7b09` |
| 歷史 | `luna_low_chin_2371.py` | 往上近看時下巴兩側的邊緣 | #2589 | `5b4f7b09` | `cf23da6d` |
| 歷史 | `luna_jaw_smile.py` | 下半臉加寬、微笑少露牙齒 | #2678 | `cf23da6d` | `d49a4ddd` |
| 歷史 | `luna_soft_smile.py` | 嘴角放鬆、牙齒暖色、髮際線 | #2702 | `d49a4ddd` | `8abc614f` |
| 歷史 | `luna_sideburns_2739.py` | 兩邊鬢角的髮流、左耳上方的接縫（只改貼圖） | #2739 | `8abc614f` | `4c93d371` |
| 歷史 | `luna_2924` | V6 下巴接縫與髮髻高度（候選檔 fb29930e） | #2924 | `4c93d371` | `1a2aed0e` |
| 歷史 | `luna_v6_fringe_lashes` | 眉心瀏海離開皮膚、上睫毛變細並貼合眼瞼 | #2929 | `1a2aed0e` | `ea26e3fe` |
| 歷史 | `luna_shoulder_2941` | 收順前肩與肩後，保留背中線 | #2941 | `ea26e3fe` | `c6d6ec2e` |
| 歷史 | `luna_legs_2945` | 腳跟、腳踝、小腿、膝蓋 | #2945 | `c6d6ec2e` | `2e3760e7` |
| 歷史 | `luna_hip_2949` | 髖、膝內側、腳踝與腳趾、褲腰 | #2949 | `2e3760e7` | `7a0f5397` |
| 歷史 | `luna_face_2949` | 鼻側、臉頰、眼下、鼻根、上下唇周圍和下巴 | #2949 | `7a0f5397` | `37b327db` |
| 歷史 | `luna_body_2952` | 肩寬與胸圍 | #2952 | `37b327db` | `ee0df645` |
| 歷史 | `body-lab/c5` | 站姿的臀腿側面（C5S）；彎腿的形狀由 App 套上（`scripts/luna-bend.mjs`） | #2949 | `ee0df645` | `16155caa` |
| 歷史 | `body-lab/c9` | C9 站姿和動態腿部修正，見該目錄的重建方法 | #2949 | `16155caa` | `9039e9c6` |
| 歷史 | `face-lab/jaw` | J3b 下巴及唱歌嘴型 | #2980 | `9039e9c6` | `49339a92` |
| 歷史 | `luna_edges_3009` | 袖口、下襬及褲頭貼圖平順化 | #3009 | `49339a92` | `e6dd4aa8` |
| 歷史 | `face-lab/lips3001` | 先跑 face-lab/cheek2954，再做嘴型 J4 | #2954、#3001 | `e6dd4aa8` | `7b394136` |
| **現在** | [body-lab/local3088](body-lab/local3088/) | 左下巴法線、短褲前緣和褲口 | #3088 | `886f5e1f` | `2ad40be1` |
| Sport 01 | `body-lab/sport01` | 運動服沿用花瓣 01 的身型，保留 J4 頭部 | #3108 | `7b394136` | `886f5e1f` |

指紋是 SHA-256 的前 8 碼，全部的在 `public/models/luna-source.json`。`speaking_2223` 是阿中和阿橘的，不是 Luna 的。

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
