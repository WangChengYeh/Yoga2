# AI 輔助的單張真人照片 → GLB

目標：一張照片、一個指令，產生可做瑜伽的個人化 GLB、彩色與灰模五合一、動作檢查圖、可追蹤 QA。此實驗流程不替換 App 預設教練，也不宣稱能從單張照片復原看不見的 3D 身材。

## 執行

需要 Node.js、Chrome、Python、NumPy、Pillow、SciPy、MediaPipe、OpenCV、專案的既有男性 MakeHuman Base。若使用 OpenAI，另需 OpenAI SDK、自有 API key 和支援影像輸入的模型。此路徑會將去除 EXIF 的照片和渲染圖傳給使用者配置的 AI 服務，可能計費。只處理本人或已獲同意的照片。照片、GLB、比對與報告留在私有目錄，不提交 Git。

```sh
python3 scripts/coach/photo_flow.py --photo ~/coach-private/person.jpg --output ~/coach-private/r1.glb
```

此命令的 AI 分析及 AI 外觀檢查均預設啟用；若沒有 AI 服務則明確失敗，不能用未驗證的推估代替。參考圖使用現有 photo_coach.py 的 provider；可用 `--reference` 讀取已生成的雙視圖以重現測試。新輸出檔名必須與舊輪次不同。

先在獲得同意後安裝相容的 Python 套件（本次實測 Python 3.12、MediaPipe 0.10.21）：

```sh
python3 -m pip install -r scripts/coach/requirements-face.txt
```

`facemesh.py` 直接複製自 [Avatar/body3d/facemesh.py](https://github.com/WangChengYeh/Avatar/blob/main/body3d/facemesh.py)（blob `52f454b07c83e6a19fc3191719ed1cb0d0fac811`），共用 468 點編號、36 點臉型及五官群組。使用新版 Tasks backend 時，將 Avatar 的 [face_landmarker.task](https://github.com/WangChengYeh/Avatar/blob/main/body3d/data/face_landmarker.task) 放在 `scripts/coach/data/face_landmarker.task`（已含舊版 Solutions 的套件不需額外檔案）。

## 各 stage

1. AI 分析原圖：判斷主體五官可見性、眼鏡、頭髮及臉部裁切提示。MediaPipe 在真實原照抓 468 點，從眼瞼、鼻、嘴及下巴取九個錨點供擬合。媒體缺失或不可定位則停止。
2. AI 生成正側頭部參考（未觀測面為估計），用 MakeHuman Base 建立 rigged GLB。
3. 以同一個擬合相機比較原圖特徵點；僅接受降低眼距正規化 RMSE、局部位移不超過 8 mm、沒有反向三角面且不改骨架的候選。若沒有安全改善，保留初版。這只是同圖擬合，非獨立相似度證明。
4. 真實 Three.js 載入彩色與灰模 GLB，各跑全部課程姿勢、五合一圖。未通過不得標記技術 PASS。
5. 使用擬合相機渲染原照同角度彩色、灰模並排圖（-aligned.jpg）。同時用 Avatar MediaPipe 在原照、彩色及灰模同角度影像抓 468 點，輸出 -face-landmarks.jpg（青色臉部外輪廓、黃色五官）與各群組 RMSE、P90、臉寬有號偏差，單位皆是原照眼距。三張皆量到才進入修正，不能把偵測失敗當作 0 誤差。再由 AI 看原照、彩色與灰模渲染，指出差異、不確定部位、下一輪建議。AI 不輸出身份辨識、相似度百分比或 PASS；最後由人確認。
6. 預設啟用 MediaPipe 密集修臉：同一相機下將實際彩色、灰模 468 點與原照的有號差值擬合成平滑高斯位移場，加權 36 點外輪廓，轉回 GLB 相機平面並衰減至背面、脖子、頭皮及嘴部（保護表情）。每輪最多三個不同強度候選；單步位移 ≤ 8 mm、累計 ≤ 12 mm，禁止翻面與面積過度變化。每個候選實際重渲染，彩色與灰模全臉、輪廓及各區均須通過既有回歸檢查，平均四項 RMSE 必須改善，再跑兩套 40 動作、五合一及 AI 配對外觀檢查。若無安全改善停止，不用數字強迫變形。沒有觀測到的深度或側後面不當成量測結果。
7. 預設最多 3 輪（--max-rounds 0..5）AI 提議有界五官修正；同一相機與頂點 ID 評估。密集修臉及 AI 參數修正各最多 --max-rounds 輪，0 皆停用；AI 階段從密集修臉選出的最佳模型開始。每輪保留候選 GLB、灰模和實際渲染。只有固定點誤差改善、個別點無重大退步、無反向或過度壓縮三角面、最大局部位移 8 mm（累計最多 12 mm，相對第一輪）、技術驗收 PASS，且 MediaPipe 彩色／灰模全臉及輪廓無顯著退步、有可量化改善、AI 配對比較偏好候選時，才更新報告的 best_model。否則保留上一輪，停止或進入人工複查。AI 評語仍不是身分或外觀合格判定。

8. 預設追加嘴部相對色彩及眼瞼開合校正（--max-rounds 0 停用）。原照與實際彩色渲染沿同一相機裁切：以鄰近皮膚為 LAB 基準，限制嘴唇色彩與口內亮部調整；保護暗部，不將原照直接貼到皮膚。眼瞼僅在雙眼偏差方向一致時嘗試受限變形。兩種強度均重渲染並執行 MediaPipe 全臉、輪廓及局部回歸檢查。只有局部指標改善、全臉不顯著退步、彩色與灰模姿勢 PASS、AI 配對比較偏好候選才採用。保留拒絕候選及同角度圖；最佳模型仍需要人工審核。

9. 戴眼鏡時預設啟用獨立眼鏡框擬合（--max-rounds 0 停用）。僅調整已知薄框 mesh 的寬高、垂直位置、框距與下緣收窄；固定相機下使用原照局部暗邊，保留交錯角度區段作檢查。候選須有雙框證據、無翻面、實際渲染框仍可見、MediaPipe 全臉與輪廓回歸門檻通過、兩套姿勢通過及 AI 比對偏好才可採用。未觀測到的框形及鏡腳保留估計，照片邊緣分數不是身份相似度。

10. 預設追加區域擬合（眼睛、下半臉、嘴唇），使用固定相機的 MediaPipe 殘差與非目標區零位移錨點，限制局部支撐、單步 4 mm 及累計 12 mm，不推估深度。每個候選仍須通過原全臉、輪廓及局部回歸、眼部開合（眼區）、兩套姿勢與 AI 比對，不放寬門檻。
11. 若使用 stock short02 髮型，自動檢查 UV 重複頂點的低頻色差，僅有限度修正接縫 RGB，不改 alpha、頂點或骨架。實際重渲染並通過原回歸、姿勢與 AI 比對後才採用；遮蔽髮型仍標註推估。

## AI provider

設定 `PHOTO_COACH_AI_COMMAND` 時，命令會接收階段名稱（analysis、review、refine 或 compare）、request JSON 路徑及 response JSON 路徑。Request 含 prompt 和本機 images 路徑；response 必須符合 prompt 的 JSON 格式。未配置命令時使用已配置的 OPENAI_API_KEY、OpenAI SDK，`PHOTO_COACH_VISION_MODEL` 可設定 vision model。圖像生成服務另依 [PHOTO_COACH.md](../PHOTO_COACH.md) 配置。不自動安裝套件、不自動下載模型或向未知服務傳資料。

## 完成條件

- 單張原照就能跑，不需要人工畫九點或修改個人專屬程式。
- 各 GLB 都有實際渲染、灰模、姿勢檢查、原照同角度比對及報告。
- 3D 技術 PASS、幾何無異常、人工外觀驗收通過。
- 至少對清楚正面、斜側、戴眼鏡與較差光線等不同條件驗證；不適用或遮擋時明確拒絕或標註不確定。
- 不把合成參考圖當作真實量測，不把 AI 評語當作外觀合格。單張照片不能校準實際毫米或觀測背面；Avatar 多視角 MakeHuman barycentric mapping 與毫米輪廓校正不能直接套到 Yoga2 的不同 GLB 拓撲。此版在真實渲染上直接量可見輪廓，不做相機二次對齊。
- 目前版本仍須進行真正 AI provider 的端到端驗證，且外觀修正候選還不涵蓋全部髮型、五官和體型。原始指定 GLB 保留第一輪，最終採用報告的 best_model；每個候選及拒絕原因也保留。


## Geometry score (geometry-v1)

每次真實對齊比較輸出自動幾何分數 0–100：彩色和灰模各占一半；全臉 RMSE 占 70%，七區群組平均 RMSE 占 30%。以原圖眼距正規化，公式 clamp(100 - 500 * weighted_rmse, 0, 100)，90 分對應加權 RMSE ≤ 2%。這是暫定工程分數，非真人相似度、非人工外觀分數；資料缺失為 UNMEASURED / null，絕非 0 誤差。最終 flow 報告同樣提供最佳模型的分數；人工品質欄預設 null，須獨立驗收。

區域修正另加入鼻部候選，維持原有位移、翻面、回歸、彩色/灰模姿勢與 AI 外觀比較門檻，並要求總幾何分數不降低。
