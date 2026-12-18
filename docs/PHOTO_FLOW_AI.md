# AI 輔助的單張真人照片 → GLB

目標：一張照片、一個指令，產生可做瑜伽的個人化 GLB、彩色與灰模五合一、動作檢查圖、可追蹤 QA。此實驗流程不替換 App 預設教練，也不宣稱能從單張照片復原看不見的 3D 身材。

## 執行

需要 Node.js、Chrome、Python、NumPy、Pillow、SciPy、專案的既有男性 MakeHuman Base。若使用 OpenAI，另需 OpenAI SDK、自有 API key 和支援影像輸入的模型。此路徑會將去除 EXIF 的照片和渲染圖傳給使用者配置的 AI 服務，可能計費。只處理本人或已獲同意的照片。照片、GLB、比對與報告留在私有目錄，不提交 Git。

```sh
python3 scripts/coach/photo_flow.py --photo ~/coach-private/person.jpg --output ~/coach-private/r1.glb
```

此命令的 AI 分析及 AI 外觀檢查均預設啟用；若沒有 AI 服務則明確失敗，不能用未驗證的推估代替。參考圖使用現有 photo_coach.py 的 provider；可用 `--reference` 讀取已生成的雙視圖以重現測試。新輸出檔名必須與舊輪次不同。

## 各 stage

1. AI 分析原圖：判斷主體五官可見性、九個 2D 特徵點、眼鏡、頭髮。若不可定位則停止。
2. AI 生成正側頭部參考（未觀測面為估計），用 MakeHuman Base 建立 rigged GLB。
3. 以同一個擬合相機比較原圖特徵點；僅接受降低眼距正規化 RMSE、局部位移不超過 8 mm、沒有反向三角面且不改骨架的候選。若沒有安全改善，保留初版。這只是同圖擬合，非獨立相似度證明。
4. 真實 Three.js 載入彩色與灰模 GLB，各跑全部課程姿勢、五合一圖。未通過不得標記技術 PASS。
5. 使用擬合相機渲染原照同角度彩色、灰模並排圖（-aligned.jpg）。再由 AI 看原照、彩色與灰模渲染，指出差異、不確定部位、下一輪建議。AI 不輸出身份辨識、相似度百分比或 PASS；最後由人確認。
6. 預設最多 3 輪（--max-rounds 0..5）AI 提議有界五官修正；同一相機與頂點 ID 評估。每輪保留候選 GLB、灰模和實際渲染。只有固定點誤差改善、個別點無重大退步、無反向或過度壓縮三角面、最大局部位移 8 mm（累計最多 12 mm，相對第一輪）、技術驗收 PASS，且 AI 配對比較偏好候選時，才更新報告的 best_model。否則保留上一輪，停止或進入人工複查。AI 評語仍不是身分或外觀合格判定。

## AI provider

設定 `PHOTO_COACH_AI_COMMAND` 時，命令會接收階段名稱（analysis、review、refine 或 compare）、request JSON 路徑及 response JSON 路徑。Request 含 prompt 和本機 images 路徑；response 必須符合 prompt 的 JSON 格式。未配置命令時使用已配置的 OPENAI_API_KEY、OpenAI SDK，`PHOTO_COACH_VISION_MODEL` 可設定 vision model。圖像生成服務另依 [PHOTO_COACH.md](PHOTO_COACH.md) 配置。不自動安裝套件、不自動下載模型或向未知服務傳資料。

## 完成條件

- 單張原照就能跑，不需要人工畫九點或修改個人專屬程式。
- 各 GLB 都有實際渲染、灰模、姿勢檢查、原照同角度比對及報告。
- 3D 技術 PASS、幾何無異常、人工外觀驗收通過。
- 至少對清楚正面、斜側、戴眼鏡與較差光線等不同條件驗證；不適用或遮擋時明確拒絕或標註不確定。
- 不把合成參考圖當作真實量測，不把 AI 評語當作外觀合格。
- 目前版本仍須進行真正 AI provider 的端到端驗證，且外觀修正候選還不涵蓋全部髮型、五官和體型。原始指定 GLB 保留第一輪，最終採用報告的 best_model；每個候選及拒絕原因也保留。
