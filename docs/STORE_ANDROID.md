# Android：上架 Google Play 的品質清單

目標（人，2026-12-14）：「yoga Android App Store release quality」。
這一頁是「可以送審」的定義：每一條寫怎麼量、現在的結果。素材在 `store/android/`。

## 一、Google Play 的硬性規定（程式能量）

| 規定 | 怎麼量 | 結果（v0.19.149，2026-12-22；大小和簽名 v0.20.3，2026-12-23） |
|---|---|---|
| 目標 API 等級夠新 | `android/app/build.gradle` 的 `targetSdk` | 36（Android 16） |
| 64 位元 | AAB 裡的 `lib/` 資料夾 | 只有 arm64-v8a、x86_64；minSdk 31 |
| 原生程式庫對齊 16 KB 分頁 | `llvm-objdump -p` 每個 arm64 `.so` 的 LOAD 對齊 | 5 個都是 2**14 |
| 下載大小不超過 200 MB | `bundletool get-size total` | v0.20.3：arm64 99.6 MB、x86_64 90.9 MB（v0.19.159 是 98.8 MB，v0.17.45 是 86 MB） |
| 用上傳金鑰簽名 | `android/package.sh` 印出簽名者 | v0.20.3 用上傳金鑰簽名（CN=CY Wang；密碼在 macOS 鑰匙圈，`android/remember-key.sh`），versionCode 20003 |
| 隱私權政策網址 | 網址回 200；App 裡在 ⋯ →「關於與授權」，旁邊是支援頁，都用瀏覽器打開 | <https://wangchengyeh.github.io/Yoga2/privacy.html> |
| 權限只要用得到的 | 合併後的 manifest（`bundletool dump manifest`） | App 自己要的：相機、麥克風、網路、調整音訊。程式庫帶進來的：AICore（Gemini Nano）、WAKE_LOCK、網路狀態。LiteRT 帶進來、App 用不到的前景服務（dataSync）和開機啟動，這一版起拿掉（#1650）：留著的話 Play 要填前景服務聲明和影片 |
| 不備份到雲端 | `allowBackup=false`、`data_rules.xml` | 是 |
| 別的 App 不能打開測試功能（#2084） | `tests/android-test-start.test.js`；正式版用 `src/release` 的 `TestStart.java` | 程式檢查通過：正式版不讀啟動參數，只有開發版讀，手機測試都用開發版。模擬器（Android 16，v0.20.33 加上這個修正，2026-12-24）：帶測試參數啟動，正式版照常開首頁；舊的 v0.17.51 照參數開了 `?voice=ai`。模擬器的系統本來就讓每個 App 的頁面可以檢查，所以「不能從外面檢查」只看過程式，還沒在一般手機上試正式版 |
| AI 模型只從內建清單下載（#2083） | `ModelMemoryTest.java`；真手機 OnePlus，v0.20.32 加上這個修正的開發版（2026-12-24） | 檔名帶路徑、清單上沒有的檔案、網址不對：都拒絕，沒有留下檔案。正確的模型照常在 GPU 上載入；要下載的先問人 |
| 自適應圖示（含單色） | `mipmap-anydpi-v26/ic_launcher.xml` | 有 |

## 二、執行品質

| 項目 | 怎麼量 | 結果 |
|---|---|---|
| 自我測試（模擬器） | `android/test.sh`（模擬器 Android 16，v0.17.45） | 全部通過，2 項跳過（模擬器沒有 Gemini Nano、聽不到自己的喇叭） |
| 第一次啟動 | `am start -W` | 0.26–0.29 秒（真手機 OnePlus，3 次，v0.19.149）；模擬器 3.1 秒（v0.17.45） |
| 只允許相機、拒絕麥克風 | 模擬器：`pm revoke` 加 user-fixed（像人按了不允許），進課程讀頁面（v0.19.149） | 相機照開 640×480，麥克風鈕顯示未取得權限。反過來（只拒絕相機）麥克風照開 |
| 兩個都拒絕 | 同上（v0.19.149） | 不當掉，3D 教練和課程照常，兩個鈕都顯示未取得權限，頁面 0 個錯誤 |
| 切到背景再回來 3 次、旋轉 4 次、返回鍵 | `adb`，查 crash 紀錄（v0.19.149） | 沒有當掉、沒有「沒回應」。返回鍵：網頁有上一頁就回上一頁，沒有就離開 App（`MainActivity.java` 的 `onBackPressed`）。真手機做背景和返回鍵；旋轉在模擬器做（OnePlus 的 ColorOS 不讓 adb 轉螢幕） |
| 亂點 2500 次（monkey） | `adb shell monkey`，真手機 OnePlus（SM8750，Android 15，v0.19.149） | 沒有當掉、沒有「沒回應」，同一個程序。模擬器上曾出現一次「沒回應」，是模擬器沒有真的 GPU |
| 真手機自我測試 | `android/test.sh`，開發版 v0.20.29（2026-12-24），OnePlus（Android 15）和 Pixel 7（Android 17） | 兩支都一樣：只有「麥克風聽得到人」沒過，其他全過，1 項跳過（沒有 Gemini Nano）。那一項要 Mac 唸一句，手機沒辨識到；Pixel 那次 Mac 的音量很小，OnePlus 那次的原因還沒查明。白天重測。AI（Gemma 4 E2B）在 GPU 上，一句 1.5–1.7 秒 |
| 瘋狂測試 30 分鐘 | `scripts/android-stress.mjs --minutes 30`，真手機，開發版 v0.19.145（2026-12-22） | 182 輪亂點、切背景 30 次：0 重開、0 當掉、0 沒回應、App 自己 0 個錯誤；記憶體 737→559 MB（最高 1378 MB） |
| 手機上錄一堂課 | 每 2 秒截一張（`screenrecord` 在 ColorOS 不能用），開發版 v0.19.149 | 170 秒、86 張：六個動作照順序，面板和倒數正常，頁面 0 個錯誤 |
| 語音指令，用錄音（不出聲） | `scripts/android-voice-test.mjs`，真手機 OnePlus（App 內建的辨識），v0.20.34 加上換輪漏字的修正（2026-12-24） | 11 項全過（Meijia 的聲音）：「慢一點」課程真的慢一半，「暫停」「繼續」照做，嘴沒動不會慢。其他 7 種合成聲音說「慢一點」都被聽錯，真人的聲音還沒測 |
| 完整測試（App 版） | `scripts/android-release-test.sh`，真手機 OnePlus，開發版（2026-12-24，不出聲） | v0.20.34：227 項全過。v0.20.35：227 項中 1 項失敗，是測試過時（藥球那項找的函式 #2071 改了名），App 沒錯，#2134 已改。v0.20.36（加 #2133 的修正）：227 項全過。v0.20.38：2 項失敗，v0.20.39：1 項失敗，也都是測試過時，App 沒錯：#297 的假主機不是 App 會收的網址（#2142 已改，在手機上重跑過了），#1906 沒看到戰士一式換邊的那一刻（#2146 已改，還沒在手機上重跑）。這個測試存的圖沒有 3D（WebView 自己截的圖沒有教練和場地），不能當成看過畫面 |
| 看過每個畫面 | `scripts/android-look.mjs`（手機自己截圖，不出聲），真手機 OnePlus，開發版 v0.20.35（2026-12-24），直拿和橫拿共 70 張 | 看過：大廳、小鎮、10 關的表演（一個時刻）、課程（第一個動作）、過關、三間房間。教練、場地、貓、字和按鈕都在。看到兩個錯，修後都重看過：沙灘的天空有斜的直線把雲切斷（#2125）；直拿過關時按鈕蓋住她的頭頂（#2133，用 v0.20.36 重看了 5 關）。小地方沒改：海洋生物館上課時黑貓在她的臉後面。橫拿是把頁面排成橫的再截圖；真的把手機轉過來：**沒看過**。v0.20.38 和 v0.20.39（Luna Petal）各 90 張，表演各看兩個時刻，全部看過（多半縮小看）：Petal 的臉、頭髮、姿勢和沙灘都正常，10 關過關的頭和腳都露出來。小地方沒改：直拿進三間房間時，按鈕碰到招牌的上緣。動作的連續過程：**沒看過** |
| 速度和記憶體 | 每版量兩次，輪流裝，真手機 OnePlus，開發版，不出聲（2026-12-24） | 上限 60、自動調整關：v0.20.35 和 v0.20.36 在沙灘、運動場、海洋館都是每秒 56–60 格。Petal 讓上課多用約 30 MB（約 1.13 到 1.16 GB）。一般設定（上限 30、自動調整開）：v0.20.35、36、37 的表演都只有約 15 格，是自動調整壓下來的（#2145）。第 6 關看不出 v0.20.37 更卡：最長停頓都約 100 ms |
| 完整測試（網頁版） | `scripts/android-web-test.sh`，手機的 Chromium，v0.20.29（2026-12-24） | 227 項全過 |
| 表演聲音、教練語音、畫面 | `scripts/android-sound-check.sh`，手機麥克風錄音比對，音量 15 %，真手機 OnePlus，開發版 v0.20.29（2026-12-24） | 9 支表演全過：音樂 100 % 都在，沒有卡住或凍住，最長一次停頓 0.3 秒；教練 16 句全講完。哲學課堂的表演沒有固定長度，不比對 |
| 使用者自己按「下載」取得 AI 模型 | 真手機上按「下載」，等檔案下完，再跑 `android/test.sh` | 通過：2.6 GB 約 1.5 分鐘（Wi-Fi），下載完 AI 在 GPU 上載入，14 項通過 |

## 三、只有人能做的

**現況（2026-12-24）**：新的 Play 開發者帳號 Google 已核准（2026-12-19）。v0.20.3 的 AAB 已用上傳金鑰簽好（`android/package.sh --keystore …`，檢查見一），**但不要上傳它**：它還收測試用的啟動參數（#2084）。要用含 #2084 修正的版本重新打包；之前放上 GitHub Release 的是 v0.18.105。下一步是人在 Play Console：建立 App、上傳重新打包的 AAB 到封閉測試、填表單（四）、加 12 位測試者。隱私權政策寫明我的造型、建築公司、寵物店和玩家字串只有網頁版有，App 沒有；資料安全表單照四的表填。


1. Google Play Console 帳號（一次 25 美元）。
2. 上傳金鑰：`keytool -genkeypair -v -keystore ~/Documents/Claude/keys/yoga2-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000`（密碼自己輸入、自己保存，不進 repo）。
3. `android/package.sh --keystore ~/Documents/Claude/keys/yoga2-upload.jks` → 上傳 `.aab`。密碼可以只輸入一次：`android/remember-key.sh ~/Documents/Claude/keys/yoga2-upload.jks`，macOS 收進鑰匙圈，之後打包不再問。
4. Console 上的表單：資料安全（見四）、**健康應用程式聲明**（見四）、內容分級問卷、目標年齡、廣告（無）。
5. 新的個人帳號：Google 要求先做封閉測試（12 位測試者、連續 14 天）才能申請正式發布。
6. 手機截圖：5 張（`store/android/screenshots/`，1080×1920，0.20.15 開發版，新的 Luna），教練外觀再改時重截。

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

  需要 Android 12 以上。本 App 提供一般運動資訊，不是醫療建議，也不是醫療器材，不診斷、治療、治癒或預防任何疾病。身體不適請停止，並請教專業人員。

- **English short**: Practise yoga with a 3D coach. The camera's pose check and the AI run on your phone; control it by voice.
- **分類**：健康與健身。**聯絡信箱**：帳號持有人填。

### 健康應用程式聲明怎麼填

Google 規定每個上架的 App 都要填，封閉測試也算，沒有健康功能也要填（[健康應用程式聲明](https://support.google.com/googleplay/android-developer/answer/14738291)，2026-12-23 查）。在 Play Console「應用程式內容」裡的「健康應用程式」。

| 問題 | 答案 | 為什麼 |
|---|---|---|
| 健康與健身 | 活動與健身（Activity and Fitness） | 瑜伽課、看姿勢給提示 |
| 醫療、醫療器材、健康研究 | 都不勾 | 不診斷、不治療，不收研究資料 |

「壓力管理、放鬆」要不要一起勾，由帳號持有人看表單上的說明決定。

[健康內容政策](https://support.google.com/googleplay/android-developer/answer/16679511)另外要三樣（2026-12-23 查，讀的是摘要，**送審前在 Play Console 對一次原文**）：

- 不是醫療器材的健康 App，商店說明要寫明不是醫療器材，不診斷、治療、治癒或預防疾病：上面的完整說明最後一段。政策沒有單獨提瑜伽 App，照寫比較穩。
- 提醒人請教專業人員：完整說明有寫；App 裡開始上課前也有一行（`src/devices/bars/hint.js` 的 `SAFETY_LINE`）。
- 隱私權政策在 Play Console 和 App 裡都找得到：⋯ →「關於與授權」。

### 資料安全表單怎麼填

App 版沒有造型、建築、寵物的上傳（`src/flow/custom.js`，#1566）。從手機匯入的教練 GLB 和課程包只存在手機上，不送出（#1656，`tests/store-local-import.test.js`），不算收集。會送出資料的只剩「回報問題」和「回報這句」（只送 AI 的那一句回答，不送人說的話，#1659）。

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
| `store/android/screenshots/01-lesson.png` … `05-ocean.png` | 手機截圖 5 張，和 iPhone 同樣的場景：瑜伽館上課、小鎮地圖、沙灘排球、健身房、海洋生物館。Android App 本身（0.20.15 開發版，清空資料後拍），相機和麥克風關著，沒有權限被拒的記號。在 Android 16 模擬器上把畫面設成 1080×1920 拍，模擬器用軟體繪圖開（`-gpu swiftshader`；用 Mac 的顯示卡時新的 Luna 身上有大片黑斑，真手機 OnePlus 沒有）（Play 規定長邊最多是短邊的 2 倍，OnePlus 的 1080×2376 超過，手機也不讓 adb 改畫面大小） |

轉圖：`"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --hide-scrollbars --force-device-scale-factor=1 --window-size=512,512 --screenshot=icon-512.png file://$PWD/icon.svg`
