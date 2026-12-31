# Luna J3b 對嘴與下顎驗收

對應 #2953、#2954、#2980。以 C9 的 V6 頭型為基礎，只在下顎銜接頸部的區域調整基礎網格，收嘴由額外控制處理。這版沒有重塑顱骨，也沒有驗證兩張手機回報中的所有臉部光影。GLB 13,049,744 bytes，容量上限 15,000,000 bytes。保留 C9 的兩個基礎嘴型，另加五個通道。round_jaw.py 在畫面右側下顎過渡區局部內收至多 0.18 mm，閉嘴投影折角 30.5° → 29.6°，未動七組嘴型位移。

![四種表情對照](C9-J3b.png)

## 正式版播放順序（#2980）

#2996 上線的 J3b（SHA-256 前綴 `49339a924f25`）與 v0.21.9 網頁實際下載的模型相同。與 C9 相比，21 個網格的 `mouthOpen`、`mouthClosed` 共 42 組 POSITION 位移逐值相同。

1. 透過 [createSingingMouth](../../../../src/coach/watch/sing-mouth.js) 驅動。啊沿用 `mouthOpen`，一般 0.45、重音上限 0.60。`mouthClosed` 靜止為 1，其餘通道歸零。
2. 每幀只啟用一個母音。咿 `viseme_ee` 上限 0.55，喔 `viseme_oh`、嗚 `viseme_ou` 各 0.85。非母音時可用 `mouthSmile`，上限 0.48。
3. 引擎在最後呼叫 [keepLipLoop](../../../../src/coach/watch/mouth.js) 自動調整 `mouthNarrow`（上限 0.96）與閉合量。請勿再疊加試作版 inset.mjs。結束時呼叫 reset()。

J3b 沒有選配的 eyeBlinkLeft、eyeBlinkRight。圓唇、重音與嘴角的後續調整由 #3001 追蹤。單通道幾何抽測到 1，不代表播放時可同時將所有通道設為 1。

在專案根目錄重跑，前者含 300 幀播放與重置，後者抽測 23 組幾何。v0.21.9 實測 18 項測試通過，23 組未發現翻面或超限唇片。

```sh
node --test tools/coach-glb/face-lab/jaw/runtime.test.mjs tests/mouth.test.js tests/lip-loop.test.js tests/sing-mouth.test.js
PYTHONPATH=tools/coach-glb python3 tools/coach-glb/face-lab/jaw/check.py public/models/luna-v2.glb
```

## 比對方式

同一台正交相機渲染，嘴角取 MediaPipe 61 和 291，水平投影按 3 px/mm 換算。角度由深度邊緣量得。相較 C9，嘴寬在閉嘴時約 49.8 → 49.8 mm，說話 54.7 → 48.4，重音 55.4 → 48.0，露齒笑 58.9 → 51.4。閉嘴微小量測差異來自偵測，嘴角網格沒移動。

J3 基礎模型的 glb-ok、牙齒、唇片和接縫檢查通過，same_but 只警示預定調整的下巴下方。J3b 在基礎模型加入五個通道。[抽樣結果](check.txt) 包含五個單通道的四級權重及三種混合，逐一檢查三角面與唇片。牙齒射線檢查涵蓋五個通道的滿權重與三組混合。[深度圖](face-depth-map.png) 和 [剖面](face-depth-cuts.png) 使用閉嘴幾何。舊 AI 參考圖的五項輪廓差異見 [比對紀錄](../../luna-match.json)，依 GLB_TESTS 第四節保留原始未通過數值。

## 重建

在 Yoga2 根目錄使用 Face Lab 的 Python 環境。shift.txt 為下顎輪廓修正的毫米控制量，每 3 mm 一點，從左 54 mm 到右 54 mm，閉嘴及露齒共用。這份校正僅供指定 C9。

```sh
export PYTHONPATH=tools/coach-glb
J=tools/coach-glb/face-lab/jaw
D=test-results/j3b
mkdir -p "$D"
npm run build
git show bb613e17b:public/models/luna-v2.glb > "$D/C9.glb"
node tools/coach-glb/render_views.mjs "$D/C9.glb" "$D/base/rest"
node tools/coach-glb/render_views.mjs "$D/C9.glb" "$D/base/smile" --smile
python3 "$J/build.py" "$D/C9.glb" "$D/base" "$D/J3.glb"
python3 "$J/sing.py" "$D/J3.glb" "$D/preview.glb"
python3 "$J/round_jaw.py" "$D/preview.glb" "$D/Luna-J3b.glb"
python3 "$J/check.py" "$D/Luna-J3b.glb"
node --test "$J/inset.test.mjs" "$J/runtime.test.mjs"
for mode in normal emphasis; do
  node tools/coach-glb/render_views.mjs "$D/C9.glb" "$D/base/$mode" --speech "$mode"
  node tools/coach-glb/render_views.mjs "$D/Luna-J3b.glb" "$D/new/$mode" --speech "$mode" --inset
done
node tools/coach-glb/render_views.mjs "$D/Luna-J3b.glb" "$D/new/rest" --inset
node tools/coach-glb/render_views.mjs "$D/Luna-J3b.glb" "$D/new/smile" --smile --inset
python3 "$J/measure.py" "$D/base" "$D/new"
python3 "$J/sheet.py" "$D/base" "$D/new" "$D/compare.html"
```

## 發行比對

從上述 C9 正面資料重建，或在 npm run build 後執行 `bash tools/coach-glb/face-lab/jaw/build.sh C9.glb J3b.glb`。兩次重建 SHA-256 同為 `49339a924f25195a9009ca4efb9385a44ccd572d62a3157d1c2b0bc31426a489`。對照未修下顎的 J3b 試作，21 個網格分段的 7 組嘴型位移逐值相同。runtime.test.mjs 用 Three.js 載入正式路徑的模型，在 300 幀中驗證夜總會母音互斥、七個通道的權重、各分段同步與停止後重置。這項測試不含 GPU 或手機實機。

| 表情 | C9 嘴寬 mm | J3b 內收嘴寬 mm | C9 下巴轉角 | J3b 下巴轉角 |
|---|---:|---:|---:|---:|
| 閉嘴 | 49.81 | 49.78 | 20.2° | 17.8° |
| 說話 | 54.70 | 48.37 | 23.6° | 18.0° |
| 重音 | 55.40 | 47.96 | 24.6° | 17.2° |
| 露齒笑 | 58.92 | 51.44 | 32.7° | 17.9° |

圖中使用內收控制。一般場景若只呼叫 mouth.js 的 setSpeech，沒有額外驅動 mouthNarrow，嘴寬不會自動變成表中數值。
