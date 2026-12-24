# 真人照片 → Yoga2 GLB（本機、實驗性）

這條流程只提交通用程式。照片、裁切圖、對應點、個人 GLB、比對圖與報告留在使用者電腦；不要加進 Git、PR 或 issue。使用本人照片或已獲本人許可的照片。這不是現有 Cosplay 主機的服務，也不會改動 App 的預設教練。

## 支援範圍

- 目前使用 `public/coaches/man.glb` 的 MakeHuman 男性 Base（52 根骨骼、既有運動服）。程式以 SHA-256 驗證這版 Base，避免讀錯其他拓撲。不是任意人的全身 3D 掃描。
- Python 3、NumPy、Pillow、SciPy；另依 [教練工具](../coaches/README.md) 準備 Chrome 和 Node.js。先檢查已有工具，不擅自安裝。
- 預設可由一張照片經配置好的圖像生成服務自動製作頭部參考；也可指定既有雙視圖。只給一張照片時，側臉、後腦以及被遮住的形狀是推估，不是真實量測。髮型目前只針對黑色短髮；其他樣式可先保留 Base 髮型。
- 牙齒是嘴部貼圖，不是可獨立活動的 3D 牙齒；眼鏡是獨立 3D 鏡框，沒有折射鏡片。模型的身高與服裝不是從臉部照片量測出來的。

## 一張照片直接輸出（預設流程）

先準備 Node.js、Chrome、Python 相依套件。影像生成可使用 OpenAI SDK（另安裝 openai、在環境設定自己的 OPENAI_API_KEY），或設定本機/自有圖像服務命令 PHOTO_COACH_REFERENCE_COMMAND。後者接收兩個附加參數：去除 EXIF 的輸入 JPEG 和應寫入的 2:1 雙視圖 PNG 路徑；失敗返回非零。未設定任何服務時明確報錯，不生成冒充真人的模型。使用 OpenAI provider 時會將標準化人像送到其 Image API，可能計費；需先確認本人許可和服務資料政策，不要把金鑰寫進程式或 Git。可用 PHOTO_COACH_IMAGE_MODEL 指定其他支援 2:1 尺寸的影像編輯模型。

```sh
python3 scripts/coach/photo_coach.py \
  --photo ~/coach-private/person.jpg \
  --output ~/coach-private/person-r1.glb
```

只有一張照片是必要的人像輸入；Base 預設為既有男性教練。眼鏡可加 --glasses，不適合短髮的參考可加 --keep-hair。每輪自動寫出：

- person-r1-reference.png：AI 推估頭部正面與側面（不是渲染結果）。
- person-r1.glb：實際有骨架模型。
- person-r1-confirm.jpg：Yoga2 以 Three.js 渲染的六張確認照（1200×3700），含全身正面與背面，還有頭部正面、側面、45° 和背面特寫。
- person-r1-pose-check.jpg：實際課程姿勢與多視圖。
- person-r1-build.json：技術驗收結果、產物路徑、來源及相似度待確認。

如有 --clay-output，灰模也自動輸出自己的兩張驗收圖。每次清除同名舊驗收圖；渲染失敗時返回非零，不以舊結果充數。技術 PASS 不代表真人相似度 PASS。以不同輪次檔名保留歷史。若照片有多個人、臉被遮住或參考圖構圖有誤，先檢視參考圖再使用進階雙視圖流程修正。背面、遮擋及人體體型皆為推估或 Base，不是單張照片的真實深度量測。

## 1. 進階：既有參考圖（先驗收）

準備左右兩個正方形頭部近照並排的 RGB 圖（2:1），左圖正面，右圖鼻尖朝左的側面，背景淺色、相同比例、無遮擋。程式統一到 1774×887。

目前投影採固定基準：正面瞳孔約 (370,402)、(550,402)，鼻尖約 (460,505)，嘴中心約 (460,598)，下巴約 y=740；側面頭髮和頭部需要完整可見。這些是**參考圖排版校準座標**，不是任何真人的量測值。若參考圖的位置不符，先調整裁切、比例、光線；不要靠亂調貼圖補償。

## 2. 出初版 GLB 與灰模

下列示例的輸出資料夾在專案外。照片有眼鏡才加 `--glasses`；其他髮型加 `--keep-hair` 保留 Base 髮型。不要把輸出放進 Git。

```sh
python3 scripts/coach/photo_coach.py \
  --reference ~/coach-private/turnaround.png \
  --output ~/coach-private/coach-r1.glb \
  --clay-output ~/coach-private/coach-r1-clay.glb \
  --report ~/coach-private/coach-r1-build.json
```

以現有 Base 為起點做平滑頭部形變；眼眶、嘴角、鼻子、臉頰一起校正。用同一套形變函式同步修改皮膚、嘴部、耳部與睫毛，避免重疊；保持原骨架與體型。獨立眼鏡以頭骨蒙皮。灰模和有貼圖 GLB 使用相同幾何；灰模省略髮型與眼鏡，便於檢查五官。報告一律標記真人相似度待確認，不能用三角面數或姿勢 PASS 代替。

若有原照裁切圖與對應點，可再加 `--photo ~/coach-private/crop.jpg --registration ~/coach-private/registration.json`，用原照補充局部紋理。registration 格式：

- `reference_points`：正面正方形內、以左上為原點的 normalized [x,y] 座標陣列。
- `photo_points`：原照裁切圖內對應的 normalized [x,y] 座標陣列。
- 兩陣列同長，至少六個不重複點，座標 0 到 1，順序相同。所有座標由使用者/AI 本機標註，不放入 repo。

## 3. 原照對齊與迭代

使用原照頭部裁切圖上手動標註的像素點（左上為 0,0），存成私有 JSON object。必須提供：
`image_left_eye`, `image_right_eye`, `nose_tip`, `nose_base`, `image_left_mouth`, `image_right_mouth`, `upper_lip`, `lower_lip`, `chin`。每個值是 [x,y]；左右指照片中看到的左右。

```sh
python3 scripts/coach/fit_photo_coach.py \
  --model ~/coach-private/coach-r1.glb \
  --landmarks ~/coach-private/landmarks.json \
  --output ~/coach-private/fit-r1.json
```

這支程式先擬合相機，再對同一批點做有限度且有正則化的形變擬合。報告中的前後 RMSE 單位是像素；它是**同一張照片的訓練點誤差**，不是獨立相似度 KPI，也不能證明側臉深度。輸出的 shape 陣列是五個修正值（下半臉長度比例、嘴寬比例、鼻深公尺、下巴深度公尺、臉頰寬度比例），以 `--adjustment` 傳給 photo_coach.py 重建下一輪（相對初始造型的修正）。若已經有前一輪 adjustment，要重新以未加 adjustment 的初版擬合，或手動審核合併修正；不要反覆累加。以 `--strength 0` 可關閉初版造型形變做比較。

先看原照與相同角度的灰模，再看正面、側面、45° 貼圖。臉部形狀、眼睛、鼻、嘴、髮型有問題就再進一輪，不可把模型標記合格。

## 4. 用 Yoga2 實際驗收

上述每次重建命令預設自動執行 Yoga2 匯入、全部課程姿勢檢查、六張確認照渲染；不需要額外執行。獨立重驗已有 GLB 時可使用：

```sh
npm run coach -- ~/coach-private/coach-r1.glb --review-dir ~/coach-private/recheck-r1
```

獨立重驗會在指定資料夾輸出 confirm.jpg、sheet.jpg。未指定資料夾仍使用原本的 test-results/coach/<檔名>/。這只驗證技術相容，不保證真人相似度。使用者確認六張照片後才視為完成；照片與輸出不要提交，也不要自動切換既有教練。

## 回歸測試

```sh
python3 -m unittest discover -s tests/slow -p test_photo_coach.py
npm run check
```

測試用程式畫出的合成參考圖，驗證 Base 防呆、皮膚/嘴部/耳部共用頂點同步、骨架權重不變、相機擬合、GLB 自包含及灰模幾何一致，不需真人素材。
