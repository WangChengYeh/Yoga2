# iPhone：上架 App Store

目標（人，2026-12-16）：「iPhone App Store 也要上架」。Android 的同一份清單在 [STORE_ANDROID.md](STORE_ANDROID.md)。
截圖在 `store/ios/screenshots/`。

## 一、只有人能做的

**現況（2026-12-27）**：已加入 Apple Developer Program，`ios/package.sh --store --team <TEAMID>` 打包、上傳 TestFlight 都可以，已經上傳過好幾版；現在是哪一版，看 App Store Connect 的 TestFlight。還沒上架；送審到哪一步，看 App Store Connect。商店截圖見下面「五、截圖」。

1. **加入 Apple Developer Program**：<https://developer.apple.com/programs/enroll/>，一年 99 美元，用自己的 Apple 帳號登入並付款，可能要驗證身分。現在 Xcode 裡的是免費的個人團隊：只能裝到自己的 iPhone，不能上架，也不能用 TestFlight。
2. 在 [App Store Connect](https://appstoreconnect.apple.com) 同意合約，按「＋ → 新增 App」：平台 iOS、主要語言 繁體中文、套件 ID `io.github.wangchengyeh.yoga2`、SKU `yoga2-ios`。
3. 填「App 隱私權」「年齡分級」和歐盟的「交易者身分」（見三）。
4. 按「送交審查」。

免費團隊已經用過這個套件 ID。付費後如果說 ID 不能用，先在 developer.apple.com → Identifiers 看它在哪個團隊。

## 二、打包和上傳

```sh
ios/package.sh --store --team TEAMID    # 付費團隊的 ID；做出 ios/build/store/Yoga2.ipa
ios/package.sh --store --own --team TEAMID    # 自己用的 TestFlight：多了測試用的啟動參數（docs/REMOTE.md）
```

**送審只能用沒有 `--own` 的那一版**：只差測試用的啟動參數（#2387）。雲端 AI 走中轉站，兩種都有，備註有寫（#2808）。兩種都能上傳 TestFlight；在 App Store Connect 選版本時看建置號碼，打包時會印「for review」或「for the owner」。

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
- **App 隱私權**：填六項，每一項都是「App 功能」、不與身分連結、不用於追蹤（ChengYeh 2026-12-27：「照實多填」，#2653）。和 `ios/Yoga2/PrivacyInfo.xcprivacy` 一致。預設什麼都不會傳出去，只有使用者自己開始的兩件事會：

  | 蘋果的項目 | 「回報問題」「回報這句」 | 「讓 AI 操作」（預設關著，同意後才開） |
  |---|---|---|
  | **照片或影片** | 不送相機畫面 | 打開時，相機和麥克風先關掉；使用者在同意畫面按「同意」、打開相機後，他連上的 AI 可以拿相機畫面；每拿一張，螢幕顯示「外部 AI 正在看相機」 |
  | **其他使用者內容** | 人寫的一行說明、一張 App 畫面的螢幕照（不含相機畫面）；「回報這句」只送 AI 的那一句回答，不送人說的話（#1659） | 說過的話（辨識出來的字，不是錄音）；使用者自己匯入的教練（GLB）和課程包，連上的 AI 可以拿到、也可以更換 |
  | **健身** | 紀錄裡最近約兩分鐘的身體關節位置（每秒一次，不是影像）和上課進度（#2404） | 姿勢和上課紀錄 |
  | **產品互動** | 紀錄裡按過的按鈕、上課到哪裡 | 上課紀錄 |
  | **裝置 ID** | 不送 | 只有選「雲端 AI」時：中轉站給這支手機的編號，用來找到它；在選單可以刪，90 天沒用也會刪，備份最多再留 30 天（#2880） |
  | **其他診斷資料** | 執行紀錄、版本、裝置類型、效能紀錄 | App 的設定和狀態 |

  回報送到開發者的主機，再公開放到 GitHub 的 Issue，按第一次先說會公開。「讓 AI 操作」選「Wi-Fi AI」時直接給使用者自己連上的 AI，開發者收不到；選「雲端 AI」時會經過開發者在 Cloudflare 的中轉站，內容只是經過、不存；蘋果沒有寫明這種要不要填，所以照嚴的填。App 版沒有造型、建築、寵物的上傳（`src/flow/custom.js`）。
- **年齡分級**：照實填，算出來應該是 **9+**。題目和定義照蘋果的 [Age ratings values and definitions](https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions/)（2026-12-27 讀原文；後台的表單沒有打開看過，題目的順序和中文可能不同）。右邊寫「你決定」的，由帳號持有人看表單上的說明決定。

  | 題目 | 建議 | 為什麼 |
  |---|---|---|
  | 家長控制（Parental Controls） | 沒有 | App 裡沒有給家長的設定 |
  | 年齡確認（Age Assurance） | 沒有 | App 不問、也不查年齡 |
  | 不受限制的網頁（Unrestricted Web Access） | 沒有 | 對外的連結都用手機的瀏覽器打開，App 裡不能逛網頁 |
  | 使用者產生的內容（User-Generated Content） | 沒有 | 匯入的教練和課程包只留在自己的裝置，不給別的使用者看。「回報問題」會公開放到 GitHub，但 App 裡看不到別人的回報 |
  | 社群媒體（Social Media） | 沒有 | 沒有動態牆、按讚、留言 |
  | 傳訊息和聊天（Messaging and Chat） | 沒有 | 定義是使用者之間的對話；App 裡只能跟教練（AI）說話 |
  | 分享位置（Shared Location） | 沒有 | App 不用位置 |
  | 廣告（Advertising） | 沒有 | 沒有廣告 |
  | 髒話或低俗的笑話（Profanity or Crude Humor） | 無 | 沒有 |
  | 恐怖（Horror/Fear Themes） | 無 | 沒有鬼怪和嚇人的畫面 |
  | 酒、菸、藥物（Alcohol, Tobacco, or Drug Use or References） | 無 | 沒有人喝酒、抽菸、用藥。看房的廚房擺著酒瓶，夜市有一塊「酒家」招牌，只是擺設；哲學課堂用一句話說蘇格拉底喝下毒芹（死刑）。**你決定**：覺得這也算，填「不常」，分級會變 13+ |
  | 約會和戀愛（Dating and Relationships） | 沒有 | 教練只談瑜伽和小鎮，沒有戀愛的對話 |
  | 醫療或治療資訊（Medical or Treatment Information） | 無 | 醫療的問題一律不答，請他問醫生（`src/coach/talk/only-yoga.js`） |
  | **健康或養生主題（Health or Wellness Topics）** | **有** | 定義寫明包含運動建議（exercise recommendations）；這個 App 就是教瑜伽。填「有」就是 9+ |
  | **成熟或暗示性主題（Mature or Suggestive Themes）** | **不常** | 定義包含道德兩難。只有哲學課堂：要不要把刀還給發瘋的朋友、蘇格拉底被判死刑。沒有性暗示 |
  | 性或裸露（Sexual Content or Nudity） | 無 | 沒有；教練穿運動上衣和短褲 |
  | 露骨的性（Graphic Sexual Content and Nudity） | 無 | 沒有 |
  | **卡通或幻想暴力（Cartoon or Fantasy Violence）** | **不常** | 擂台摔角和夜市格鬥，14 關裡的 2 場，各約半分鐘。定義舉的例子就有「動畫人物摔角」 |
  | 寫實暴力（Realistic Violence） | 無 | 兩個 3D 動畫人物，沒有血、沒有傷口，有火花和誇張的招式。**你決定**：定義也舉了「角色之間的打鬥」；覺得夜市格鬥算，填「不常」，分級會變 13+ |
  | 長時間的血腥或虐待（Prolonged Graphic or Sadistic Realistic Violence） | 無 | 沒有 |
  | **槍或其他武器（Guns or Other Weapons）** | **不常** | 定義是提到或畫出刀劍就算：夜市的擺設有一座武士刀架，哲學課堂的題目提到一把刀。沒有人拿來用 |
  | 賭博（Gambling）、模擬賭博（Simulated Gambling） | 無 | 沒有 |
  | 比賽（Contests） | 無 | 定義是使用者互相比；這裡只有自己的姿勢分數，沒有排行榜 |
  | 轉蛋、寶箱（Loot Boxes） | 沒有 | 沒有，也沒有內購 |

  「年齡類別與覆寫」選「不適用」：不放兒童類別，也不用自己調高。各國的分級由蘋果照這些答案算。
- **健康**：不是醫療 App，不給診斷，也不量血壓、心率這類數值；「在鏡頭」「像教練」只說鏡頭裡的姿勢有多像。審查準則 1.4.1 是寫給醫療 App 的，其中「提醒使用者先請教醫生」我們也照做：開始上課前的一句（`src/devices/bars/hint.js` 的 `SAFETY_LINE`）和下面說明的最後一段。
- **類別**：健康健美；次要：娛樂。價格：免費。
- **版權**：© 2026 的後面填人自己要公開的名字。
- **支援網址**：<https://wangchengyeh.github.io/Yoga2/support.html>（聯絡信箱和常見問題，不需要 GitHub 帳號；#1574）
- **行銷網址**：<https://wangchengyeh.github.io/Yoga2/>

## 四、商店頁面的文字：照著貼

這次就送中文和英文兩種（人，2026-12-27：「兩家都送中英版」）。下面每一格都是定稿，按框框右上角的複製就能貼。App Store Connect 的長度上限在每一格的標題；`tests/store-texts.test.js` 會量，超過就不過。

照這個順序做：

1. 等 Agent 1 說版本定了，在 App Store Connect 選那一版的建置號碼（打包時印「for review」的那個，見二）。**送審版：0.20.138，建置號碼：上傳 TestFlight 後填在這裡**（要沒有 `--own` 的那一版；再換版就改這一行）。給蘋果的錄影要用同一版錄。
2. 主要語言是繁體中文：版本頁貼「中文頁」的宣傳文字、關鍵字、說明，放中文截圖；副標在左邊「App 資訊」。
3. 右上角按語言名稱 → 「未在地化」裡的 **英文（美國）** 旁邊按 ＋。截圖會先帶中文的過來，要換成英文的五張；說明和關鍵字是空的，貼「英文頁」的宣傳文字、關鍵字、說明。
4. 左邊「App 資訊」，右上角一樣切到英文（美國）：名稱、英文頁的副標、隱私權政策網址（<https://wangchengyeh.github.io/Yoga2/privacy.html>，同一頁有中英文）。
5. 支援網址、行銷網址兩種語言填一樣的（見三）。
6. 「App 審查資訊」的備註只有一份，貼「給審查人員的備註」。不用帳號，「需要登入」不要勾。聯絡人的姓名、電話、信箱由帳號持有人自己填，不寫在這裡（這個 repo 是公開的）。
7. 第一次上架沒有「此版本的新增內容」這一格；第二版起才要填。
8. 看過一次，按「送交審查」。

名稱兩種語言都是 **Yoga 3D City**（人，2026-12-24：「Yoga 3D city」），30 字元內。
App Store 會自己列出支援的語言：英文、繁體中文、簡體中文。簡體中文這一項是為了讓簡體中文的手機跳出來的權限詢問也是中文；App 裡的中文都是繁體字。

### 中文頁（繁體中文）

**副標**（30 字元內）

```text
一個身心靈放鬆的地方
```

**宣傳文字**（170 字元內）

```text
一座手機裡的 3D 小鎮。跟著 3D 教練練瑜伽，逛沙灘、健身房和夜市。小鎮有十四關，其中十關有表演。中文和 English 都可以選。
```

**關鍵字**（100 位元組內）

```text
瑜伽,伸展,教練,放鬆,姿勢,運動,居家,健身,冥想,語音,yoga,stretch
```

**說明**（4000 字元內）

```text
Yoga 3D City：一個身心靈放鬆的地方。一座在手機裡的 3D 小鎮，3D 教練帶你逛關卡、練瑜伽。

・3D 教練示範每一個動作，可以轉視角、放大、放慢。
・打開相機，App 在手機上看你的姿勢並提醒你調整。
・用說的就能操作：「暫停」「慢一點」「下一個動作」。
・手機上的 AI 回答課程問題，不需要帳號。
・中文和 English 都可以選：在 ⋯ 選單最上面換，教練說的話、口令和 AI 一起換。
・沒有廣告、沒有追蹤。

有些手機用系統內建的 AI；其他手機要先下載約 2.6 GB 的模型：在「語音與 AI」按「允許下載 AI 模型」才下載。不用 AI 也能練習。
相機畫面和 AI 對話在你的手機上處理，不上傳。例外都要你自己做：「讓 AI 操作」預設關著，打開並同意後，相機畫面、你說的話和姿勢會給你連上的 AI（選「雲端 AI」時會經過開發者的中轉站，不存）；按「回報這句」，只送出 AI 的那一句回答。
本 App 提供一般運動資訊，不是醫療建議。身體不適請停止並諮詢專業人員。
```

### 英文頁（英文，美國）

**副標**（30 字元內）

```text
Unwind, body and mind
```

**宣傳文字**（170 字元內）

```text
A 3D town on your phone. Do yoga with a 3D coach and visit the beach, the gym and the night market. Ten of the 14 levels have a show. In English or Chinese.
```

**關鍵字**（100 位元組內）

```text
stretch,coach,pose,relax,home,workout,mindful,voice,beginner,posture,fitness,balance,flexibility
```

**說明**（4000 字元內）

```text
Yoga 3D City: a place to unwind, body and mind. A 3D town on your phone, where a 3D coach walks you through the levels and teaches you yoga.

• The 3D coach shows you every pose. Turn the view, zoom in, slow it down.
• Turn on the camera, and the app looks at your pose on your phone and helps you adjust.
• Just say it: “pause”, “slow down”, “next pose”.
• An AI on your phone answers questions about the class. No account needed.
• Choose English or 中文 at the top of the ⋯ menu. What the coach says, what you say and the AI all change with it.
• No ads, no tracking.

Some phones use the AI built into the system. Others first download a model of about 2.6 GB, and only after you tap “Allow AI model download” under “Voice and AI”. You can practice without the AI.
The camera picture and your chat with the AI are handled on your phone and not uploaded. The exceptions are your own doing: “Let an AI operate the app” is off by default, and once you turn it on and agree, the camera picture, what you say and your poses go to the AI you connect (with “Cloud AI” they pass through the developer’s relay, which does not store them); and “Report this answer” sends only that one answer of the AI.
This app gives general exercise information, not medical advice. If you feel unwell, stop and ask a professional.
```

### 給審查人員的備註

App 是英文時，按鈕的名字就是下面寫的這些。

**備註**（4000 位元組內）

```text
PURPOSE: a yoga practice app in a small 3D town, for people who want to stretch and relax at home. A 3D coach shows each pose from any side, slower or faster, and the camera helps the person compare. General exercise information, not a medical app; questions about illness are answered only with the advice to ask a doctor.
The app is in English and Traditional Chinese; "中文 / English" at the top of the ⋯ menu changes the screen, the coach's voice, the voice commands and the AI's answers.
HOW TO USE: no account. Tap the map button at the top right, then a building, to enter a level: ten of the 14 have a short show, then a lesson. The app asks for the camera and the microphone, with the system's own prompts, when it is first opened: comparing the person's pose with the coach's, and hands-free voice control from two meters away, are what the lessons are built on. Either can be refused; it stays off with its button crossed out, the app asks again only when the person taps that button, and every lesson still works.
DATA: the town, lessons, shows, pose estimate and AI run on the device; the app downloads no code. No camera picture leaves the device unless the person turns on "Let an AI operate the app" and agrees. Besides Cloud AI (below), two things are sent to us, each only when the person asks for it: "Report a problem" (diagnostics, with the body's joint positions of about the last two minutes when the camera was on, as numbers, never images; a line the person writes; one picture of the screen, never the camera) and "Report this answer" (one AI answer, never what the person said). Both go to the developer's server, which posts them as a public GitHub issue; the app says so first.
The person can import their own coach model (GLB) and course pack (JSON, data only) from the device; they stay on it unless an AI the person connects takes them.
OUTSIDE AI: "Let an AI operate the app" is off by default. ⋯ menu → Voice and AI → AI mode → "Wi-Fi AI", or the "AI" icon at the top right (crossed out while off; one tap turns it off again). A consent screen first says that all of the app's information, camera image included, goes to that AI; nothing opens until they agree. "Wi-Fi AI" answers HTTPS requests from the same Wi-Fi only, with the key shown there; nothing goes to our server. The AI can take down and replace the coach model and the course packs the person imported, and reaches no other file. Turning it on shuts the camera and the microphone; each opens only when the person taps its button and agrees again, never by the AI, and each camera picture taken is marked on the screen. It stops when the app leaves the screen.
"Cloud AI", in the same menu, lets Claude or ChatGPT do the same after its own consent screen, through our relay on Cloudflare. The relay does not store or log the camera picture, the words or the poses; it stores a device number, hashes of keys, the name of the AI and the app's list of commands, deleted from the menu or after 90 days unused (backups up to 30 days more). To try it, agree, add the address shown to Claude (Settings → Connectors → Add custom connector) or ChatGPT, and type the sign-in code on the page that opens. With the personal relay, our free program on the person's own computer, nothing passes through us; the camera can scan its QR code to pair, and that picture stays on the phone.
SERVICES: Apple speech recognition, on the device where supported, otherwise by Apple; we never receive the sound. The AI is Apple Intelligence where available; otherwise "Allow AI model download" gets Google's open Gemma 4 E2B (about 2.6 GB of data) from Hugging Face. The app works without it.
REGIONS: the same features and content everywhere.
RIGHTS: coaches made by the developer on MakeHuman (CC0); Luna's top by punkduck (CC BY 3.0, recolored, credited in the app), hair by Rehman Polanski (CC0); scans from Poly Haven and taxi by Kenney (CC0); music made by our own program.
PURCHASES: none; free, no ads.
```

## 五、截圖

蘋果[現在的規格](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/)（2026-12-27 讀原文）：一定要有的是「iPhone with Dynamic Island (medium display)」，1206×2622 或 1179×2556 都可以；收 `.jpeg`、`.jpg`、`.png`，不能有透明，一種尺寸最多 10 張。這份文件以前記過 JPG 會被說「副檔名無效」，所以上傳時還是轉成 PNG，比較保險。App 只給 iPhone，不用 iPad 的圖。
5 張，在 `store/ios/screenshots/`（這裡放 JPG，上傳時轉 PNG）：瑜伽館上課、小鎮地圖、沙灘排球、健身房、海洋生物館。
0.20.116 的 iPhone App（iPhone 15 Pro 模擬器，1179×2556，2026-12-27）拍的，送審用的 Luna 8abc614f（#2739）；全新安裝，用手指點著走，麥克風和相機關著，按鈕上沒有驚嘆號，「AI」圖示畫斜線（外部 AI 關著），狀態列 9:41（#1573）。教練外觀或介面改了要重拍。
**0.20.138 換了新的 Luna（V6，#2924），中文和英文各五張都要用那一版重拍。**
英文頁另外要五張英文的（App 先在選單選 English，同樣的畫面、同樣的規格）：Agent 1 拍，放 `store/ios/screenshots/en/`，先給 ChengYeh 看。
