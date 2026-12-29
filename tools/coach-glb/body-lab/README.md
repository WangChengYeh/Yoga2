# Luna Body Lab · Pageant + Fitness

[本次量測表](baseline.csv) · [截面與三視圖摘要](summary.png) · [深度圖](depth.png)

適用 Yoga2 Luna V6 的公尺制 T 姿勢。僅分析外表面，沒有量肌肉量、體脂或衣服下面的身體。用 [ISO 7250-1](https://www.iso.org/standard/65246.html) 和 [ISO 8559-1](https://www.iso.org/standard/61686.html) 對照名詞。姿勢、替代點與量法列在下方，未做 ISO 一致性驗證。試作區間是角色設計偏好，沒有設定官方選美門檻或綜合美感分數。

![結果](summary.png)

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
