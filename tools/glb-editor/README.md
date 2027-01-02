# GLB Editor

Standalone, local browser editor for GLB meshes and base-color textures. The editor runs entirely on the user's device. Models and photos are selected locally and are never uploaded by the editor.

## Build

From this directory, run `npm ci`, `npm test`, then `npm run build`. Open `dist/GLB-Editor.html` in a WebGL-capable browser. The generated file includes Three.js and works offline.

## Use

Open a GLB, choose an editable mesh, and use rectangle, circle, lasso, or point growth. Point growth supports color sensitivity, expansion size, repeated steps and per-click selection undo. Preview uniform fill, neighboring-color smoothing or a local photo projection, then apply and save a new GLB. In photo preview, adjust scale, rotation, position and edge feather. Feather blends inward from the selection boundary in texture pixels, leaving pixels outside the selection unchanged.

Texture editing requires UV coordinates and an embedded base-color texture or a material without a base-color texture. Shared textures affect all meshes that use them. The current editor edits one texture target per session. UV seams can stop connected growth. Photo projection uses the current view. Keep the source GLB as a backup.

## Maintain

`editor.js` contains the viewer, selection, texture editing and GLB export logic. `layout.html` contains the interface and styles. `build.mjs` bundles the editor into a portable HTML file. Generated files and installed dependencies are excluded from Git. Do not commit personal GLBs, photos, or generated private textures.

## Verify

From `tools/glb-editor`:

```sh
npm ci
npm test
npm run build
npm run test:browser
```

The browser test requires Google Chrome at its standard macOS location. Set
`CHROME_PATH` to the Chrome executable on other systems. It generates a
synthetic UV plane and photo, checks projection orientation and feathering,
then checks exported texture pixels, unchanged geometry and UV buffers, and
reloads the exported GLB. No personal model or photo is included in the test.

Feather distance is measured in UV texture pixels. UV seams and overlapping
UV islands can affect the result because shared texels are shared by all
surfaces using the texture. Inspect the model from multiple angles before saving.

## 自動化照片貼合 CLI

`photo-to-glb.py` 可批次執行 UV 選區、照片投影、邊緣羽化與 GLB 另存。
使用 Python 3 與 `requirements-cli.txt` 安裝依賴。

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-cli.txt
python photo-to-glb.py --model input.glb --list-materials
python photo-to-glb.py --model input.glb --material 0 \
  --photo photo.jpg --output result.glb \
  --polygon '[[0.25,0.25],[0.75,0.25],[0.75,0.75],[0.25,0.75]]' \
  --feather 32 --scale 1 --strength 1
```

選區可用 `--polygon`（正規化 UV 頂點，左上為原點）、`--mask mask.png`
（白色選取）或 `--seed 0.5,0.5 --tolerance 24`（依貼圖顏色做連通選取）。
`--rotate` 為角度，`--x` 與 `--y` 為選區寬高比例的位移。
`--feather` 使用貼圖像素，`--strength` 範圍為 0 到 1。
輸出預設不可覆寫，需覆寫時使用 `--force`，來源模型永遠不可覆寫。

此工具需要指定材質與 UV 選區。它不會從照片自動辨識模型上的部位。
材質共用 UV 時，同一貼圖座標會影響該材質的所有使用者。
僅支援內嵌單一 BIN 的 GLB 2.0、未變換的 TEXCOORD_0 和一般內嵌貼圖。
原始網格與 UV 保留。使用前請確認選區對應的 UV，匯出後從不同角度檢查。

CLI 測試可執行 `python -m unittest discover -s tests-cli -v`。
