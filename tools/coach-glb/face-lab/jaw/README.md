# Luna J3b 對嘴試作

對應 #2953、#2954、#2980。以 C9 的 V6 頭型為基礎，只在下顎銜接頸部的區域調整基礎網格，收嘴由額外控制處理。這版沒有重塑顱骨，也沒有驗證兩張手機回報中的所有臉部光影。GLB 13,049,744 bytes，超出 12,471,000 bytes 的限制，僅供串接。原本的雙通道驗收工具還需要支援新增通道。

![四種表情對照](C9-J3b.png)

## 播放順序

1. 用 Three.js 載入同目錄的 Luna-J3b.glb。沿用 mouth.js 的 setSpeech 寫入 mouthOpen、mouthClosed。一般說話峰值 0.45，重音 0.60。啊直接沿用 mouthOpen。
2. 每幀先清除前一幀的附加表情，再給 viseme_ee、viseme_oh、viseme_ou 或 mouthSmile 權重。試接建議咿與微笑先用 0–0.6，喔與嗚單獨用 0–1，避免多個母音同時打滿。尚未驗證任意混合。沒有眨眼通道。
3. 渲染前呼叫 [drawInCorners(coach)](inset.mjs)。這會更新 mouthNarrow，閉嘴回到零，喔與嗚會減少額外內收。只有 GLB 不會自動驅動嘴形。微笑圖使用原始露齒表情加內收，沒有另外疊加 mouthSmile。

## 比對方式

同一台正交相機渲染，嘴角取 MediaPipe 61 和 291，水平投影按 3 px/mm 換算。角度由深度邊緣量得。相較 C9，嘴寬在閉嘴時約 49.8 → 49.8 mm，說話 54.7 → 48.4，重音 55.4 → 48.0，露齒笑 58.9 → 51.4。閉嘴微小量測差異來自偵測，嘴角網格沒移動。

J3 基礎模型的 glb-ok、牙齒、唇片和接縫檢查通過，same_but 只警示預定調整的下巴下方。J3b 在基礎模型加入五個通道。[抽樣結果](check.txt) 包含五個單通道的四級權重及三種混合，逐一檢查三角面與唇片。牙齒射線檢查涵蓋五個通道的滿權重與三組混合。未完成正式發行驗收。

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
python3 "$J/sing.py" "$D/J3.glb" "$D/Luna-J3b.glb"
python3 "$J/check.py" "$D/Luna-J3b.glb"
node --test "$J/inset.test.mjs"
for mode in normal emphasis; do
  node tools/coach-glb/render_views.mjs "$D/C9.glb" "$D/base/$mode" --speech "$mode"
  node tools/coach-glb/render_views.mjs "$D/Luna-J3b.glb" "$D/new/$mode" --speech "$mode" --inset
done
node tools/coach-glb/render_views.mjs "$D/Luna-J3b.glb" "$D/new/rest" --inset
node tools/coach-glb/render_views.mjs "$D/Luna-J3b.glb" "$D/new/smile" --smile --inset
python3 "$J/measure.py" "$D/base" "$D/new"
python3 "$J/sheet.py" "$D/base" "$D/new" "$D/compare.html"
```
