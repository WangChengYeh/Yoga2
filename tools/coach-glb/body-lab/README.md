# Luna Body Lab · Pageant + Fitness

[Body Lab 臀腿、背側與肩線修模流程](CURVE_FLOW.md) 包含緊身衣 AI 比對、雙側腋下描線、背面深度圖、實際服裝與動作驗證。

[**Luna 01 前胸局部比對標準流程**](PETAL_FLOW.md) 以已處理的 57°、20° 對照圖為基準，包含 90° 上腹量測和 Lite 驗證。

[緊身衣三視圖與 GLB 修模流程](SUIT_FLOW.md) 含 ImageGen 提示詞、側面疊線、頸部放大及上腹量測。

先讀 [GLB Release Flow](../../../docs/GLB_RELEASE_FLOW.md)，對照上一次發布的測試紀錄，再驗證本次修改。

## 貼圖檢查、修補與合併

ChatGPT 維護 Body Lab，跑完相關檢查後直接開 PR、啟用自動合併並追蹤必要 CI，無須 Claude 複核。只改工具時，確認範例可重跑、報告與 CSV 一致。包含 GLB 時，即使只改貼圖，也依 [模型發布檢查](../../../docs/GLB_TESTS.md) 完整驗證。若檢查失敗，由 ChatGPT 修正並重跑。工具合併與模型上線分開回報。

以下從專案根目錄執行。Check 掃描全身基色貼圖，面內及 UV 接縫的平均通道差超過 6 時輸出座標。這是人工檢視的提示值，衣物邊緣和眉眼也會觸發。Patch 限原始 C5S，依已確認的部位修補，輸出需用新檔名。需要 NumPy、SciPy、Pillow、C++ 和 libjpeg，並排圖需要 Chrome 與專案的 Node 相依套件。

```sh
lab=tools/coach-glb/body-lab
python3 "$lab/texture.py" check C5S.glb before
python3 "$lab/texture.py" patch C5S.glb B1.glb
python3 "$lab/texture.py" check B1.glb after
node "$lab/texture-views.mjs" C5S.glb B1.glb comparison
```

比對 before 和 after 裡的 texture.csv、texture.json，再檢視 comparison/arm.png 與 comparison/sheet.png。使用 measure.py 的 `--compare C5S.glb` 可在報告並排查看連續截面與貼圖數據。


[台灣小姐、亞洲全身照與 02 號站姿試作](data/tw-asia/README.md)

[90／61／90 髖部試作 · 前後量測、影像參考與引用來源](data/luna-906190/README.md)

[本次量測表](baseline.csv) · [截面與三視圖摘要](summary.png) · [深度圖](depth.png)

適用 Yoga2 Luna V6 的公尺制 T 姿勢。僅分析外表面，沒有量肌肉量、體脂或衣服下面的身體。用 [ISO 7250-1](https://www.iso.org/standard/65246.html) 和 [ISO 8559-1](https://www.iso.org/standard/61686.html) 對照名詞。姿勢、替代點與量法列在下方，未做 ISO 一致性驗證。試作區間是角色設計偏好，沒有設定官方選美門檻或綜合美感分數。

![結果](summary.png)

## 選美與大腿圍參考

量測時會另存 `references.csv`。離線報告的「比例與造型區間」下方也會列出同一組對照表。統計數據不參與評分或模型驗收。

- [Leung、Lam、Sze（2001），表 2 及研究結果](https://doi.org/10.1080/106402601753454903) 採用香港小姐主辦方檔案。1987–2000 年間有 10 屆共 192 名準決賽選手的三圍資料。冠軍及最上鏡小姐的組別均值取自論文，按每英吋 2.54 cm 換算。腰臀比以未四捨五入的組別平均腰圍除以平均臀圍，與個人腰臀比的平均值可能不同。未依身高調整。
- 這份港姐研究未提供大腿中段圍。報告只列模型左右實測值，選美欄標示「未提供」。原有 49–54 cm 是 Luna 造型試作區間，不作為選美統計。

## 重跑

在 Yoga2 根目錄執行。使用 Python 3.14、Node 22、Chrome，找不到 Chrome 時設 CHROMIUM_BIN。輸出目錄請與程式碼分開。第一步可獨立執行，不需要瀏覽器。

```sh
set -e
d=tools/coach-glb/body-lab
out=$(mktemp -d)
model=public/models/luna-v2.glb
uv venv --python 3.14 .venv-body
. .venv-body/bin/activate
uv pip install numpy==2.5.5 scipy==1.18.1 matplotlib==3.11.2 pillow==13.0.0
python "$d/test_body.py"
python "$d/measure.py" "$model" "$out"
npm ci
npm run build
node "$d/views.cjs" "$model" "$out"
python "$d/report.py" "$out"
echo "$out/index.html"
```

index.html 內嵌圖表和影像，單一檔案可以離線閱讀。sections.csv 為選定部位，body.json 保留截面頂點、軀幹數據和各骨段的序列。projected.json 為 AI 投影尺寸，無法辨識的切線保留 null。報告先比對 GLB 雜湊，以免混用不同模型的量測和渲染。

## 定義

- 在閉嘴的 Body 網格逐三角形切平面，交點以 0.0001 mm 合併。採包含中軸的唯一閉環，碰到斷邊、分岔或不確定輪廓即報錯。圍度採凸包周長，模擬拉直的皮尺跨過凹區；另存貼面長。面積由原多邊形計算。圓度 = 4π × 面積 ÷ 貼面長²。
- 軀幹每 2 mm 從 810 掃到 1210 mm。胸點取 1120–1200 最前突，胸下取樣固定下移 70 mm，腰取 950–1060 最小圍，腹部固定 930，臀峰取 810–880 最後突。臀峰和胸點不一定落在周長最大的切面。前突量以胸點和胸下切面的最前點相減。背部偏移取 1160–1210 最後點相對腰部最後點。深度圖則以 1 mm 間距對 Body 投射平行射線。
- 由 inverseBindMatrices 還原左右骨關節。肩到肘、肘到腕、髖到膝、膝到踝沿骨軸 20%–80% 每 5% 正交切片。左、右依角色自己。上臂、前臂、大腿用 50%，小腿取範圍內最大圍。App 的 arm-girth 用一段範圍內的兩個直徑估周長，請勿混用。
- [全身 AI 圖](../luna_legs_2232/README.md) 依足底到髮髻高度換算至 1648.62 mm。相對頂行背景，RGB 最大差超過 24 作前景，補小於 6 px 的間隙，取五行中央輪廓的中位寬。正背至少須有三段分離前景。側圖手臂會遮擋軀幹。這些是投影估值，不能還原圍度。身高或姿勢有變須重新定標。
- 肩寬和頭寬（#2952「跟臉的比例均衡」）：肩寬取兩個肩關節（LeftArm、RightArm）的左右距離。T 姿勢的手臂擋住肩膀外側，所以用關節代替肩峰點，會比皮尺量的肩寬窄。頭寬取頭部皮膚（最大的 Head 網格，不含頭髮）每 4 mm 一層的最寬處，耳朵比較寬時會算進去。另外記軀幹最寬處（胸點或臀峰的寬）÷ 頭寬。輸出在 body.json 的 proportions 和 proportions.csv。這些數字只是量出來的，不設建議值。
- 試作區間以 cm 計，胸 86–90、腰 61–65、臀 88–93、上臂 24–27、大腿 49–54、小腿 32–35，腰臀比 0.68–0.73。先看線條和動作，再考慮改模。這些數字不參與 App 驗收。

## 本次紀錄

v0.20.140 的 ea26e3fe3707034e9ae28d7962efea03ab096acc796b7a1e62bd627debbfadea 與 #2924 定案檔閉嘴 Body 頂點相同。腰臀比 0.681。上臂中點差 2.33 mm。前臂在 45% 處右側多 12.4 mm，在 80% 處左側多 11.0 mm，優先複核腕部姿勢和取樣軸。小腿較試作區間高約 3.7 cm，但兩側相近，先保留運動輪廓。

肩寬 316.7 mm、頭寬 166.5 mm（在 1543 mm 高，眉毛上方），肩寬 ÷ 頭寬 1.90；軀幹最寬是臀峰 336.2 mm，÷ 頭寬 2.02。

![軀幹深度](depth.png)

## Pageant + Fitness 試作 V1

在以上環境執行 `bash tools/coach-glb/body-lab/trial.sh /tmp/luna-fitness-v1`。輸出目錄必須尚未存在。預覽 compare.html，量測表在 after/index.html。程式只接受上列 v0.20.140 指紋，試作檔只寫入輸出目錄。若主線已更新，請在對應版本的獨立工作目錄重跑。

![原版與試作版](fitness-comparison.png)

- 前胸從 1072 到 1253 mm 漸變，前向位移最多向內 7 mm，兩側輕微內收。胸點高度維持 1158 mm，胸圍 93.1 → 91.3 cm。
- 小腿從 130 到 440 mm 漸變，最大橫向收幅 6.2%，矢狀向 6.7%。左右平均最大取樣圍度 38.7 → 36.2 cm。選擇保留小腿弧線，暫不縮到 35 cm。肩、手臂、腹、腰、臀和大腿量測保持不變。
- 以逆轉置轉換法線，檢查三角面朝向、關節、權重、紋理、材質和表情。glb-ok 和 coach-outline 通過。站姿只旋轉雙臂。五個動作沿用 #2232 的課程定格與膝部近景，每張比對相機角度、取樣時刻、相對關節位置和投影點。輸出 SHA-256 為 828d23f348cb8e5e55f13814548b9c013a810c74ba75d46729aacf26aa80745f。

## 放大身體弧線比較

離線報告可切換肩峰、胸前、髖到膝、大腿中段到膝和小腿。拉動取樣滑桿同步查看真人、v0.20.140 和 C1 在同一相對高度的外凸量。窄螢幕放大後可左右滑動。固定資料不會自動套用到其他 GLB，也不參與模型驗收。

[取樣表](data/tw-asia/arcs.csv) 每段 101 點，x、y 為原圖像素。將兩端以直線連接，逐點算輪廓與直線的水平差，朝身體外側為正，除以區段高度乘 100。02 號採人工定位與 PCHIP 插值，模型取渲染圖輪廓。角度、衣著、端點選擇會影響數值，不能當成三維曲率或健康標準。

預設報告以曲線呈現，原圖不進 Git。若有[來源表](data/tw-asia/sources.csv)的 16-4.jpg、tRel/tw02.png 和 tC1/tw02.png，在報告產生步驟使用下列指令。K 指向含這三個檔案的根目錄，報告會驗證影像 SHA-256。內嵌相片的報告僅供內部參考。

~~~sh
python "$d/report.py" "$out" --arc-images "$K"
~~~

如需重算取樣表，依[站姿重跑步驟](data/tw-asia/README.md)使用 turn.py 取 v0.20.140 的 public/models/luna-v2.glb 渲染至 tRel，C1 渲染至 tC1。在 K 內執行 python "$A/trace_arcs.py"。此步驟會寫出本地 arcs.csv，請核對後再更新固定資料。

## 大腿峰值與中段

measure.py 另輸出 thigh-scan.csv。以髖到膝為 0–100%，每隔 1% 取垂直骨軸截面，排除同時包住對側股骨軸的截面。各腿分別找凸包周長最大值和橫向寬度最大值。圍度指數分母為該腿最大圍度。若峰值在首個獨立截面，該值可能含臀下緣，不宜當成標準人體量尺結果。原有 50% 中段試作區間沿用原定義，不套用至峰值。歷史 E3 投影資料仍按中段索引。

[02 號、C2 與 C3 站姿比較](data/tw-asia/peak-widths.csv) 僅以髖膝 30–100% 共同可見範圍內各自最大水平投影寬度為 100。真人以人工取樣點比較，髖膝 30% 和 40% 端點分別為 (751,813,426.1) 與 (752,811,438.8)，依序為內緣 x、外緣 x、y。兩版模型每 1% 掃描。三者均在此範圍起點（30%）最寬。大腿根被遮住，無法從此照片確認整段峰值。不可與 GLB 圍度指數相除。

[C9 左腿彎曲、內外輪廓回歸測試與同斜度放大圖](c9/README.md)

## 前胸弧線與影像（#3096）

用同一個輸出目錄重跑兩份 Luna。報告提供正面、45° 和 90° 並排圖，以及左右兩側的等比例曲線。比較前先核對兩份渲染的 SHA-256。只量一份時，省略 `--compare` 和第二次渲染。

```sh
d=tools/coach-glb/body-lab
out=$(mktemp -d)
model=coaches/Luna-Petal.glb
before=public/models/luna-v2.glb
python "$d/measure.py" "$model" "$out" --compare "$before"
node "$d/views.cjs" "$model" "$out"
node "$d/views.cjs" "$before" "$out/before"
python "$d/report.py" "$out"
```

- `bust.csv` 與 `body.json` 的 `bust` 欄位取自同一次掃描。每 1 mm 向 Body 投射平行線，在身體中線左右各 160 mm 內取最前面表面。兩側分別在 1120 至 1200 mm 高度找峰點。舊的 `bust_spacing` 取同一個 2 mm 水平截面，與兩側獨立找峰點的結果可能不同。
- 在各側峰高，從峰點往外找到前緣退後 20 mm 處，記下它離身體中線的距離。找不到交點就留空。上緣取峰點到往上 70 mm 處的弦，量與垂直線的夾角和最大水平偏移。下緣在峰點以下 65 mm 內，沿輪廓每 0.5 mm 量前後各 4 mm 的轉角，記下最大值和高度。
- 基色明暗差只讀取貼圖。從峰點往下 40 至 75 mm，每列取 9 mm 寬區域的亮度中位數，記錄比兩端連線暗最多的差值。圖案、衣物與陰影都會影響它。貼圖不影響幾何定位。以上只供外表面造型比較，沒有美感合格線。
- 上腹取 Luna 原始 T 姿勢高度 1010 至 1080 mm。前移量是上端減下端的前緣 Z，前傾角以垂直為零，深度差記整段 Z 的最大值減最小值。只比較同一骨架與尺度，沒有新增驗收門檻。
