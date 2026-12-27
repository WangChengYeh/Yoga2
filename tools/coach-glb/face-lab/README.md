# Luna 臉部分析與 GLB 校正

以 [AI 正面照](strict/glb/Luna-AI.png) 作為這次造型的目標。原始 Luna → 三庭五眼與 1.618 實驗版 → AI 對照版 V1 → 畫面左眼及鼻部微調 V2。這條實驗流程不替換 App 內的模型，正式換模另依 [GLB_CHANGE](../../../docs/GLB_CHANGE.md) 驗收。

[五官疊圖](strict/glb/ai-fit/v2/Luna-v2-features.png) · [深度圖](strict/glb/ai-fit/v2/depth-map.png) · [剖面曲線](strict/glb/ai-fit/v2/depth-cuts.png) · [五官數據與點號](strict/glb/ai-fit/v2/features.json) · [深度與轉角](strict/glb/ai-fit/v2/asaro.json)

## 先看結果

| 與同一張 AI 照比 | V1 IoU | V2 IoU | V2 平均邊界距離，臉寬 400 px |
|---|---:|---:|---:|
| 畫面左眼 | 94.85% | 98.50% | 0.131 px |
| 畫面右眼 | 97.14% | 97.37% | 0.241 px |
| 鼻部 | 94.73% | 97.95% | 0.370 px |
| 外唇 | 96.89% | 98.56% | 0.286 px |

左眼、鼻部都未達這次指定的 99%。只在同一張調參照片上量測，不能外推到其他角度或表情。重新渲染和偵測會導致微小差異，尤其眼睛面積小。口唇等其他部位的分數也會隨全臉定位改變。

![正面五官重疊率](strict/glb/ai-fit/v2/Luna-v2-features.png)

## 深度怎麼看

[face_depth.py](../face_depth.py) 用閉嘴表情，移除頭髮干擾，以 Z-buffer 每 0.5 mm 取最近表面，每 5 mm 畫等深線。眼、鼻底、上唇、嘴巴沿用原始 Luna 的固定世界高度，改模後要檢查切線是否仍通過目標部位。曲線在離中線左右 30 mm 處取平均歸零，便於看形狀。

| 固定切面 | 量法，左右平均 | MediaPipe 網格 | V1 | V2 | V2 減網格 |
|---|---|---:|---:|---:|---:|
| 1502 mm | 眼頭相對眼球前方的凹深 | 1.2 | 0.6 | 0.6 | −0.6 |
| 1465 mm | 鼻底高度，臉頰由 30 到 50 mm 後退量 | 9.4 | 11.8 | 11.8 | +2.4 |
| 1450 mm | 上唇高度，同上 | 12.3 | 11.9 | 11.9 | −0.4 |
| 1433 mm | 嘴巴高度，同上 | 14.4 | 11.8 | 11.8 | −2.6 |

單位 mm。[原始輸出](strict/glb/ai-fit/v2/depth.json) 中的「一般人臉」是依眼距縮放的 468 點 canonical_face_model.obj。它沒有提供族群常模或及格區間。專案第 5 步第 9 項要求看圖和記錄數值，沒有規定達標數字。鼻底列量的是臉頰，不能用它推算鼻尖要移幾毫米。

![四條深度曲線](strict/glb/ai-fit/v2/depth-cuts.png)

兩版橘綠曲線大致重合，表格四捨五入至 0.1 mm 後相同。另用 depth_compare.py 在未歸零的同一網格比較，左眼區與鼻區平均絕對深度差分別為 0.069、0.207 mm。V2 只移 xy，固定位置取樣時碰到的表面仍可改變。這是兩版差值，單張 AI 照無法給出深度真值。

**建議** 保留眼頭與鼻尖。先確認切面高度，在相同鏡頭、嘴形與側光下檢查兩邊 45° 和側面。若視覺上也認為鼻底高度臉頰過陡、嘴角旁過平，再分區試調並重跑正面疊圖。不能把兩個差值直接套給頂點。

## 方法與標準

| 方法 | 觀察內容和基準 | 實作 |
|---|---|---|
| 三庭 | 髮際、眉部平均、鼻底 2、下巴 152 垂直分段，各約 1/3。髮際為估計，缺值時不算 | extract.py、measure.py |
| 五眼 | 眼瞼交會處，不計眼線。兩眼寬取平均，五段各約一眼。人工圖用耳廓估位，自動版用 234、454 臉頰點及 33、133、362、263 眼角，兩套外段不可混比 | trio.cjs、measure.py |
| 黃金比例 | 髮際到下巴除以臉頰寬。實驗版 1.618，AI 約 1.553，後續以 AI 優先 | trio.cjs、front.json、Luna-AI.json |
| Loomis | 頭球、側切面、中軸與眉鼻頦定位。正面構圖近似，靠人工檢視 | loomis.cjs |
| Asaro | 每條剖面左右各取距中線 20、35、50 mm 的深度 a、b、c，算 atan2(b−c,15) 減 atan2(a−b,15)。比較同側轉折角，沒有規定角度 | depth_compare.py、measure.py |
| Reilly | 顴頰、眼眶、口鼻與下顎節奏線看連續性。另以 21 點顎線插值至 101 點看弧長與轉角 P90，無統一分數 | reilly.cjs、measure.py |
| 嘴巴與表面 | 嘴寬相對臉寬及鼻寬、唇縫在下庭的位置、上下唇厚比。固定閉嘴狀態再比 AI | mouth.py、mouth.cjs |
| 下顎 | 眼線下 50 標準像素起比較封閉區域。1.618 版 96.00%，V1 99.72%，只涵蓋下臉 | overlap.py、overlap.cjs、contour.cjs |
| 五官 | 左右各 16 點眼裂、30 點鼻部代理區、20 點外唇。綠實線為模型，紅虛線為 AI，無法量虹膜與鼻尖前突 | analyze.py、v2/features.py、v2/features.cjs |

各圖獨立以臉頰中點 x、四眼角平均 y 對齊，臉頰寬等比縮至 400 px。五官不另移動。IoU = 100 × 交集面積 / 聯集面積。雙眼合計採交集總和除以聯集總和。沿兩邊輪廓各等距取 3000 點，量到對方邊界的最短距離，合併算均值與 P95。僅限正面，未做透視還原。

## 重跑

在 Yoga2 根目錄使用 Python 3.14、uv、Node 22 及 Chrome。模型來源 SHA-256 以 glb.json 為準。若正式版已更新，請使用本文件加入時的 Git 版本在獨立工作區執行。不要略過來源檢查。

```sh
set -e
L=tools/coach-glb/face-lab
G=$L/strict/glb
F=$G/ai-fit
V=$F/v2
export PYTHONPATH=tools/coach-glb
uv venv --python 3.14 .venv-face
. .venv-face/bin/activate
uv pip install -r "$L/requirements.txt"
npm ci
npm run build
run=$(mktemp -d)
python "$L/analyze.py" --out "$run/overlay"
python "$L/extract.py"
python "$L/measure.py" --hairline 530
python "$L/compare_face.py" --ai-hairline 229 --glb-hairline 530
python "$G/build.py"
python "$F/build.py"
python "$V/build.py"
node "$L/render.cjs" "$V/Luna-AI-match-v2.glb" "$run/views"
python "$L/analyze.py" --fit "$run/views/front.png" --out "$run/fresh"
python tools/coach-glb/face_depth.py "$V/Luna-AI-match-v2.glb" --before "$F/Luna-AI-match.glb" --out "$run/depth"
python "$L/depth_compare.py"
echo "$run"
```

- 開啟 fresh/Luna-v2-features.html 可切換底圖與輪廓。換資料用 --ref、--before、--fit 指定三張單人正面 PNG，--out 必須是新目錄。inputs.json 記錄姿態與影像雜湊。
- 五視圖是早期測試，與最終 AI 基準照分開。comparison.json 僅正面通過，兩斜面需複核，側面未檢出。compare_face.py 檢查左右方向、歪頭、俯仰與偏航差。不可將提示詞的角度當實測。
- 以下使用保存的點位與人工標記重畫歷史比較。第一組為原始、1.618、AI，第二組為 1.618、V1、AI。各階段的 before 與 fit 意義不同。

```sh
(cd "$G" && node trio.cjs && node loomis.cjs)
(cd "$F" && python features.py && python mouth.py && python overlap.py && node features.cjs && node compare.cjs && node reilly.cjs && node contour.cjs && node mouth.cjs && node overlap.cjs)
(cd "$V" && python features.py && node features.cjs)
```

V2 用 best.npy 的 13 組 xy 位移、固定外圈與平滑徑向基底函數調整局部，更新法線與表情位移。檢查骨架、材質、UV、權重、索引及 z。重建結果 SHA-256 為 6bd819f0ae3d976b9e45cfaad4af602fac1f11c2b3d2197164a33638a898656a。三份衍生 GLB 均由程式產生，不進正式資產目錄。

選用 `python "$V/refine.py" "$run/search" --steps 1` 從現有參數估計局部導數，嘗試降低左眼、鼻部誤差並限制右眼、唇部退步。每次重新載入 GLB，速度較慢。輸出 best.glb 與 best.png，trial.glb 為最後嘗試。用 analyze.py 再驗證 best.png。此搜尋沒有保證達到 99%。

延伸閱讀包括[臉部分段](https://cosmoderma.org/canons-of-ideal-facial-dimensions-and-facial-beauty/)、[Loomis](https://www.proko.com/course-lesson/how-to-draw-the-head-front-view)及 [Reilly](https://finearttutorials.com/guide/the-reilly-abstraction/)。轉角、取樣區、姿態閾值和 IoU 是本工具的工程定義。

## Luna V3 到 V6 候選模型

從上面的 V2 產物繼續。在專案根目錄執行，原始 public/models/luna-v2.glb 的 SHA-256 為 4c93d3719ba8ad28f5e79324b094a9349a158e11b7487233cc0a26ecd6dd3096。

```sh
export PYTHONPATH=tools/coach-glb
V=tools/coach-glb/face-lab/strict/glb/ai-fit/v2
J=$V/v3/v4/v5/v6
python "$V/v3/build_v3.py" &&
python "$V/v3/v4/build_v4.py" &&
python "$J/../build_v5.py" &&
python "$J/build.py" &&
python "$J/release-check/finish.py"
node scripts/glb-ok.mjs "$J/release-check/candidate.glb"
node scripts/coach-outline.mjs "$J/release-check/candidate.glb"
```

V3 調鼻樑和鼻側，V4、V5 修眼窩剖面，V6 調下巴弧線。影片使用 Luna-arc-v6.glb。候選檔 candidate.glb 另保留原始舌頭、修正閉嘴時唇齒頂點間距並平滑法線。候選檔供審查，不取代正式站模型。需複核側光、下顎輪廓及以含髮髻總高計算的身材比例。依 docs/GLB_CHANGE.md 完成獨立檢查後再上線。

重做影片請先使用含 PR #2921 的嘴形程式，在有 Meijia 語音、ffmpeg 和 Chrome 的 macOS 執行以下命令。語音時間軸會依系統語音版本重新產生。

```sh
python "$J/speech/voice.py"
bash "$J/speech/make.sh"
```

## 校正流程與回歸驗證

使用上方「重跑」的 Python 環境、Chrome 和 npm run build。請在獨立的乾淨工作目錄執行，圖表與 jaw.json 等歷史輸出會在原位置重建。完整流程已在 macOS 測試，髮際線報表使用系統 Helvetica 字型。影片需另跑上方語音步驟。

```sh
bash tools/coach-glb/face-lab/replay.sh
```

[基準資料](baseline/)保存這一次的數值。verify_replay.py 驗證 V6 與候選檔的 SHA-256、CSV 取樣是否齊全、兩版誤差與嘴巴開合順序。它只驗證本次實驗能重現。換模型、拓撲、鏡頭或設計圖後，須重新選定解剖位置與人工點。確認視覺效果後再另存新基準。

| 步驟 | 量法及用途 | 程式與結果 |
|---|---|---|
| 髮際線與眉頭 | 同相機保留和隱藏髮片。中央採樣帶寬為左右外眼角距離的 10%，以亮度過渡的 25%、50%、75% 測敏感度。眉位採 107、336、55、285 平均。遮擋時仍有不確定性 | audit/render.py、audit/check.py、[分界敏感度](baseline/audit.json) |
| 五眼與眼尾 | V11 自動標記對照手工內外眼角，水平眼寬排除眼線。眼尾斜率取高度差與水平距離的 atan2。耳廓和臉頰兩種外界分列 | guides-v11.cjs、guides-canthus.cjs、fifths-demo.cjs、luna-match.cjs、[人工端點](baseline/v11-canthus.json) |
| 鼻側、鼻尖 | V2 到 V3 在 1480 mm 高度量橫向 30 到 50 mm 的深度差，12.33 降到 10.64 mm。1470 mm 高度中央鼻尖相對兩側 30 mm 處的突出量從 20.80 增到 24.43 mm | v3/build_v3.py、report.py、[分區深度](baseline/depth-mm.json) |
| 眼窩 | V4、V5 左右各距中線 25、30、35 mm，沿 1495 到 1515 mm 每 0.5 mm 一點，扣除每條兩端連線。正值向前。V5 對參考殘差平滑後以雙變量樣條調整深度。246 點整體 RMSE 從 1.152 降至 0.415 mm。圖上單一位置另取左右平均 | build_v4.py、build_v5.py、check.py、report.py、[原始曲線](baseline/sections-mm.csv)、[誤差](baseline/errors-mm.json) |
| 眼球遮擋 | 以 0.2 mm 網格看皮膚、眼球、角膜中最靠前的表面。V4 至 V5 有 385 格由眼球或角膜轉為皮膚，總可見格數從 5488 到 5481。須看眼瞼邊界，總數相近也可能位置移動 | v5/occlusion.py、detail.py |
| 下巴弧線 | 從側面外輪廓取極座標，以控制點及三次樣條調整弧線。固定正交鏡頭疊 V5 和 V6，檢查正面、45°、90° 的下唇到頸部過渡 | v6/outline.py、build.py、head.cjs、report.py、chin-comparison.png |
| 說話 | mouthOpen 權重平常峰值 0.45、驚嘆號前末音節 0.60。V6 靜態測試以內唇 13、14 垂直間距除以嘴角 61、291 水平寬，約 13.44%、14.42%。權重與影像比例單位不同 | v6/mouth.cjs、measure_mouth.py、[六種開合](baseline/mouth.json)、[正式程式](../../../src/coach/watch/mouth.js) |
| 網格完整性 | 檢查舌頭、閉嘴時唇齒近重合點、法線與三角形朝向。inspect_mesh.py 只列部分網格的診斷，正式驗收仍須跑 same_but.py 與專案檢查 | release-check/finish.py、inspect_mesh.py、[驗收流程](../../../docs/GLB_CHANGE.md) |

舊版逐次搜尋用的暫存渲染器與試算腳本由 refine.py、analyze.py 和 render.cjs 統一處理。V11、V14 的固定標註僅對應各自圖片。真人照片、個人資料和第三方套件安裝目錄不進工具包。

[AI 生圖歷程、三視圖基準與各版量測](ai-history/README.md)　可在本目錄執行 `shasum -a 256 -c ai-history/SHA256SUMS` 核對圖片。
