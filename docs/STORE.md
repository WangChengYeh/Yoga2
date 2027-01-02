# 四個平台一起送：順序、分級、Mac、Windows

這一份是總表。iPhone 的文字和表單在 [STORE_IOS.md](STORE_IOS.md)，Android 的在 [STORE_ANDROID.md](STORE_ANDROID.md)；三家商店共用的分級答案、Mac 和 Windows 只寫在這裡。

**送審版：0.21.42**，四個平台同一版。檔案在這台 Mac 的 `~/Documents/Claude/store/v0.21.42/`，`SHA256.txt` 是核對用的。換版就改這一行。送審由帳號持有人自己按。

## 一、每個平台還差什麼

| 平台 | 送哪一個檔 | 帳號持有人做 | 送審前還要補 |
|---|---|---|---|
| iPhone | `Yoga2-0.21.42-iphone-store.ipa` | 填分級和隱私、貼文字、選建置號碼（202701021956）、按送審 | 沒有了：TestFlight 已上傳，截圖是這一版的 |
| Android | `Yoga2-0.21.42-android.aab` | 填問卷和表單、貼文字、封閉測試（12 人、14 天）、按送審 | 用這一版重拍截圖 |
| Mac | `Yoga2-0.21.42-mac.zip` | 存一次公證用的登入（見三） | 簽名、公證、重新壓縮 |
| Windows | `Yoga2-0.21.42-windows.msix` | 保留名稱、給 Name 和 Publisher（見四）、填問卷、按送審 | 換上 Name 和 Publisher 再打包；拍截圖 |

iPhone 的商店截圖是 0.21.42 拍的。Android 的是較早的版本拍的，那時 Luna 還不是現在的運動服，所以要重拍。**截圖、圖示和說明都不放「01 花瓣胸貼」。**

## 二、年齡分級：13+

ChengYeh 2027-01-02：「要提升到13+」。三家的問卷都要照 App 裡真的有的東西答，答案要一致。

### App 裡有什麼

| 主題 | App 裡有的 |
|---|---|
| 性、裸露 | Cosplay 館 Luna 的「換衣服」有「01 花瓣胸貼」：胸貼配丁字褲，要自己選才會穿，離開 Cosplay 館也還穿著，上課時也是。沒有全裸，沒有性行為。教練都是成年人 |
| 打鬥 | 擂台摔角和夜市格鬥，各約半分鐘。3D 人物，沒有血和傷口 |
| 武器 | 夜市有一座武士刀架，是擺設；哲學課堂的題目提到一把刀。沒有人拿來用 |
| 酒、毒 | 看房的廚房有酒瓶、夜市有「酒家」招牌，都是擺設；哲學課堂說到蘇格拉底喝下毒芹。沒有人喝酒、抽菸、用藥 |
| 成熟的題材 | 哲學課堂的道德兩難和死刑 |
| 髒話、賭博、恐怖、戀愛對話 | 沒有 |
| 廣告、內購、和別的使用者聊天 | 沒有 |
| 使用者自己改的樣子 | 「造型編輯」可以把自己的照片和顏色放到教練身上。只存在自己的裝置，不給別的使用者看，不上傳 |
| AI | 教練的回答由 AI 當場產生；不好的回答可以按「回報這句」 |

### 蘋果（App Store Connect）

題目和定義照蘋果的 [Age ratings values and definitions](https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions/)。後台的表單沒有打開看過，順序和中文可能不同。

| 題目 | 填 | 為什麼 |
|---|---|---|
| **性或裸露（Sexual Content or Nudity）** | **不常** | 花瓣胸貼。這一題讓分級變成 13+ |
| 露骨的性（Graphic Sexual Content and Nudity） | 無 | 沒有 |
| 成熟或暗示性主題（Mature or Suggestive Themes） | 不常 | 花瓣胸貼、哲學課堂 |
| 卡通或幻想暴力（Cartoon or Fantasy Violence） | 不常 | 摔角和格鬥 |
| 寫實暴力（Realistic Violence） | 不常 | 夜市的格鬥；算不算有疑問，填了還是 13+，照嚴的填 |
| 長時間的血腥或虐待 | 無 | 沒有 |
| 槍或其他武器（Guns or Other Weapons） | 不常 | 武士刀架 |
| 酒、菸、藥物（Alcohol, Tobacco, or Drug Use or References） | 不常 | 酒瓶、毒芹；填了還是 13+，照嚴的填 |
| 髒話、恐怖、賭博、模擬賭博、比賽 | 無 | 沒有 |
| 轉蛋或寶箱、約會和戀愛、廣告 | 沒有 | 沒有 |
| 醫療或治療資訊 | 無 | 醫療的問題不答，請他問醫生 |
| 健康或養生主題（Health or Wellness Topics） | 有 | 教瑜伽 |
| 家長控制、年齡確認 | 沒有 | App 不問年齡 |
| 不受限制的網頁 | 沒有 | 連結都用系統的瀏覽器打開 |
| 使用者產生的內容、社群媒體、傳訊息和聊天、分享位置 | 沒有 | 匯入的教練、課程包和「造型編輯」改的樣子不給別的使用者看；只能跟教練（AI）說話 |

填完看算出來的分級：要是 **13+**。比較低，就用「年齡類別與覆寫」調高到 13+；比較高，先不要送，回頭對答案。

### Google Play 和 Microsoft Store（IARC 問卷）

兩家都用 IARC 的問卷，分級照答案算，不能自己指定，各國的數字也可能不同。問卷沒有打開看過；照「App 裡有什麼」那張表答，不確定就答有。

- 性和裸露：**有**，穿得很少的服裝；沒有全裸，沒有性行為。
- 暴力：有，人物打鬥，沒有血。
- 藥物、酒、菸：只有擺設和一句話。
- 髒話、賭博、內購：沒有。
- 使用者之間互動、分享位置：沒有。
- Google Play 的目標年齡只選 13–15、16–17、18 以上。
- 做完 Google 的問卷會有一個 IARC 編號，微軟那邊可以直接填這個編號，不用再答一次。

**分級高不代表一定收。** Google 的[性內容規定](https://support.google.com/googleplay/android-developer/answer/9878810)不收穿得很少又帶性暗示的畫面，動畫也算，沒有寫分級高就例外。被退的話，拿掉 Android 版的這一套再送，不要改答案硬過。

## 三、Mac

放在 GitHub Release 給人下載，不經過 App Store，所以沒有商店表單和分級；要蘋果公證過，別人打開才不會被擋。

1. 帳號持有人在終端機存一次登入，照它問的輸入 Apple 帳號、團隊 ID 和 App 專用密碼（在 <https://account.apple.com> 產生，不是平常的密碼）：

   ```sh
   xcrun notarytool store-credentials yoga2
   ```

2. 簽名、送公證、把結果釘在 App 上（約幾分鐘）：

   ```sh
   MAC_SIGN_ID="Developer ID Application: NAME (TEAMID)" MAC_NOTARY_PROFILE=yoga2 mac/sign.sh developer-id
   ```

3. 重新壓成 `Yoga2-0.21.42-mac.zip`，再從壓縮檔解開、打開一次。

需要 macOS 14 以上、Apple 晶片。下載頁要寫這一句。

要上 Mac App Store 是另一條路：要「Apple Distribution」和「3rd Party Mac Developer Installer」兩張憑證、一個描述檔，截圖 16:10（例如 2880×1800），分級照二。做法在 [APPS.md](APPS.md)。

## 四、Windows：Microsoft Store

1. 在 [Partner Center](https://partner.microsoft.com/dashboard) 新增 App，保留名稱 **Yoga 3D City**。
2. 打開「產品身分識別（Product identity）」，把 **Package/Identity/Name**、**Publisher** 和 **PublisherDisplayName** 三個值抄給做包的人，填進 `windows/msix/AppxManifest.xml`，重跑 `windows/package.sh`。現在檔案裡是代用的，直接上傳會被拒絕。這三個值不是密碼。
3. 依序填：定價（免費）、屬性（類別：健康與健身；隱私權政策、支援網址見下）、年齡分級（見二）、套件（上傳 `.msix`）、商店頁面（下面的文字）、提交選項（下面的兩格）。
4. 看過一次，按「提交認證」。

- **隱私權政策**：<https://wangchengyeh.github.io/Yoga2/privacy.html>
- **支援網址**：<https://wangchengyeh.github.io/Yoga2/support.html>
- **截圖**：PNG，1366×768 以上，至少 1 張，建議 4 張以上。
- 規定的出處：[提交的步驟](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/create-app-submission)、[商店頁面](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/add-and-edit-store-listing-info)、[商店政策](https://learn.microsoft.com/en-us/windows/apps/publish/store-policies)（2027-01-02 讀）。政策 11.16 要求：內容由 AI 當場產生的 App，商店說明要寫明，提交時要註明，還要能回報。下面都寫了。

### 中文頁

**Windows 簡短描述**（270 字元內）

```text
跟著 3D 教練練瑜伽：相機看姿勢，用說的就能操作，電腦上的 AI 回答課程問題。一個身心靈放鬆的地方。
```

**Windows 描述**（10000 字元內）

```text
Yoga 3D City：一個身心靈放鬆的地方。一座在電腦裡的 3D 小鎮，3D 教練帶你逛關卡、練瑜伽。

・3D 教練示範每一個動作，可以轉視角、放大、放慢。
・打開相機，App 在電腦上看你的姿勢並提醒你調整。
・用說的就能操作：「暫停」「慢一點」「下一個動作」。
・小鎮有十五關，其中十一關有表演。
・中文和 English 都可以選：在 ⋯ 選單最上面換，教練說的話、口令和 AI 一起換。
・不需要帳號，沒有廣告。

教練的回答由生成式 AI 當場產生，可能會出錯；不恰當的回答可以按「回報這句」告訴開發者。AI 在你的電腦上跑，要先下載約 2.6 GB 的模型，App 會先問你。不用 AI 也能練習。

隱私：相機畫面和 AI 對話在你的電腦上處理，不上傳。例外都要你自己做：「讓 AI 操作」預設關著，打開並同意後，相機畫面、你說的話和姿勢會給你連上的 AI；「回報問題」送除錯資料（相機開過的話，有最近約兩分鐘的身體關節位置，不是影像）、你寫的一行說明和一張 App 畫面；「回報這句」只送 AI 的那一句回答。回報會公開放到 GitHub。你說的話由 Windows 的語音辨識轉成字，可能會送到微軟處理；我們收不到聲音。顯示畫面用的微軟元件 WebView2 會自己把診斷資料送給微軟。

需要 Windows 10 2004 以上（x64）。本 App 提供一般運動資訊，不是醫療建議，也不是醫療器材。身體不適請停止，並請教專業人員。
```

**Windows 搜尋字詞，一行一個**（最多 7 個）

```text
瑜伽
伸展
居家運動
放鬆
3D 教練
姿勢
語音操作
```

### 英文頁

**Windows Short description**（270 字元內）

```text
Yoga with a 3D coach: the camera checks your pose, your voice runs the app, and an AI on your computer answers questions about the class.
```

**Windows Description**（10000 字元內）

```text
Yoga 3D City: a place to unwind, body and mind. A 3D town on your computer, where a 3D coach walks you through the levels and teaches you yoga.

• The 3D coach shows you every pose. Turn the view, zoom in, slow it down.
• Turn on the camera, and the app looks at your pose on your computer and helps you adjust.
• Just say it: “pause”, “slow down”, “next pose”.
• The town has 15 levels, and eleven of them have a show.
• Choose English or 中文 at the top of the ⋯ menu. What the coach says, what you say and the AI all change with it.
• No account, no ads.

The coach's answers are written live by generative AI and can be wrong. Tap “Report this answer” to tell the developer about a bad one. The AI runs on your computer and needs a model of about 2.6 GB, downloaded only after the app has asked you. You can practice without it.

Privacy: the camera picture and your chat with the AI are handled on your computer and not uploaded. The exceptions are your own doing: “Let an AI operate the app” is off by default, and once you turn it on and agree, the camera picture, what you say and your poses go to the AI you connect; “Report a problem” sends the debug data (if the camera was on, your body's joint positions of about the last two minutes, not pictures), the line you wrote and one picture of the app; “Report this answer” sends only that one answer of the AI. Reports are made public on GitHub. Windows speech recognition turns what you say into text and may send the sound to Microsoft; we never receive it. WebView2, the Microsoft component that shows the app, sends diagnostic data to Microsoft by itself.

Windows 10 version 2004 or later (x64). This app gives general exercise information. It is not medical advice and not a medical device. If you feel unwell, stop and ask a professional.
```

**Windows Search terms, one a line**（最多 7 個）

```text
yoga
stretching
home workout
relax
3D coach
pose
voice control
```

### 提交選項

**Windows runFullTrust 的理由**（1000 字元內）

```text
Yoga 3D City is a desktop (.NET, Win32) program packaged as MSIX, so it needs runFullTrust to start. It uses it to show its own pages in WebView2, to run its AI model on the computer with a native library (LiteRT-LM), to use Windows speech recognition, and to keep the downloaded model in the user's own AppData folder. It installs no service or driver, does not ask for administrator rights, and changes no system settings.
```

**Windows 給認證人員的備註**（2000 字元內）

```text
No account is needed. The app is free, with no purchases and no ads.
Live generative AI: the coach's answers are generated on the computer by Google's open Gemma 4 E2B model (about 2.6 GB, downloaded only after the person agrees). It answers about yoga and the app, and sends medical questions to a doctor. "Report this answer" sends a bad answer to the developer. Without the model every lesson still works.
To try it: tap the map button at the top right, then a building, to enter a level. The app asks for the camera and the microphone when it is first opened; either can be refused.
Age rating: in Cosplay Hall, Luna's wardrobe has one optional outfit, "01 Petal covers" (adhesive petals and a thong). There is no full nudity and no sexual act. Two shows are a wrestling match and a street fight, without blood.
"Let an AI operate the app" is off by default. After a consent screen it lets an AI that the person connects, on this computer or the same network, use the app with a key shown on the screen.
```
