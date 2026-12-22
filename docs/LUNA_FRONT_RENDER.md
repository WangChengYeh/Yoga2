# Luna 正面照（Blender Workbench「Studio」）與 App 裡的教練

人選的教練樣子（2026-12-13：「這張比較好看」「我們要 match 這張」「把這張圖以及如何產生這張圖的程式全部都寫出來，放進 GitHub」）。

![Luna 正面照](images/luna-front-studio.jpg)

這張是 2026-12-13 的 Luna。後來 Luna 換過臉和衣服，所以不再拿這張當比對的標準，只留著說明光和鏡頭怎麼來的。

## 這張圖怎麼來的

模型和 App 用的是同一個：`public/models/luna-v2.glb`。只是算圖的方式不同：用 Blender 的 Workbench 引擎算。

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b -t 6 --python scripts/render-luna-front.py -- public/models/luna-v2.glb docs/images/luna-front-studio
```

這行會寫出 `docs/images/luna-front-studio.png`（1200×1600）和 `.json`（各關節在世界裡和圖上的位置）。放進 repo 的 jpg 是那張 png 轉的。加 `--dark` 就是深灰背景（#383838）。

Blender 5.1 的設定都在 `scripts/render-luna-front.py` 裡：

| 項目 | 設定 |
|---|---|
| 引擎 | Workbench；光照 `STUDIO`（Blender 預設的 studio light，光跟著鏡頭） |
| 顏色 | `TEXTURE`：直接用貼圖顏色。Workbench 不用法線貼圖和粗糙度貼圖，全身一樣的光澤 |
| 色調 | Blender 預設的 AgX |
| 鏡頭 | 正交，畫面高 2 m、中心離地 0.95 m、從正面拍 |
| 姿勢 | GLB 自己的姿勢（雙手放下成 A 字） |
| 背景 | 世界顏色 (3.0, 3.15, 2.9)，經過 AgX 之後是 #e3e4e2 |

## App 怎麼跟它一樣

`src/devices/display/coach-look.js` 只改教練自己的著色，瑜伽館、地圖、各場地的光都不變：
- 三盞跟著鏡頭的光（view space），一點環境光，Blinn 高光（強度 0.4、指數 30）；
- 拿掉法線貼圖和粗糙度貼圖；
- 教練用 AgX 色調，場景的曝光會先除掉。

這些數字是用同一個鏡頭、逐點比顏色調出來的。

## 鏡頭（issue 457）

原始圖是正交鏡頭，沒有透視，從正面平拍。App 用透視鏡頭，所以要用長鏡頭才像（人 2026-12-13，issue 457「Yoga vs 原始圖」）：
- 瑜伽館的視角是 12 度（`src/devices/display/scene.js` 的 `ORBIT.fov`）。畫面對準她身體的中間，鏡頭站在大約 9 公尺外，從下往上不到 5 度看臉。原本 35 度時鏡頭在 3 公尺外，從下往上 13 度，看起來下巴抬起、眼睛往上看。
- 小鎮還是 35 度（`src/devices/stage-camera/director.js` 的 `PLAY_FOV`），進出小鎮時換過來、換回去。
- 從小鎮回來時，地圖「至少離地 11 度」的角度限制先還原，再擺正面視角，所以鏡頭是水平的。
- 主燈放在她正上方偏前（`src/devices/display/lighting.js`），影子留在腳邊。

![App（上）、Blender（中）、App 的 12 度鏡頭（下）](images/luna-app-lens.jpg)

這張是 `npm run test:luna-front` 畫的 `compare.png` 轉成 jpg。

## 比對

```bash
npm run build && npm run test:luna-front
```

`scripts/compare-luna-front.mjs` 先在攝影棚的光下把教練算一張當標準，再在六個場地（健身房、房子、運動場、擂台、沙灘、夜市）的霧和環境光下、以及用 App 自己的長鏡頭各算一次，每張都和標準比（人 2026-12-13，issue 454：「全場景都要遵守」）。教練身上平均每個顏色要差 15 以內（滿分 255），鏡頭看臉的仰角要在 5 度以內。結果寫到 `test-results/luna-front/compare.png`（上面攝影棚、中間差最多的場地、下面長鏡頭）和 `result.json`。每個動作美不美另外由 AI 逐張看（[TEST-PLAN.md](archive/TEST-PLAN.md)）。

當時（2026-12-13）的 App 和 Blender：

![App 和 Blender](images/luna-app-vs-blender.jpg)
