# iPhone：上架 App Store

目標（人，2026-12-16）：「iPhone App Store 也要上架」。Android 的同一份清單在 [STORE_ANDROID.md](STORE_ANDROID.md)。
截圖在 `store/ios/screenshots/`。

## 一、只有人能做的

**現況（2026-12-24）**：已加入 Apple Developer Program，`ios/package.sh --store --team <TEAMID>` 打包、上傳 TestFlight 都可以，已經上傳過好幾版；現在是哪一版，看 App Store Connect 的 TestFlight。還沒送審（ChengYeh 2026-12-23 確認）；商店截圖見下面「五、截圖」。


1. **加入 Apple Developer Program**：<https://developer.apple.com/programs/enroll/>，一年 99 美元，用自己的 Apple 帳號登入並付款，可能要驗證身分。現在 Xcode 裡的是免費的個人團隊：只能裝到自己的 iPhone，不能上架，也不能用 TestFlight。
2. 在 [App Store Connect](https://appstoreconnect.apple.com) 同意合約，按「＋ → 新增 App」：平台 iOS、主要語言 繁體中文、套件 ID `io.github.wangchengyeh.yoga2`、SKU `yoga2-ios`。
3. 填「App 隱私權」「年齡分級」和歐盟的「交易者身分」（見三）。
4. 按「送交審查」。

免費團隊已經用過這個套件 ID。付費後如果說 ID 不能用，先在 developer.apple.com → Identifiers 看它在哪個團隊。

## 二、打包和上傳

```sh
ios/package.sh --store --team TEAMID    # 付費團隊的 ID；做出 ios/build/store/Yoga2.ipa
ios/package.sh --store --own --team TEAMID    # 自己用的 TestFlight：多了連自己主機的線（docs/REMOTE.md）
```

**送審只能用沒有 `--own` 的那一版**：連主機的線（雲端的 AI）不在程式裡，也不在頁面上，備註不用提（#2387）。兩種都能上傳 TestFlight；在 App Store Connect 選版本時看建置號碼，打包時會印「for review」或「for the owner」。

上傳：用 App Store 上的「Transporter」App 把 `.ipa` 拖進去（人登入自己的帳號）。處理完會出現在 App Store Connect 的 TestFlight；從那裡裝到 iPhone 不用接 Mac。

| 規定 | 怎麼量 | 現在 |
|---|---|---|
| 用目前的 iOS SDK 建置 | `xcodebuild -version` | Xcode 27.2 |
| 圖示 1024×1024、沒有透明 | `sips -g hasAlpha` | 1024×1024，沒有透明 |
| 隱私清單，含用到的系統功能的理由 | `ios/Yoga2/PrivacyInfo.xcprivacy` | 偏好設定、剩餘空間、檔案資訊、開機時間（後兩個是 LiteRT-LM 用的） |
| 加密出口申報 | `ITSAppUsesNonExemptEncryption` | NO（沒有自己的加密） |
| 相機、麥克風、語音辨識、存照片到相簿的用途說明 | `project.pbxproj` | 有 |
| 不從網路下載要執行的程式 | App 的程式和關卡都在 App 裡（`web/`） | 是；只下載 AI 模型（資料），人答應才下載 |
| 隱私權政策網址 | 網址回 200；App 裡在 ⋯ →「關於與授權」（5.1.1(i)），旁邊是支援頁，都用瀏覽器打開 | <https://wangchengyeh.github.io/Yoga2/privacy.html> |

## 三、App Store Connect 的表單

- **隱私權政策**：要填在 App Store Connect，App 裡面也要容易找到（[審查準則](https://developer.apple.com/app-store/review/guidelines/) 5.1.1(i)，2026-12-23 查）。App 裡在 ⋯ →「關於與授權」。
- **App 隱私權**：填五項，每一項都是「App 功能」、不與身分連結、不用於追蹤（ChengYeh 2026-12-27：「照實多填」，#2653）。和 `ios/Yoga2/PrivacyInfo.xcprivacy` 一致。預設什麼都不會傳出去，只有使用者自己開始的兩件事會：

  | 蘋果的項目 | 「回報問題」「回報這句」 | 「讓 AI 操作」（預設關著，同意後才開） |
  |---|---|---|
  | **照片或影片** | 不送相機畫面 | 打開時，相機和麥克風先關掉；使用者在同意畫面按「同意」、打開相機後，他連上的 AI 可以拿相機畫面；每拿一張，螢幕顯示「外部 AI 正在看相機」 |
  | **其他使用者內容** | 人寫的一行說明、一張 App 畫面的螢幕照（不含相機畫面）；「回報這句」只送 AI 的那一句回答，不送人說的話（#1659） | 說過的話（辨識出來的字，不是錄音）；使用者自己匯入的教練（GLB）和課程包，連上的 AI 可以拿到、也可以更換 |
  | **健身** | 紀錄裡最近約兩分鐘的身體關節位置（每秒一次，不是影像）和上課進度（#2404） | 姿勢和上課紀錄 |
  | **產品互動** | 紀錄裡按過的按鈕、上課到哪裡 | 上課紀錄 |
  | **其他診斷資料** | 執行紀錄、版本、裝置類型、效能紀錄 | App 的設定和狀態 |

  回報送到開發者的主機，再公開放到 GitHub 的 Issue，按第一次先說會公開。「讓 AI 操作」直接給使用者自己連上的 AI，開發者收不到；蘋果沒有寫明這種要不要填，所以照嚴的填。App 版沒有造型、建築、寵物的上傳（`src/flow/custom.js`）。
- **年齡分級**：照實填。關卡表演有擂台摔角和街頭格鬥，「卡通或幻想暴力」填「偶爾／輕微」。
- **健康**：不是醫療 App，不給診斷，也不量血壓、心率這類數值；「在鏡頭」「像教練」只說鏡頭裡的姿勢有多像。審查準則 1.4.1 是寫給醫療 App 的，其中「提醒使用者先請教醫生」我們也照做：開始上課前的一句（`src/devices/bars/hint.js` 的 `SAFETY_LINE`）和下面說明的最後一段。
- **類別**：健康健美；次要：娛樂。價格：免費。
- **版權**：© 2026 的後面填人自己要公開的名字。
- **支援網址**：<https://wangchengyeh.github.io/Yoga2/support.html>（聯絡信箱和常見問題，不需要 GitHub 帳號；#1574）
- **行銷網址**：<https://wangchengyeh.github.io/Yoga2/>

## 四、商店頁面的文字（草稿）

- **名稱**（30 字元內）：Yoga 3D City（人，2026-12-24：「Yoga 3D city」）
- **副標**（30 字元內）：一個身心靈放鬆的地方
- **宣傳文字**（170 字元內）：一座手機裡的 3D 小鎮。跟著 3D 教練練瑜伽，逛沙灘、健身房和夜市，每一關都有一段表演。
- **關鍵字**（100 字元內，逗號分開）：瑜伽,伸展,教練,放鬆,姿勢,運動,居家,3D,健身,冥想,語音,yoga,stretch
- **說明**：

  Yoga 3D City：一個身心靈放鬆的地方。一座在手機裡的 3D 小鎮，3D 教練帶你逛關卡、練瑜伽。

  ・3D 教練示範每一個動作，可以轉視角、放大、放慢。
  ・打開相機，App 在手機上看你的姿勢並提醒你調整。
  ・用說的就能操作：「暫停」「慢一點」「下一個」。
  ・手機上的 AI 回答課程問題，不需要帳號。
  ・沒有廣告、沒有追蹤。

  有些手機用系統內建的 AI；其他手機要先下載約 2.6 GB 的模型：在「語音與 AI」按「允許下載 AI 模型」才下載。不用 AI 也能練習。
  本 App 提供一般運動資訊，不是醫療建議。身體不適請停止並諮詢專業人員。

- **給審查人員的備註**（英文）：

  No account is needed. The 3D town, the lessons, the shows, the camera's pose estimate and the AI all run on the device; the app downloads no code. Only two things are ever sent to us, each only when the person presses it: "Report a problem" (the diagnostics, which hold the body's joint positions of about the last two minutes when the camera was on, as numbers and never as images; a line the person writes and one screen picture of the app, never the camera) and "Report this answer" (one AI answer only, never what the person said; the first tap says it will be public, a second tap sends). Both go to the developer's server, which posts them as a public GitHub issue.
  The person can import their own coach model (GLB) and course pack (JSON) from the device and export them; they stay on the device, are never sent to a server, and a course pack is data only (no code is run from it).
  Tap the map button at the top right, then a building, to enter a level. The app asks for the camera and the microphone, with the system's own prompts, when it is first opened: comparing the person's pose with the coach's, and hands-free voice control from two metres away, are what the lessons are built on. Either can be refused; it then stays off with its button crossed out, the app does not ask again until the person taps that button, and every lesson still works. The camera is optional: it estimates the person's pose on the device, and no picture leaves it unless the person turns on "Let an AI operate the app" and agrees (below).
  "讓 AI 操作" (Let an AI operate the app) is off by default. To see it: ⋯ menu → 語音與 AI → AI 模式 (AI mode) → choose "讓 Claude 或 ChatGPT 操作（MCP）"; the switch then appears below. The "AI" icon at the top right of the screen (crossed out while this is off) turns it on too, with the same consent screen first; while it is on, one tap on that icon turns it off at once. Each time it is turned on, either way, the app first says that all of its information, the camera image included, goes to the outside AI the person connects, and opens nothing until they agree. It then answers HTTPS requests from the same Wi-Fi only (with a certificate the phone makes itself), and only with the key shown there (GET /agent.md lists every command). It can take down and replace the coach model and the course packs that the person imported into this app, as the consent screen says; it reaches no other file on the phone. Turning the switch on shuts both the camera and the microphone first. After that each opens only when the person taps its own button and then agrees on a screen that says what the AI will receive; the AI cannot open either or bring up that screen, and each camera picture it takes is marked on the screen. It stops when the app leaves the screen. Nothing of it goes to our server.
  Voice control uses iOS speech recognition (Traditional Chinese), on the device where the phone supports it; otherwise Apple's own speech service handles it, and we never receive the sound. The on-device AI uses Apple Intelligence where available; otherwise "Allow AI model download" under 語音與 AI (the ⋯ menu) downloads an open model (about 2.6 GB of data, no code); the app works without it.

### 英文版要補的（第二版才送，審查中的 0.20.117 不動）

打包後 App Store 會自己列出 English、繁體中文、簡體中文（看 App 裡的 `lproj` 資料夾）。App Store Connect 要多一個英文（美國）的語言頁，由人按：

- **副標**：Slow down and stretch
- **宣傳文字**：A 3D town on your phone. Practise yoga with a 3D coach and visit the beach, the gym and the night market. Every level has a show.
- **關鍵字**：yoga,stretch,coach,3D,pose,relax,home,workout,mindful,voice,beginner,posture
- **說明**：

  Yoga 3D City: a place to unwind, body and mind. A 3D town on your phone, where a 3D coach walks you through the levels and teaches you yoga.

  ・The 3D coach shows every pose. Turn the view, zoom in, slow it down.
  ・Turn the camera on, and the app looks at your pose on the phone and helps you adjust.
  ・Just say it: “pause”, “slow down”, “next pose”.
  ・An AI on your phone answers questions about the class. No account needed.
  ・No ads, no tracking.

  Some phones use the system’s built-in AI. Others first download a model of about 2.6 GB, only when you tap “Allow AI model download” under “Voice and AI”. You can practise without the AI.
  This app gives general exercise information, not medical advice. If you feel unwell, stop and ask a professional.

- **截圖**：五張要用英文重拍（同一個腳本，App 先在選單選 English）。
- **給審查人員的備註**：語音那句改成「in English or Traditional Chinese, whichever the person chose in the ⋯ menu」；App 是英文時，備註裡的中文按鈕名改寫英文名（Voice and AI、AI mode、Let Claude or ChatGPT operate it (MCP)）。
- **隱私表單**：不用改，收集的資料一樣。隱私權政策和支援頁本來就有英文。

## 五、截圖

App Store 的 iPhone 欄要 1206×2622（或 1179×2556），PNG；JPG 會被說「副檔名無效」。5 張，在 `store/ios/screenshots/`（這裡放 JPG，上傳時轉 PNG）：瑜伽館上課、小鎮地圖、沙灘排球、健身房、海洋生物館。
0.20.116 的 iPhone App（iPhone 15 Pro 模擬器，1179×2556，2026-12-27）拍的，送審用的 Luna 8abc614f（#2739）；全新安裝，用手指點著走，麥克風和相機關著，按鈕上沒有驚嘆號，「AI」圖示畫斜線（外部 AI 關著），狀態列 9:41（#1573）。教練外觀或介面改了要重拍。
