# Android：上架 Google Play 的品質清單

目標（人，2026-12-14）：「yoga Android App Store release quality」。
這一頁是「可以送審」的定義：每一條寫怎麼量、現在的結果。素材在 `store/android/`。

## 一、Google Play 的硬性規定（程式能量）

| 規定 | 怎麼量 | 結果（v0.17.45） |
|---|---|---|
| 目標 API 等級夠新 | `android/app/build.gradle` 的 `targetSdk` | 36（Android 16） |
| 64 位元 | AAB 裡的 `lib/` 資料夾 | 只有 arm64-v8a、x86_64 |
| 原生程式庫對齊 16 KB 分頁 | `llvm-objdump -p` 每個 arm64 `.so` 的 LOAD 對齊 | 5 個都是 2**14 |
| 下載大小不超過 200 MB | `bundletool get-size total` | arm64 86 MB（改之前 124 MB） |
| 用上傳金鑰簽名 | `android/package.sh` 印出簽名者 | v0.17.45 已用上傳金鑰簽名（人輸入密碼），`.aab` 在 GitHub Release |
| 隱私權政策網址 | 網址回 200 | <https://wangchengyeh.github.io/Yoga2/privacy.html> |
| 權限只要用得到的 | `AndroidManifest.xml` | 相機、麥克風、網路、調整音訊 |
| 不備份到雲端 | `allowBackup=false`、`data_rules.xml` | 是 |
| 自適應圖示（含單色） | `mipmap-anydpi-v26/ic_launcher.xml` | 有 |

## 二、執行品質

| 項目 | 怎麼量 | 結果 |
|---|---|---|
| 自我測試 | `android/test.sh`（模擬器 Android 16） | 全部通過，2 項跳過（模擬器沒有 Gemini Nano、聽不到自己的喇叭） |
| 第一次啟動 | `am start -W` | 3.1 秒（模擬器） |
| 只允許相機、拒絕麥克風 | 模擬器上點選，讀頁面相機狀態 | 相機照開（改之前：拒絕任一個，兩個都不能用） |
| 兩個都拒絕 | 模擬器上點選 | 不當掉，3D 教練和課程照常 |
| 切到背景再回來 3 次、旋轉 4 次、返回鍵 | `adb`，查 crash 紀錄 | 沒有當掉 |
| 亂點 2500 次（monkey） | `adb shell monkey`，真手機 OnePlus（SM8750，Android 15） | 沒有當掉、沒有「沒回應」。模擬器上曾出現一次「沒回應」，是模擬器沒有真的 GPU |
| 真手機自我測試 | `android/test.sh`，正式簽名的 v0.17.45 | 14 項通過，1 項跳過（這支手機沒有 Gemini Nano）；AI 在 GPU 上，一句 1.6–2.8 秒 |
| 完整測試（App 版） | `YOGA2_DEV=1 scripts/android-release-test.sh`，開發版 v0.17.55（2026-12-14） | 107 項全過：每一關的表演、聲音、課程、語音 AI |
| 完整測試（網頁版） | `scripts/android-web-test.sh`，手機的 Chromium（2026-12-14） | 108 項全過 |
| 表演聲音、教練語音、畫面 | `scripts/android-sound-check.sh`，手機麥克風錄音比對（2026-12-14） | 6 支表演聲音完整，教練 17 句全講完，0 卡頓、0 卡住、0 凍住 |
| 使用者自己按「下載」取得 AI 模型 | 真手機上按「下載」，等檔案下完，再跑 `android/test.sh` | 通過：2.6 GB 約 1.5 分鐘（Wi-Fi），下載完 AI 在 GPU 上載入，14 項通過 |

## 三、只有人能做的

**現況（2026-12-19）**：新的 Play 開發者帳號 Google 核准了。簽好上傳金鑰的 v0.18.105 AAB 在 GitHub Release（<https://github.com/WangChengYeh/Yoga2/releases/tag/v0.18.105>）。下一步是人在 Play Console：建立 App、上傳 AAB 到封閉測試、填表單（四）、加 12 位測試者。隱私權政策 v0.18.105 起寫了我的造型、建築公司和玩家字串，資料安全表單照四的表填。


1. Google Play Console 帳號（一次 25 美元）。
2. 上傳金鑰：`keytool -genkeypair -v -keystore ~/Documents/Claude/keys/yoga2-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000`（密碼自己輸入、自己保存，不進 repo）。
3. `android/package.sh --keystore ~/Documents/Claude/keys/yoga2-upload.jks` → 上傳 `.aab`。密碼可以只輸入一次：`android/remember-key.sh ~/Documents/Claude/keys/yoga2-upload.jks`，macOS 收進鑰匙圈，之後打包不再問。
4. Console 上的表單：資料安全（見四）、內容分級問卷、目標年齡、廣告（無）。
5. 新的個人帳號：Google 要求先做封閉測試（12 位測試者、連續 14 天）才能申請正式發布。
6. 手機截圖：已有 2 張（`store/android/screenshots/`），教練外觀再改時重截。

## 四、商店頁面的文字（草稿）

- **名稱**（30 字內）：Yoga Avatar 3D City（人，2026-12-15；取代 12-14 的 YOGA AVATAR WORLD）
- **手機桌面圖示下的字**：Yoga 3D City（全名太長會被截斷）；網頁標題、README、隱私權政策、各 App 視窗都用全名
- **副標**：一個身心靈放鬆的地方
- **主視覺圖最後一行**：相機和 AI 都在手機上處理
- **簡短說明**（80 字內）：跟著 3D 教練練瑜伽；相機看姿勢和 AI 對話在手機上處理，用說的就能操作。
- **完整說明**：

  Yoga Avatar 3D City：一個身心靈放鬆的地方。一座在手機裡的 3D 小鎮，3D 教練帶你逛關卡、練瑜伽。

  ・3D 教練示範每一個動作，可以轉視角、放大、放慢。
  ・打開相機，App 在手機上看你的姿勢並提醒你調整。
  ・用說的就能操作：「暫停」「慢一點」「下一個」。
  ・手機上的 AI 回答課程問題，不需要帳號。

  隱私：相機畫面和 AI 對話在你的手機上處理，不上傳、不儲存（除了下面你自己按的回報）。語音在支援的手機上辨識，不支援時用手機系統的語音服務。沒有帳號、沒有廣告、不追蹤。只有你自己按的兩個按鈕會送出資料，送到開發者的主機，再公開放到 GitHub：「回報問題」送除錯資料、你寫的一行說明和一張 App 畫面；「回報這句」（按兩次）只送 AI 的那一句回答，你說的話不送。

  有系統內建 AI（Gemini Nano）的手機直接用；其他手機在 App 裡問過你才下載 AI 模型（依手機約 2.6 到 3.5 GB，建議用 Wi-Fi）；不下載也能練習。

  需要 Android 12 以上。本 App 不是醫療建議；身體不適請停止並請教專業人員。

- **English short**: Practise yoga with a 3D coach. The camera's pose check and the AI run on your phone; control it by voice.
- **分類**：健康與健身。**聯絡信箱**：帳號持有人填。

### 資料安全表單怎麼填

App 版沒有造型、建築、寵物的上傳（`src/flow/custom.js`，#1566）。從手機匯入的教練 GLB 和課程包只存在手機上，不送出（#1656，`tests/store-local-import.test.js`），不算收集。會送出資料的只剩「回報問題」和「回報這句」（只送 AI 的那一句回答，不送人說的話，#1659）會送出資料。

| 問題 | 答案 | 依據 |
|---|---|---|
| App 會收集或分享使用者資料嗎 | 會（只有兩種情況：使用者自己按「回報問題」，或按兩次「回報這句」送出 AI 的一句回答） | `privacy.html`、`src/flow/report-panel.js` |
| 收集的類型 | App 活動／診斷資料（日誌、版本、裝置類型、效能）；使用者產生的內容（使用者寫的一行說明）；一張 App 畫面的螢幕照（不含相機畫面） | `src/flow/report-panel.js` |
| 收集的類型：相片、裝置 ID、位置、聯絡資料 | 無 | |
| 分享給第三方 | 是：回報會公開放到 GitHub（專案的公開 Issue），由開發者的主機送出 | `report-server/server.py` |
| 用途 | App 功能（修正問題） | |
| 是否必要 | 非必要，使用者自己發起 | |
| 傳輸加密 | 是（HTTPS） | |
| 可要求刪除 | 可以，來信 | `privacy.html` |
| 相機、麥克風 | 不收集（相機只在裝置上處理；語音在支援的手機上辨識，不支援時由系統的語音服務處理，沒有系統語音辨識的手機由 App 自己在手機上辨識（`LocalSpeech`），聲音不送出） | `privacy.html` |

## 五、素材

| 檔案 | 用途 |
|---|---|
| `store/android/icon-512.png` | 商店圖示 512×512（由 `icon.svg` 轉出，和 App 圖示同一片葉子） |
| `store/android/feature-1024x500.png` | 主視覺圖 1024×500（由 `feature.svg` 轉出） |
| `store/android/screenshots/01-coach.png` | 手機截圖：教練在地圖上（OnePlus 真手機，1080×2376） |
| `store/android/screenshots/02-map.png` | 手機截圖：地圖（OnePlus 真手機，1080×2376）。瑜伽館那一張還沒截（v0.17.46 起分數格不再蓋住按鈕；截圖時相機要關，畫面上不能有真人） |

轉圖：`"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --hide-scrollbars --force-device-scale-factor=1 --window-size=512,512 --screenshot=icon-512.png file://$PWD/icon.svg`
