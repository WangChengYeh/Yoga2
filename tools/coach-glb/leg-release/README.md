# Luna GLB 發布前腿部檢查

在 Yoga2 根目錄執行 `node scripts/glb-ok.mjs public/models/luna-v2.glb`。單獨跑腿部用 `node tools/coach-glb/leg-release/gate.mjs public/models/luna-v2.glb test-results/leg-release`。完整 release-test 另將結果寫入裝置報告目錄。使用專案實際的 prepareStandingCoach，不能在正式測試時另外載入試作函式。

## 判讀

- FAIL 代表指定膝部有嚴格交叉或缺失。資料不全、模型無法載入、比較區段開放時程式也會以非零碼停止。指定定格的交叉為三角面對首次嚴格交點在膝中心 150 mm 內，排除共頂點、共面及僅相切。其他部位仍需看 mesh.csv。
- REVIEW 代表尚無對應外觀複核。獨立指令回傳 2，發布入口不放行。折線、變形和真人差異請查 leg-release.json、leg-release.csv 和 mesh.csv。
- 只有複核人檢視實際畫面與警示後才能在 reviews.json 中用本次報告 fingerprint 當鍵，填入 reviewer 和 evidence（有版本的對照圖或複核記錄），逐項確認 standing（站姿身型、頭身、三圍）、transitions（進出、左右與局部曲線）、highFlexion（含遮擋及膝部特寫）、realPhotos（同角度真人比對）、regressions（逐筆處理警示），均為布林值。沒有預填任何同意。程式檢查欄位與結果指紋，複核人身分與內容由 PR 審查核實。FAIL 不能以複核記錄覆蓋。

## 量測範圍與限制

每 0.5 秒、課程末端、定格中點及 samples.json 的既有極值時點取樣。沿骨段每 1% 切片，僅比較可閉合的髖膝 35–85%、膝踝 18–69%。四向輪廓平滑後，量跨 12 個百分點的局部弦偏差 bow，以寬厚幾何平均的峰值後回升量計 rise，不預設大腿中點最粗。taper 為區間末端對骨段中點的比例乘 100。另查 189 時點的 5292 筆網格折角、壓縮、拉伸與交叉，以及 8 筆高彎曲。採樣無法保證幀間連續性。

target.json 及 mesh-target.json 是 C5 候選動作試算值，非人體標準或核准外觀。各課、側、部位的極值偏移或回升增加至少 2 mm、收窄比例增加至少 5 個百分點、中點寬厚改變超過 5%、彎曲角改變超過 2°，列入複核。網格沿用 Body Lab 10°、5 面、5 面、10 對的增量門檻。上列新輪廓門檻為試行。首次採用前由模型複核方確認。

photos.json 存四張真人投影的三個量測位置（髖膝長度的 50%、60%、70%），每項附原始來源及 Drive 參照。採人工估點，兩側投影長度歸一為 100。嬰兒式與樹式有遮擋。真人資料輔助外觀複核，不代表腿圍或所有課程的真人基準。
