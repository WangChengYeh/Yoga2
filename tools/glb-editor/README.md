# GLB Editor

Standalone, local browser editor for GLB meshes and base-color textures. The editor runs entirely on the user's device. Models and photos are selected locally and are never uploaded by the editor.

## Build

From this directory, run `npm ci`, `npm test`, then `npm run build`. Open `dist/GLB-Editor.html` in a WebGL-capable browser. The generated file includes Three.js and works offline.

## Use

Open a GLB, choose an editable mesh, and use rectangle, circle, lasso, or point growth. Point growth supports color sensitivity, expansion size, repeated steps and per-click selection undo. Preview uniform fill, neighboring-color smoothing or a local photo projection, then apply and save a new GLB. In photo preview, adjust scale, rotation, position and edge feather. Feather blends inward from the selection boundary in texture pixels, leaving pixels outside the selection unchanged. A photo is blended into what is round it: `邊緣羽化` fades its edge, `融入周圍顏色` leads its colors to the ones at the edge (0: the photo's own colors). In a script `project({match: 0..100})`, 0 unless given.

Texture editing requires UV coordinates and an embedded base-color texture or a material without a base-color texture. Shared textures affect all meshes that use them. The current editor edits one texture target per session. UV seams can stop connected growth. Photo projection uses the current view. Keep the source GLB as a backup.

## Maintain

`editor.js` contains the viewer, selection, texture editing and GLB export logic. `layout.html` contains the interface and styles. `build.mjs` bundles the editor into a portable HTML file. Generated files and installed dependencies are excluded from Git. Do not commit personal GLBs, photos, or generated private textures.

## In the app

The web page's Cosplay hall opens this same editor as 「造型編輯」 (`src/flow/look-editor.js`): it loads `layout.html`, `editor.js` and
the files it imports straight from this directory, with the page's own copy of Three.js, so no build is needed and a merged
change reaches the page. Keep the `/*APP*/` script line, the Content-Security-Policy tag and the element ids in `layout.html`:
the page relies on them (`tests/look-editor.test.js`). `window.glbEditor`, at the end of `editor.js`, is the only way in and out;
`in-app.css` lays the tools out for a finger. No tool is hidden there: everything in the header, the toolbar and the panel at the
right is in the menu 「更多工具」 (`src/devices/display/editor-menu.js`: View, Edit, Parts, Files), which moves the elements of `layout.html`
by id. Put a new tool in one of those places, or name it in `MENU`. Two things differ in the app: a script runs in a sandboxed
frame without the page's storage or network (`runApart`; its calls are answered one after the other, and its file needs the
line `export default`), and `exportGLB` does not run the glTF validator. A new word a person sees there needs
its English in `src/devices/language/en/editor.js`.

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

## GLB in → GLB out

`glb-pipeline.mjs` 是自動部署前處理入口。輸入 GLB 已有貼圖時，會自動建立
UV 覆蓋範圍、修補島邊緣與外圍留白，接著以 Khronos glTF Validator 檢查。
只有零驗證錯誤才會建立輸出檔，既有輸出不會被覆寫。

一次安裝依賴後執行：

```sh
npm ci
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-cli.txt
./glb-in-out.sh input.glb output.glb
```

可用 `GLB_PYTHON` 指定 Python 執行檔。預設優先處理名稱為 Body、Head、Skin、
Face 的材質。沒有這些名稱時會處理具有 UV0 的不透明基色貼圖材質。
可用 `--materials 0,1` 指定材質索引。邊緣寬度可用 `--rim 2 --pad 12` 調整。

這個流程處理 UV 島接縫，會保留網格、UV 和其他材質。它不會辨識照片中的部位、
移除模型上的物件，或自動上傳到商店。已烘焙在同一 UV 島內的照片邊界需要
先用照片貼合工具指定選區。驗證零錯誤代表格式通過檢查，視覺品質仍需依模型檢視。

## HTML 執行 JavaScript 腳本

先執行 `npm ci && npm run build`，以 Chrome 開啟
`dist/GLB-Editor.html`。按「執行腳本」，同時選擇一支可信任的
`*.glb-task.js`、GLB 和照片。瀏覽器只會讀取你選取的檔案。
腳本會依序載入模型、選取 UV 區域、貼照片、套用並下載 GLB。
腳本範例在 `examples/photo-task.glb-task.js`，請依模型調整材質索引及 UV 頂點。

腳本匯出前會用 Khronos glTF Validator 檢查完整 GLB，發現錯誤時停止下載。
格式警告可由 `await exportGLB('result.glb')` 的回傳值取得。
原始網格、UV、骨骼與動畫保留。UV 座標以貼圖左上角為原點。
同一材質可重複呼叫 selectUV、project、apply 以處理多個區域。
視覺品質仍需檢視。瀏覽器會要求確認執行腳本，請只執行可信任的檔案。
