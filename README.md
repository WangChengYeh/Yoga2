# Yoga Avatar 3D City

![Yoga 3D City：從上面看整個小鎮和海邊](docs/images/store-title.jpg)

**一個身心靈放鬆的地方**

一座在瀏覽器和手機裡的 3D 小鎮：3D 教練 Luna 帶你逛關卡、練瑜伽（也可以換成橘貓阿橘、男教練阿中，或你自己的模型）。她示範動作、看你的姿勢給提示，你可以用說的操作，也可以問她問題。**可以直接用網頁，也可以裝 App**。

- 網頁版：<https://wangchengyeh.github.io/Yoga2/>（手機、電腦都可以，右上角的「⋯」裡有版號）
- App：Android、Mac、Windows、iPhone（商店名稱 **Yoga Avatar 3D City**，手機桌面圖示下叫 Yoga 3D City；iPhone 版還沒送審，見下方「App」）
- 目前版本：右上角「⋯」裡的版號，或 [Releases](https://github.com/WangChengYeh/Yoga2/releases)（[版本變更日誌](CHANGELOG.md)）

**App Store 上的介紹**

- 3D 教練示範每一個動作，可以轉視角、放大、放慢。
- 打開相機，App 在手機上看你的姿勢並提醒你調整。
- 用說的就能操作：「暫停」「慢一點」「下一個」。
- 手機上的 AI 回答課程問題，不需要帳號。
- 沒有廣告、沒有追蹤。

有些手機用系統內建的 AI；其他手機要先下載約 2.6 GB 的模型，App 會先問過你。不用 AI 也能練習。本 App 提供一般運動資訊，不是醫療建議；身體不適請停止並諮詢專業人員。

三位教練做同一個動作（左右側伸展）：Luna、阿橘、阿中

![Luna、阿橘、阿中做左右側伸展](docs/images/store-coaches.jpg)

小鎮地圖、沙灘排球、健身房、海洋生物館

![小鎮地圖、沙灘排球、健身房、海洋生物館](docs/images/store-town.jpg)

小鎮裡每一棟樓是一關：走進門，Luna 先表演一段，接著就在那裡帶你做瑜伽（瑜伽館直接上課）。現在有十四棟：瑜伽館、看房、沙灘排球、運動場、健身房、夜市格鬥、擂台摔角、Cosplay 館（換教練、換衣服、換褲子）、建築公司（說說想要的房子，蓋好放進你自己的街區）、寵物店（上傳你家寵物的照片，牠就跟著你走；也可以帶小鎮的貓狗）、機器人訓練館、瞭望鐵塔（坐電梯上去，拍整個城市的照片）、海洋生物館（鯨鯊、水母、企鵝、海獅）、哲學課堂（到雅典的廣場聽蘇格拉底問問題，正義、勇氣由你回答）。路上有貓可以看，也可以坐計程車。你也可以[自己蓋一棟](#一起蓋小鎮)。

## 怎麼用

1. 打開網頁或 App。要用到**相機**或**麥克風**時才會請你允許（#1582）。
2. 選課程，按「開始帶練」，或直接說「開始」。AI 準備好的話，教練 Luna 會先跟你打招呼。
3. 練習時相機會看你的姿勢，給簡短提示（例如「手再舉高一點」）。相機畫面只在你的裝置上分析，不上傳、不保存（只有你在 App 裡自己打開「讓 AI 操作」並同意時例外，見 [docs/REMOTE.md](docs/REMOTE.md)）；上課時畫面上會顯示你的相機畫面和骨架（手機直拿在教練下面，橫放或電腦在右邊），只有你看得到。骨架有兩副：橘色是你，綠色是「你的身材做她的姿勢」，差最多的關節圈紅圈。膝蓋往內扣，或樹式把腳踩在膝蓋上時，Luna 身上同一個地方會出現 ✕ 和粗箭頭，照箭頭的方向移就對了，站遠也看得到。上面的兩個數字（0 到 9）是「在鏡頭」和「像教練」。
4. 隨時可以用說的：「暫停」「繼續」「再一次」「慢一點」「快一點」「下一個動作」「看側面」「關閉相機」「截圖」（存一張螢幕照），或問「仙人掌手臂要注意什麼？」。

**課程**

| 課程 | 動作 | 1 倍速時間 |
|---|---|---|
| 基本課程一 | 站姿上舉伸展、左右側伸展、展臂開胸 | 68 秒 |
| 基本課程二 | 仙人掌手臂、左右單手上舉、星星式 | 64 秒 |
| 訓練重點課程 | 手臂旋轉、前臂外轉、向前馬步、手後背接觸、兩腿水平拉筋 | 228 秒 |
| 山式課程 | 山式暖身、晨光山式 | 84 秒 |
| 前彎課程 | 站姿前彎、前彎柔軟度、晚間放鬆前彎、深度前彎 | 184 秒 |
| 扭轉課程 | 站姿扭轉、左右扭轉、進階左右扭轉 | 124 秒 |
| 深蹲課程 | 深蹲、深蹲肌力、力量深蹲 | 104 秒 |
| 戰士課程 | 戰士一式、戰士二式 | 106 秒 |
| 平衡與側伸課程 | 樹式、三角式 | 124 秒 |
| 地板課程（手機放側面拍） | 貓牛式、嬰兒式、眼鏡蛇式、下犬式 | 216 秒 |

小鎮裡上課的關卡一關一個完整的課程：瑜伽館基本課程一、看房基本課程二、沙灘排球訓練重點課程，接著山式、前彎、扭轉、深蹲、戰士、平衡與側伸、地板，照順序輪。

可以暫停、重播、選動作、變速。她面對你，像照鏡子一樣：課程說的左右就是你的左右。畫面下面一條輪流顯示口令、呼吸、現在用力的肌肉；注意事項也會輪到；山式到地板這七套課程的二十個動作，還有建議保持幾秒、主要訓練。

**畫面右上角的「⋯」**（按 Esc 也能關掉）

| 組 | 裡面有什麼 |
|---|---|
| 最上面 | Tour（從第 1 關每一關走一次）、Yoga（一堂接一堂上完所有課程）、關於與授權（素材的作者、隱私權政策、使用說明與支援）、版號（網頁版點了就更新）；網頁版還有全螢幕 |
| 問教練 | 打字問她；慢一點、再一次、暫停、繼續四顆按鈕；要不要她把回答說出來 |
| 教練與畫面 | 正面、側面、背面、重設視角；教練骨架；受力點和肌肉（畫在 Luna 身上，可以關）；自動取景（關掉就用固定的鏡頭）；換教練的 3D 模型 |
| 課程 | 拖進度、播放速度、上傳自己寫的[課程包](course-packs/README.md) |
| 相機 | 一次啟用相機與語音；看多快；3D 相機遠近（站遠一點或近一點看她） |
| 語音與 AI | 帶練語音（口令要不要說出來）、多久提醒一次、下載 AI 模型 |
| 效能 | 省電模式 |
| 螢幕照與回報 | 回報問題、下載除錯包、展示用螢幕照、開發者選項 |

右上的麥克風可以單獨關，相機照樣看姿勢；關了相機，麥克風也跟著關（要看到你的嘴巴在動才聽）。字的大小跟著手機或瀏覽器的設定；系統開了「減少動態效果」，鏡頭直接切換、計程車開快一點。

**在小鎮裡**

- 點一棟樓，她走過去、開門進去；點街道，她走到那裡停下。也可以說「去健身房」「往前走一公尺」「跳舞」「俯瞰街景」。
- 點計程車站牌就上車，北站、山頂站、南站一直繞；再點一個站牌或想去的地方才下車，也可以說「去山頂站」「我要下車」。點計程車本身，看九個車上鏡頭的畫面。
- 點小貓，她走過去蹲下，從她的眼睛看牠；再點一下離開。
- 看表演時點地上，表演停住，她走過去再走回來；在 Cosplay 館連點 Luna 7 下，換成運動裝。

## 一起蓋小鎮

**在網頁版裡就能做，不用電腦、不用寫程式**（只有網頁版有；商店 App 沒有這三樣，`src/flow/custom.js`）：

- **建築公司・我的街區**：說說想要的房子（可以加一張照片），蓋好就放進你自己的街區，每棟有自己的一塊地。不滿意可以「重做一棟」，也可以移走；用 ID 加別人的房子、逛別人的街區。「我的字串」就是你的名牌：給朋友，他就看得到你蓋的房子和你的造型；也可以看公開的房子。換手機時，舊手機按「綁定新手機」拿 6 位數的綁定碼，在新手機輸入，房子就搬過去。（App 版（iPhone、Android、Mac、Windows）只有跟著 App 更新一起來的房子，不下載玩家蓋的；造型和寵物也只有內建的。只有網頁版有。）
- **Cosplay 館・我的造型**：換教練（Luna、阿橘、阿中）、換衣服、換褲子。存下教練的參考圖，請你自己的 AI 幫她換衣服，上傳一張圖，就做成 3D 造型自動換上；做過的都列出來，按一下就換。輸入朋友的字串，就能穿他的造型。
- **寵物店**：上傳你家寵物的照片，牠就跟著她在小鎮裡走，進關卡也坐在旁邊陪她；也可以帶小鎮的貓狗。

## 本機 AI

教練的對話在你的裝置上執行，不經過雲端；「聽懂你說的話」在支援的裝置上也在裝置上處理，不支援時用系統的語音辨識服務：

- **App 版**（Android、iPhone、Mac、Windows）：**Google Gemma 4 E2B**，模型依手機約 2.6 到 3.5 GB。有系統內建 AI（Apple Intelligence、Gemini Nano）時先用它，不用下載。
- **網頁版**：**Qwen3.5 0.8B**，模型約 0.5 GB（487 MB）。iPhone 的網頁載不動，要用 App 才有 AI 教練。
- **第一次要下載模型**：畫面會先問你，按了才下載。只下載一次，之後不用再按。網頁和 Android 也可以按「從本機檔案載入模型」，選自己下載好的檔案。清單和大小在 `src/devices/ai/llm-models.json`。
- **裝置跑不動時就不使用 AI**，畫面會說明原因。固定的語音指令（暫停、慢一點⋯）照樣可以用。
  - 網頁版要用顯示卡（WebGPU），而且要支援 16 位元運算。
  - Android App 用手機的 NPU、GPU 或 CPU。
- **連續的雜音不會送給 AI**（例如「嗯嗯啊啊」、同一個聲音一直重複），也不會打斷教練。
- **實測**：38 句測試句，網頁版的 Qwen3.5 0.8B 和 Apple Intelligence 都對 37 句（2026-12-21，在 Mac 上，每句 2 秒多，[結果](docs/voice-ai-results.md)）。Pixel 4 用 CPU 跑 Gemma 4，每句約 0.9 秒。

## 換教練（GLB）

已經有 3D 教練的檔案：

1. 打開「⋯」設定，到「換教練的 3D 模型（GLB）」，按「選擇教練 GLB」。
2. 先檢查模型，通過才換上。換上後保存在這個瀏覽器（或 App）裡，下次自動使用。檔案不會上傳。
3. 要換回來，按「還原預設教練 Luna」。

內建的另外兩位（阿橘、阿中）不用檔案：走進小鎮的 Cosplay 館，點一下就換。衣服和褲子也在那裡換；一張衣服的照片就能加一件：[src/outfits/README.md](src/outfits/README.md)。

模型要是有人形骨架的 GLB（30 MB 以內，貼圖內嵌）。骨架名稱和製作規格見 [GLB 規格](docs/GLB_IMPORT.md)。

## App

| App | 怎麼拿到 | 說明 |
|---|---|---|
| Android | GitHub Release 的 `.apk`（直接安裝）；`.aab` 給 Google Play | Android 12 以上。AI 在手機上原生執行 |
| Mac | GitHub Release 的 `Yoga2-X.Y.Z-mac.zip` | macOS 14 以上 |
| Windows | GitHub Release 的 `.zip`（解壓就能用）；`.msix` 給 Microsoft Store | Windows 10 2004 以上（x64）。在 Mac 上用 `windows/package.sh` 建置；要在真的 Windows 上自我測試，手動執行 GitHub Actions `windows.yml` |
| iPhone | App Store「Yoga Avatar 3D City」，還沒送審；上架後在 App Store 搜尋 Yoga Avatar 3D City | 程式在 `ios/`，上架步驟 [docs/STORE_IOS.md](docs/STORE_IOS.md) |

- **App 裡不放 AI 模型**，安裝後第一次用時才下載（一樣要你按允許）。其他東西（畫面、3D 教練、姿勢模型、AI 程式庫）都在 App 裡。
- **也可以自己把模型檔放進 App 的 `models` 資料夾**，App 會直接用、不下載：

  | App | 資料夾 |
  |---|---|
  | Android | `Android/data/io.github.wangchengyeh.yoga2/files/models/` |
  | Mac | `~/Library/Containers/io.github.wangchengyeh.yoga2.mac/Data/Library/Application Support/models/` |
  | Windows | `%LOCALAPPDATA%\Yoga2\models\` |
  | iPhone | 「檔案」App → Yoga 3D City → `models` |

- 語音辨識使用各系統自己的辨識。
- 打包方式、自我測試和上架需要的東西見 [App 文件](docs/APPS.md)。

## 隱私

- 相機與姿勢都在你的裝置上分析，不上傳、不保存影像；只有你自己打開「讓 AI 操作」並同意時，外部 AI 才拿得到。
- AI 在裝置上執行，不接收影像，對話不保存。
- 「下載除錯包」只存到你的裝置，由你決定要不要交給別人。
- 「回報問題」會**公開上傳**到 GitHub，送出前會說清楚。

## 開發與發布

需求：Node.js 22 以上。

```sh
npm ci
npm test
npm run build      # 產生 dist/（App 和其他主機用）
```

- **開啟方式**：用任何靜態伺服器開 `dist/`，例如 `python3 -m http.server 8080 --directory dist`，再開 `http://localhost:8080`。不要直接開 HTML 檔。
- **網頁更新一律走發布流程、升版號**：`scripts/release.sh X.Y.Z --bump` 開版號 PR，合併後 `scripts/release.sh X.Y.Z --publish --web`（只發網頁）。App 每天最多跟上一次：在最新的網頁版上跑 `scripts/release.sh X.Y.Z --publish`。
  - 不加參數只檢查、打包，不公開。
  - 加 `--publish` 才打 tag、建立 GitHub Release，並在這台 Mac 建好各 App 上傳（不推 main）。
  - GitHub Pages 從 `main` 發布：PR 一合併進 main，網站就更新。
- **AI 端對端測試用本機模型檔，不連網下載**：都放在 `.cache/models/`。網頁版用 `Qwen3.5-0.8B_mixed48_h1024.litertlm`（`npm run qa:voice-ai`）；App 用 `gemma-4-E2B-it.litertlm`（`mac/test.sh --packed` 會把它放進 App 的 models 資料夾）。都可以用 `--model-file` 指定別的檔案。
- **各 App 的打包**：
  - Mac：`mac/package.sh`
  - iPhone：`ios/package.sh`
  - Android：`android/package.sh`
  - Windows：Mac 上 `windows/package.sh`（要 .NET 8 SDK）

更多文件：

- [測試與驗收](docs/TESTING.md)
- [語音](docs/VOICE.md)
- [讓 AI 操作（REST 和 MCP）](docs/REMOTE.md)
- [姿勢評估](docs/POSE_EVALUATION.md)
- [除錯指南](docs/DEBUGGING.md)
- [效能](docs/PERFORMANCE.md)
- [整個 project 的介紹簡報](docs/slides/yoga-3d-city.pdf)（PDF，82 頁，2026-12-25；大部分照 0.20.42 寫，換 Luna 模型和分工合作那幾頁照 12 月 25 日寫）

## 授權

- **程式**：[MIT](LICENSE)，歡迎拿去用、改、做自己的 App。
- **Luna、App 的名稱和圖像**：Luna 由作者在 [Avatar 專案](https://github.com/WangChengYeh/Avatar) 用 MakeHuman 的人體做成，作者做的部分保留權利，見 [LICENSE-LUNA.md](LICENSE-LUNA.md)。可以跟著專案一起執行、用來蓋樓和送 PR；用在別的地方要先問。自己做 App 請換成[自己的教練模型](docs/GLB_IMPORT.md)。
- **別人的素材**：照各自的授權，見 [THIRD_PARTY_ASSETS.md](THIRD_PARTY_ASSETS.md)。Luna 的上衣是 punkduck 做的（CC BY 3.0），頭髮是 Rehman Polanski 做的。AI 程式庫 LiteRT-LM 與模型 Gemma 4 由 Google 提供。
