# App 建置與測試

四個 App（Android、iPhone、Mac、Windows）都可以在一台 Mac 上建置。這份文件列出每個 App 要先裝什麼、用哪個指令建置、怎麼測試，以及哪幾步要人動手。

每個 App 都把網頁版（`dist/`）包在裡面。AI 用 Google 的 LiteRT-LM 在本機執行（Gemma 4 E2B），App 裡沒有模型檔：第一次用 AI 時，App 先問過才下載（2.6 GB）。

## 先做一次：網頁版

每個 App 的打包程式都會自己跑 `npm run build`。只想先檢查網頁版時：

```sh
npm ci
npm run check     # 語法檢查和單元測試，約 30 秒
npm run build     # 做出 dist/
```

## 要先裝的東西

| 用在哪 | 要裝的 | 怎麼裝 |
|---|---|---|
| 全部 | Node 22 | Homebrew `node@22` |
| Android | JDK 17、Android SDK | Homebrew `openjdk@17`；Android Studio 裝 SDK（`~/Library/Android/sdk`） |
| iPhone、Mac | Xcode | App Store |
| iPhone、Mac | LiteRT-LM 的 Apple 版函式庫 | 不用手動裝：打包程式第一次會下載到 `.cache/litertlm/`，並核對檢查碼 |
| Windows | .NET 8 SDK | `curl -sSL https://dot.net/v1/dotnet-install.sh \| bash -s -- --channel 8.0`（裝到 `~/.dotnet`） |
| Windows（試開） | Wine 11.23、WebView2 | 只用來在 Mac 上開開看，見下面「Windows」一節 |

## 一覽

| App | 建置 | 測試 | 產出 |
|---|---|---|---|
| Android | `android/package.sh` | `android/test.sh`（手機或模擬器） | `android/build/out/Yoga2-X.Y.Z-android.apk` 和 `.aab` |
| iPhone | `ios/package.sh` | `ios/test.sh`（模擬器） | 模擬器版；`--device` 時多一個 `ios/build/Yoga2-X.Y.Z-iphone.ipa` |
| Mac | `mac/package.sh` | `mac/test.sh --packed` | `mac/build/Yoga2.app` 和 `Yoga2-X.Y.Z-mac.zip` |
| Windows | `windows/package.sh` | GitHub Actions `windows.yml`（手動執行，真的 Windows） | `windows/out/vX.Y.Z/Yoga2-X.Y.Z-windows.zip` 和 `.msix` |

每個自我測試都在 App 自己的網頁畫面裡跑，結果寫進 `test-results/<app>/self-test.json`。有一項失敗，指令就回傳 1。

## 記憶體有沒有放掉

人（2026-12-29）：「從瑜伽館出去到小鎮，再回到瑜伽館，理論上記憶體不應該變化」「確定了地圖是乾淨的之後，再來確定每一館都是乾淨的」。

放在**完整測試**裡，不放在每個 PR。PR 只查幾秒鐘的：放掉的程式有沒有寫、放的東西對不對（`tests/memory-phases.test.js`，小鎮和瑜伽館都在裡面），合併不等這一項。

網頁、iPhone、Android 跑的是同一支：`window.__yoga2Memory.check()`（`src/flow/memory-check.js`）。順序固定，漏了才知道是誰漏的：

1. 從瑜伽館開始量。瑜伽館 → 小鎮 → 瑜伽館，走兩趟，每次回來都要跟**還沒去過小鎮時**一樣，第二趟也要跟第一趟一樣（留著不放的東西第一趟就在，只比兩趟看不出來），而且瑜伽館裡小鎮佔 0。這一步沒過就停，不往下量。
2. 每一關進出兩次。在關卡裡小鎮要是 0（鐵塔看得到小鎮，除外）；回到小鎮，場地和表演的東西要是 0；第二次出來要跟第一次一樣。

| 怎麼跑 | 指令 |
|---|---|
| 網頁 | `node scripts/release-test.mjs --memory`（只量這個）；平常的完整測試最後會自己量 |
| iPhone | `ios/device-test.sh --memory`；`--rounds 1` 以上時，走完也會量 |
| Android | `android/test.sh`（自我測試裡有）|

不誤報：每趟走兩次、拿第二次比，因為有些東西來過就該留著。燈的那張圖只做一次；Luna 的圖是擺到那個姿勢才傳上去，什麼時候傳看運氣，所以她分開看：到最後不能超過原來的 1.25 倍；小鎮是看到哪、傳到哪，少一點不算漏，比整個小鎮多才算；著色程式不算。零頭放寬到 1 MB（招牌、分數會換字）。圖的張數也比，Luna 和小鎮的不算，最多差 2 張：分身的骨架以前每次留 21 張 16×16 的小圖，只有 0.09 MB，看 MB 看不出來。

沒過就是要修的 bug：開一個 issue，那一版不拿去送審。

## Android

```sh
android/package.sh                                   # 用除錯金鑰簽名：可以直接安裝，Google Play 不收
android/package.sh --keystore path/to/yoga2-upload.jks   # 用上傳金鑰簽名，給 Google Play
android/package.sh --dev                             # 開發版「Yoga2 Dev」（App ID 多 .dev）：跟正式版並存，不用金鑰；也經過 R8，和正式版一樣（`android/app/proguard-rules.pro`）
android/test.sh                                      # 安裝這一版的開發版 APK（沒有就停，不拿舊版來測，#2429），跑自我測試（#2084：正式版不收測試用的啟動參數，手機測試都用開發版）
```

`android/test.sh` 半夜（0:00–9:00）不出聲（[RULES.md](RULES.md)「工作方式」第 9 條）：要聽喇叭或 Mac 說話的那幾項寫 SKIP。其他時間（台灣時間 9:00–24:00）照跑：媒體音量是最大的 15%（`SOUND_VOLUME`），只有量喇叭聲音的那兩句調到 40%（`MEASURE_VOLUME`），量完馬上調回。結束後放回原本的音量。
測試中有人用手調音量，就是要安靜：聲音檢查會停下來、關掉 App，寫「the volume was changed by hand」，這次無效（結束碼 2），不算 App 的錯。不要調回去再放。
#1781：其他手機測試的腳本（`scripts/android-web-test.sh`、`android-release-test.sh`、`android-stress.mjs`、`android-lesson-video.mjs`）媒體音量都是 0，頁面自己的聲音也是 0（`scripts/silent-page.mjs`：聆聽開著時教練的聲音走通話聲道，媒體音量管不到），原本的音量記在手機上（`/data/local/tmp/yoga2-volume-was`）。正常結束、例外、Ctrl-C、`kill`、關掉終端機都會放回；頁面重新載入或換一頁也一樣安靜（#2429，`keepGuard`）；`kill -9` 或斷線來不及放回時，下一次手機測試看到手機上的紀錄，放回那個音量，而不是被留下的測試音量（`scripts/android-volume.sh`、`scripts/android-phone-parts.mjs` 的 `holdVolume`）。

- 手機不用一直插 USB：用 Wi-Fi 接（Android 11 以上）。第一次在手機「開發人員選項 → 無線偵錯」打開、按「使用配對碼配對裝置」，跑 `scripts/android-wifi.sh pair <IP:配對埠> <配對碼>`；之後手機和電腦在同一個 Wi-Fi、無線偵錯開著，跑 `scripts/android-wifi.sh` 就會自己找到手機接上。
- 測試前要先接手機，或開模擬器（模擬器要 8 GB 記憶體才跑得動 AI：`~/.android/avd/yoga2-test.avd/config.ini` 的 `hw.ramSize=8192M`，模型用 `adb push` 放進 `/sdcard/Android/data/io.github.wangchengyeh.yoga2/files/models/`）：
  ```sh
  ~/Library/Android/sdk/emulator/emulator -avd yoga2-test
  ```
- 自我測試檢查：頁面、3D 場景、手機的語音辨識和語音輸出、手機有沒有 Gemini Nano（只回報）、本機 AI 跑兩句話。手機有 Gemini Nano 時跑兩次：Gemini Nano 一次、Gemma 4 一次（`noSystemAI`）。2026-12-10 在 8 GB 模擬器上（沒有 Gemini Nano，用 Gemma 4 CPU）：一句 3.8～6.9 秒、一句 1.8 秒。
- 模擬器用 Mac 的顯示卡畫圖時（預設），新 Luna 身上會有黑塊，同一版每次開還不太一樣（臉有時正常）。`wear.js` 和 `coach-look.js` 的著色一起關掉，黑塊照樣在；OnePlus 真手機、同一台 Mac 的 Chrome、模擬器的軟體繪圖都畫得正常，所以多半是模擬器轉譯繪圖指令的問題（沒有證實）。要看她的樣子或拍圖，用真手機，或開模擬器時加 `-gpu swiftshader_indirect`（慢很多）。
- 量手機效能（3D 每秒幾格、AI 回答要幾秒）：`scripts/android-perf.mjs`，用法見 [APPS.md](APPS.md)。
- **要人動手**：用上傳金鑰簽名時要輸入金鑰密碼，這一步由人自己輸入。

## iPhone

給 App Store 的檔案：`ios/package.sh --store --team TEAMID`（要付費的 Apple Developer Program）。步驟、表單和商店文字在 [STORE_IOS.md](STORE_IOS.md)。

```sh
ios/package.sh                                   # 模擬器版
ios/test.sh                                      # 在模擬器（預設 iPhone 15 Pro）跑自我測試
ios/package.sh --device --team 9TB3JTL899        # 真的 iPhone：簽名、用 USB 裝到手機
```

- 自我測試檢查：頁面、iOS 語音辨識、3D 場景、網頁的每個檔案都來自 App 本身、中文語音、Apple Intelligence（只回報）、本機 AI 載入並跑兩句話。Apple 內建 AI 有回答時跑兩次：Apple 內建 AI 一次、Gemma 4 一次（`--no-system-ai`）。WebGPU 只回報，AI 不用它。
- 這台 Mac 有 iOS 17.5 和 27.2 的模擬器。`ios/test.sh` 預設用 17.5 的 iPhone 15 Pro，只驗到「沒有 Apple Intelligence 就用 Gemma 4」；Apple 內建 AI 要 iOS 26 以上的模擬器，或支援的真 iPhone。
- `.ipa` 用人的 Personal Team 簽名，只能裝在登記過的 iPhone 上。
- **要人動手**：
  - 簽名時，鑰匙圈可能跳出要 Mac 密碼的視窗，請人輸入。
  - 裝到真機前，iPhone 要接上 USB 並解鎖，第一次還要在手機上按「信任這部電腦」。

## Mac

```sh
mac/package.sh            # 建好 App、放進網頁版、打包 zip
mac/test.sh --packed      # 用打包好的 App 跑自我測試（和發布出去的一樣）
```

- AI 模型 `.cache/models/gemma-4-E2B-it.litertlm` 會連結到 App 的 models 資料夾，測試不用下載（`--model-file` 可換別的檔）。
- 自我測試檢查：頁面、macOS 語音辨識、3D 場景、每個檔案都來自 App 本身、中文語音（最多等 15 秒讓聲音清單載入）、Apple Intelligence（只回報）、本機 AI 跑兩句話、測完 3D 教練還在畫。WebGPU 只回報，AI 不用它。
- 有 Apple Intelligence 時跑兩次：先是 App 自己的選擇（Apple 內建 AI），再加 `--no-system-ai` 跑 Gemma 4。`--ai system` 或 `--ai gemma` 只跑一次。
- App 在沙盒裡跑，和上架時一樣。測試視窗會浮在最上層，免得被別的視窗蓋住，3D 場景就卡住。
- 正式簽名和公證：`mac/sign.sh`。要 Apple Developer 帳號，憑證在這台 Mac 的鑰匙圈裡。

## Windows

```sh
windows/package.sh        # 在 Mac 上建 Windows 版，約 40 秒
```

- .NET 8 在 Mac 上編譯 Windows 程式（專案設了 `EnableWindowsTargeting`）。
- 只出 x64 版：LiteRT-LM v0.20.1 只有 Windows x64 的 `litert-lm.dll`。Windows 11 ARM64 的電腦用內建的 x64 模擬跑（沒實測，AI 會比較慢）；Windows 10 ARM64 跑不了。等 LiteRT-LM 出 Windows ARM64 版再加。
- 微軟的 makeappx 只能在 Windows 上跑，所以 MSIX 由 `windows/msix_pack.py` 照它的格式打包。打包完會逐塊核對 AppxBlockMap.xml：
  ```sh
  python3 windows/msix_pack.py --verify windows/out/vX.Y.Z/Yoga2-X.Y.Z-windows.msix
  ```
- 發布用的 Windows 檔案只在這台 Mac 上建置，GitHub 不建置也不上傳。
- **自我測試要真的 Windows**（沒過的話這次執行是紅的，檔案一樣留著可以看，#2666）：推上 GitHub 後手動執行 `windows.yml`，它只測試、不上傳到 Release（也會讓 makeappx 拆開 `msix_pack.py` 打的包，確認一致）。也可以在 Windows 上跑 `pwsh windows/package.ps1 -SelfTest`。
  - 自我測試檢查：頁面、Windows 語音辨識、3D 場景、本機 AI 載入並跑一句話。
  - GitHub 的電腦沒有能用的顯示卡，所以那裡 AI 用 CPU 跑。要測 GPU，得用一台有顯示卡的真 Windows 電腦。

### 在 Mac 上用 Wine 開開看

可以用 Wine 在 Mac 上開 Windows 版，但只能測到一半。

- 用的是 Gcenx 的 Wine 測試版 11.23，放在 `~/Documents/Claude/wine-test/`。macOS 27 上，正式版 11.0 一開就卡住。
- 那個資料夾裡已經裝好微軟的 WebView2，模型也已經放進 Wine 的 models 資料夾。
- 頁面、AI 設定、語音辨識三項會通過，接著卡在 3D 場景（WebGL），所以測不到 AI。

```sh
cd ~/Documents/Claude/wine-test
W="$PWD/devel/Wine Devel.app/Contents/Resources/wine/bin"
WINEPREFIX=$PWD/prefix WINEDEBUG=-all PATH="$W:$PATH" wine <Yoga2 資料夾>/Yoga2.exe --self-test 'Z:\…\report.json'
```

## 改了原生程式，要在真的裝置上試的

單元測試只讀這些原生程式的文字，自我測試也碰不到。改到其中一項，出那個 App 的版本前照下面做一次（什麼時候做實機測試：[RULES.md](RULES.md)「工作方式」）。

| App | 做什麼 | 應該看到 |
|---|---|---|
| Mac | 用沙盒版（`mac/package.sh` 打包的）：⋯ →「課程」上傳課程包，⋯ →「教練與畫面」選教練 GLB（#1863） | 跳出 macOS 的選檔案畫面；選了就換上，不是按了沒反應 |
| Mac | 沒有任何麥克風（Mac mini、Mac Studio，或在音訊設定拿掉輸入裝置）時開始上課（#1863） | App 不會不見；課照上，麥克風顯示不能用 |
| Mac | AI 載入中按 Command-Q，連續兩次，再打開（#1865） | AI 照樣再載入，不會說這個模型不能用 |
| Mac | 用沙盒版：瞭望鐵塔拍城市照片、按存檔；⋯ →「課程」按「下載範本」 | 兩個檔案都在「下載」資料夾；App 的畫面還在，沒有變成照片或一頁文字 |
| Mac | 正在聽的時候接上 AirPods，說一句「暫停」；拿掉 AirPods 再說一句 | 兩次都聽得到（換裝置後等一兩秒再說），不用再按麥克風 |
| iPhone | 刪掉重裝，第一次打開；相機、麥克風、語音辨識的詢問每個都放著超過 12 秒才按允許（#1658） | 按完就能用說的，不用再按一次麥克風；另一次按不允許：那一個畫斜線，回到 App、開始上課都不再問，按它才再問 |
| iPhone | AI 模型下載到一半時離開瑜伽館到小鎮，再回來（#1865） | 小鎮不卡；下載從原來的地方接下去，下載完 AI 就好 |
| iPhone | AI 載入中（下載完之後）切到背景，再回來（#1865） | 回來後 AI 能再載入，不會說這個模型不能用 |
| iPhone | 拍城市照片，分享選單選「儲存影像」 | 第一次問能不能加到相簿；允許後照片在相簿裡，App 沒有關掉 |
| iPhone | 正在聽的時候接上 AirPods，說一句「暫停」；拿掉再說一句 | 兩次都聽得到；教練正在說的話不會卡住 |
| iPhone | 靜音開關關掉。看一段有音樂的表演，教練也在說話：切到別的 App 十秒再回來，連做十次；其中幾次打開很吃記憶體的 App（相機、遊戲）。再做一次，這次先跟別的 App 語音通話，切來切去，掛掉 | 每一次回來，幾秒內音樂和教練的聲音都回來，不用點畫面、不用重開；通話沒有斷。沒回來就送一份回報，看 [DEBUGGING.md](DEBUGGING.md)「沒有聲音時，回報包看什麼」 |
| iPhone 網頁版 | 靜音開關關掉。先開 Claude 語音，讓它講一段長的，再用 Safari 打開 Yoga（「讓 AI 操作」開著、Yoga 的麥克風關著），點畫面、看一段有音樂的表演、重新整理一次、切到 Claude 再回來 | Claude 一直講，也一直聽得到你；Yoga 的音樂和教練疊在一起。停了就記下是哪一步 |
| iPhone | 上課時叫 Siri 問一句再關掉；等鬧鐘響一次按停 | 教練被切斷的那一句從頭再說，後面照常；說「暫停」聽得到 |
| Android | 用不出聲的假通話程式，不切成通話模式，錄音方式各試 `VOICE_RECOGNITION` 和 `MIC`（#3032）：先錄再開 Yoga；Yoga 的麥克風開著、聽了 10 秒以後才開始錄；錄 3 秒停 3 秒，連做五次。每一種在瑜伽館、課程、小鎮、表演各看一次 | 對方一直收得到聲音（不是安靜），Yoga 說一次它先不聽；停下來約 8 秒後 Yoga 自己恢復。反過來，只有 Yoga 在聽兩分鐘：不會說別的 App 正在通話，說「暫停」聽得到 |
| Android | 開發版用自我測試的方式打開（`android/test.sh` 會開網頁檢查），在電腦的 `chrome://inspect` 進這一頁，把網址改成 `chrome://crash`（#1865） | 頁面自己重新出現，App 沒有關掉。10 秒內再一次就會關掉，那是對的 |
| Android | 正在聽的時候照上一項讓頁面重新出現，再開麥克風、讓教練說話 | 教練的聲音還是當通話聲放（音量鍵調的是通話音量），不會把她自己的話聽成指令 |
| Android | 上課中接上藍牙鍵盤；摺疊機打開、闔上（#1865） | 課繼續，沒有重新載入 |
| Android | AI 載入中到小鎮；再一次載入中把 App 從最近使用的 App 滑掉，重開（#1865） | 小鎮不卡；重開後 AI 照樣再載入 |
| Android | 在 Android 12（API 31）的模擬器裝上、打開 | 看得到城市，不是一打開就關掉 |
| Android | 沒有 Google 語音服務的手機（用 App 自己的辨識）：正在聽時，用別的 App 錄一段音，再回來說話 | 又聽得到，不用重開 App |
| Windows | AI 準備好後到小鎮，看工作管理員裡 Yoga2 的記憶體（#1865） | 記憶體降下來；回瑜伽館再載入 |
| Windows | AI 載入中按 Alt+F4，連續兩次，再打開（#1865） | AI 照樣再載入，不會說這個模型不能用 |
| Windows | 關掉網路，按麥克風，說一句 | 說「語音服務連線失敗」，不是一直「正在聽」 |
| Windows | 硬碟只剩大約 3 GB 時下載 AI 模型，到一半關掉 App，再打開 | 還是可以載入 AI，從原來的地方接著下載，不會說空間不夠 |

## 發布

發布流程見 [APPS.md](APPS.md) 的 Release 一節。

1. 平常由 Agent 1 用 `scripts/merge-release.sh` 把版號放在最後一個 PR 上一次合併；沒有改動可帶時，`scripts/release.sh X.Y.Z --bump` 開一個改版本號的 PR（做法只寫在 [RULES.md](RULES.md)「工作方式」第 4 條）。哪個版號都不等完整測試，它在發版之後跑（[RULES.md](RULES.md)「工作方式」第 5、6 條）。
2. CI 過由 Agent 1（Avatar agent）合併（[RULES.md](RULES.md)「工作方式」）。`scripts/merge-release.sh` 只在剛推上去的那個 commit 的 `build` 檢查成功時才合併；還沒有檢查、還在跑、連不到 GitHub 會再問，最多 20 分鐘；失敗、取消、逾時都印 `REL_FAIL checks`，不合併。
3. 在 main 上跑：
   ```sh
   scripts/release.sh X.Y.Z --publish [--android-files DIR] [--team TEAMID]
   ```

平常只發網頁版：加 `--web`，只更新網頁和 Release，不建 App。App 版（什麼時候做見 [RULES.md](RULES.md)「工作方式」第 5 條）：在最新的網頁版上再跑一次 `scripts/release.sh X.Y.Z --publish`，Release 已經存在就只補上 App 檔案。

App 一定要用那個 Release 自己的 commit 建。`main` 上已經有更新的 commit 時（版號常常還一樣），程式會停下來，說兩個做法：

- 補那一版的 App：`git fetch origin tag vX.Y.Z && git checkout vX.Y.Z`，再跑同一個指令，跑完 `git checkout main`。
- 要連新的改動一起：先發一個新版本，再跑新版本的指令。

中途停下來（例如網路斷了）就再跑同一個指令：標籤已經在這個 commit 上就直接用（只在 GitHub 上有也一樣），Release 已經有了就接著補 App。`scripts/merge-release.sh` 也是：`main` 已經是這個版號、分支也不在 GitHub 上了，就是合併過了，接著發布；分支拿不到、`main` 又不是這個版號，就停下來，`main` 上什麼都不做。換版號換到一半停下來（有一步失敗、按 Ctrl-C、關掉終端機），`release.sh` 自己還原。被強制結束（`kill -9`、斷電）來不及還原，或資料夾裡本來就有還沒提交的檔案，會印 `REL_FAIL not committed`、列出檔案和清乾淨的指令（`git stash`），什麼都不改；照做後再跑同一個指令。

App 的自我測試**預設不跑**，`scripts/release.sh` 只在 Release 上寫由誰跑（#1780）。自己是那台裝置的使用者時才打開：`YOGA2_APPLE_TESTS=1` 跑 Mac 和 iPhone 的，`YOGA2_ANDROID_PHONE_TEST=1` 跑接在電腦上的 Android 手機。`--android-files` 的檔案要是這次發版的 commit 打的（`android/package.sh` 會寫一個 `.commit`），版號一樣、程式不同會停下來。語音 AI 的結果留在 `release/vX.Y.Z/voice-ai/SUMMARY.md`，要放進 `docs/voice-ai-results.md` 就跟下一個 PR 一起。`--sound` 的測試過了 0:00 會停，算沒做完。

不加 `--web` 時，`--publish` 會先跑單元測試、建網頁版，接著打標籤、建 GitHub Release，然後依序建好每個 App 並上傳。上傳後再跑語音 AI 的 38 句，結果寫進發布說明；App 的自我測試預設不跑（見上一段）。每次寫之前先讀 GitHub 上現在的說明，只動這一項自己的那一行（`scripts/release-note.mjs`），別人這段時間補的結果留著；沒寫進去的，最後會列出來，要人補上。語音 AI 有一個模型沒跑起來就算失敗，不會拿上一次的結果來填。Windows 版也在 Mac 上建置並上傳，GitHub 不參與發布。

Android 檔案只有用上傳金鑰簽名的才會上傳，而且只傳這一次建好的；建置失敗就在發布說明寫「建置失敗，稍後補上」。

## 全部一起測（瘋狂測試）

人的話（2026-12-20）：「瘋狂測試, Android/ iPhone app / mac web 都要」「確保測試是可以執行的，不需要幫助」。一個指令，全部依序跑，不用人在電腦前：

```bash
scripts/all-test.sh
```

- 依序：網頁手機版、網頁桌機版（release-test）、情境測試、隨機的人 60 步、iPhone 模擬器、Android、Mac App。只跑幾項：`scripts/all-test.sh web ios`（web、scenario、random、ios、android、mac）。
- Android：有接手機（USB 或無線偵錯）就用手機；沒有就自己開模擬器 yoga2-test，測完關掉。iPhone 只用模擬器，不動人的手機。
- 結果：`test-results/all/summary.txt`，一項一行 PASS／FAIL 和它的紀錄檔；有一項失敗就回傳 1。大約一個半小時，用 nohup 在背景跑。

## 情境測試

人的話（2026-12-20）：「我們沒有scenario test, 這個塔的目的就是要可以鳥看整個城市」。單元測試看的是程式的數字，情境測試看的是**畫面上真的有沒有**：照人玩的步驟走（進關卡、看表演、跳過、拉遠），每一步拍照，並且用當下真的相機矩陣，數要看的東西有幾個在畫面上、沒被按鈕蓋住、沒被別的東西擋住。

```bash
node scripts/scenario.mjs tower
```

```bash
node scripts/scenario.mjs tower --url https://wangchengyeh.github.io/Yoga2/
```

- 結果在 `test-results/scenario/<名字>/`：`result.json`（每一步的數字、哪些房子在畫面外／被蓋住／被擋住）和每一步的照片。有一步沒過，結束碼是 1。
- 每次只開一個 Chrome。假鏡頭、假麥克風，不會用到電腦真的鏡頭。
- 一個地方的目的寫成一個情境（`scripts/scenario.mjs` 的 SCENARIOS）。修一個「目的沒做到」的 issue，先寫情境、確定它在修之前會失敗，再修到通過。
- 目前的情境：`tower`（瞭望鐵塔：塔頂那一拍、上課、拉到最遠，數城市的房子）。

## 每個畫面的圖

人 2026-12-24：「這完全不夠」（測試都過了，畫面上欄杆擋住墊子卻沒人看到）。同一個時刻拍直拿的手機、橫拿的手機、電腦大小各一張，由 Claude 一張一張看（[RULES.md](RULES.md)「工作方式」第 19 條）。

```sh
npm run test:pictures                                    # 全部關卡
npm run test:pictures -- --levels 4,7 --sizes side       # 只看幾關、只看橫拿
npm run test:pictures -- --coach orange                  # 換一位教練
npm run test:pictures -- --pet black --moments 8 --shows # 帶黑貓，只看表演，每場拍 8 個時刻
npm run test:pictures -- --lang en --quick                # 英文版：每關只拍第一刻，還是中文的字會列出來
npm run test:pictures -- --url https://wangchengyeh.github.io/Yoga2/   # 看線上版
```

- 圖和量到的數字在 `test-results/pictures/<教練>/`。瀏覽器靜音，不送回報，不下載 AI。
- 量得出來的會直接失敗：表演沒有開始；上課時有東西擋在鏡頭和教練或墊子中間（墊子超過一成）；教練的頭、手、腳在畫面外；按鈕疊在一起、字被切掉、頁面比螢幕寬。
- 上課時相機開和關各拍一張。鏡頭的高度跟著姿勢變，所以關相機時整堂課每 3 秒量一次，第一次出錯的那一刻也存一張圖。
- 量不出來的（姿勢怪不怪、手有沒有拿到東西、字好不好讀）靠看。

## 隨機的人

人，2026-12-17：「模擬人的使用測試，下一步是隨機的，要去哪裡就看有什麼選項，看到貓咪也許就點他，畫面隨機抽樣，Claude 檢查是否有問題，是否需要送issue」。固定步驟的測試只走想得到的路，這個走想不到的。

```
npm run test:random                                   # 走 40 步（手機大小的 Chrome，約 3 分鐘）
node scripts/random-person.mjs --steps 80 --seed 12   # 同一個 seed 擲一樣的骰子
node scripts/random-person.mjs --again test-results/random/12   # 照上次的步驟再走一次
node scripts/random-person.mjs --size 880x412         # 手機橫放；平板 820x1180
```

- **每次換一位教練**（Luna、阿橘、阿中，照 seed 擲；`--coach man` 指定）。只看 Luna 會漏掉別的骨架才有的錯，例如腿不動（issue 914）。單元測試也一樣：`tests/shows.test.js` 把每場表演、每位教練的手腳都和 Luna 比。
- 每一步先看現在有什麼：看得到的按鈕和清單、3D 裡點得到的門和貓咪，再加上轉、拉近、對 Luna 說話、看一下、什麼都不做。隨機選一個，常做過的少選。偶爾遇到：3D 記憶體被系統收走、網路變慢、重新整理。
- 不會按：回報問題、下載除錯包、下載 AI 模型。
- 程式自己會注意：程式錯誤、讀不到檔案、畫面停住、載入太久、按鈕疊在一起或字被切掉、畫面全黑、音樂和她的話互搶、App 自己記下的失敗。`!!` 是確定的，`??` 要 Claude 看。
- 隨機拍照，合成 `test-results/random/<seed>/sheet-N.jpg`，每張寫著前一步做了什麼。**Claude 一張一張看**，對照 `walk.json`，分成三種：沒問題、測試工具自己造成的、App 的問題。
- 是 App 的問題就再走一次確認，先查有沒有一樣的 issue；沒有就**每一個都發 issue**，馬上能修的也發（人：「找到問題要發issue」）：
  `node scripts/random-person.mjs --issue test-results/random/<seed> --step N --title "…" --say "…"`（標題是「[隨機測試]」，附照片和走法）。修的時候照一般 issue：補單元測試，修好關閉。
- 和真的手機不同：用的是電腦的 Chrome，沒有本機 AI；聲音是模仿 iPhone 的假聲音。

## 完整測試

平常就在背後跑，拿最新發出去的一版，不擋合併和發版；送商店審查的那一版要有它的結果（[RULES.md](RULES.md)「工作方式」第 6、12 條）。

`npm run test:release`（`scripts/release-test.mjs`，約 15 分鐘；`--desktop` 用電腦視窗）。照人用的方式走一遍整個網頁（人，2026-12-12：「Web 進去，做動作，離開，進到地圖，每一關都要表演、後面的瑜伽、離開」）：

1. 打開網頁（照 GitHub Pages 的樣子：打包檔、`public/shows`），像手機的大小和觸控，版本要是要測的那一版。
2. 只在 App 裡（`--attach`，見 `scripts/android-release-test.sh`）：等手機上的 AI 模型載入（從 App 資料夾裡的模型檔，不下載），說五句話給它，檢查做的事（「太快了我跟不上」→ 慢一點、「我累了想休息一下」→ 暫停、「好了我們繼續吧」→ 繼續、「我想從旁邊看教練」→ 看側面、「今天天氣真好」→ 只回話）；之後每一關都在模型載入的狀態下走。電腦 Chrome 用 CPU 畫圖、沒有 WebGPU，網頁的 AI 由 `node scripts/run-voice-ai-qa.mjs`（38 句，讀 `.cache/models/` 的模型檔）測。
2. 在瑜伽館按「開始帶練」，課程在跑（時間在走），再暫停。
3. 「離開瑜伽館」：從瑜伽館門口出來到地圖，上方是「進入瑜伽館」，沒有帶練條。
4. 每一關照順序：走到門口進去 → 整場表演放完，有它自己的聲音、教練被帶動、上方「回地圖」、沒有帶練條 → 接著的瑜伽課上到完（有帶練條）→ 結果（下一關 / 再一次）→ 離開：一半按上方「回地圖」（從這一關門口出來），一半按「下一關」（一定經過地圖）。
5. 「回瑜伽館」：從關卡出來，走到瑜伽館門口進去。
6. 關卡自己的自我測試（App 也跑同一個）。
7. 「基本檢查」四項（鏡頭、外型、動作、聲音：[RULES.md](RULES.md)「基本檢查」），每位教練都跑；只在手機大小那一次跑，`--no-basic` 先不跑，那次就不算整個測完。鏡頭要看完每一場表演，比前面的都久。
8. 全程：沒有例外、沒有失敗的下載；網頁每個場地只下載一個打包檔、沒有零散的素材檔（App 的檔案在手機裡，一個一個讀，不檢查打包）。

結果和每一步的畫面在 `test-results/release/<phone|desktop>/`。

## iPhone 實機穩定度

`ios/device-test.sh --camera-people`（約 4 分鐘，不走關卡）：不用真人站到鏡頭前，把畫出來的人（`tests/fixtures/camera/`：臉很近、半身、下犬式、兩個人）當成相機畫面，讓 App 照平常判斷。一個人不能被說成兩個人（#1797），兩個人要說得出來。模擬器用 `ios/test.sh --camera-people`。

`ios/device-test.sh --rounds 3`（加 `--no-build` 用已裝好的版本）：手機用 Wi-Fi 或 USB 連著 Mac、保持解鎖。App 自己跑完檢查後，照選單的 Tour 把每一關走 3 輪；每分鐘拿回紀錄。報告在 `test-results/ios-device/`：每輪一張圖、每關花幾分鐘、剩多少記憶體、這一輪新出現的錯誤。App 中途不見時，會抓 iOS 寫下的當機或記憶體回收紀錄（`JetsamEvent-*.ips`：哪個程序、多大）；沒有紀錄表示是被關掉。啟動會關掉手機上開著的 App。

測試時手機可以拿起來用（人 2026-12-25：「那个 iPhone 有时候就是要移动啊」「你本来就是要记录这些 event 啊」「这些都算正常的啊」）。紀錄和報告的 `events` 會寫下時間和事件：切到背景、回到前景（離開幾秒）、鎖屏、來電或別的 App 拿走聲音。在背景時 iOS 會讓整個 App 停住，這段時間不算進任何時限；回到前景就接著測，那一步因此沒過的會重做；課程在切走時會自己暫停，測試回來後替人按「繼續」。三種結果分開寫：

- `EVENT … background`：在背景，正常，不算失敗。
- `STUCK …`：在前景，主執行緒 30 秒沒回應，才是卡住，要修。紀錄附上它停在哪裡（堆疊）和聲音程式最後做的事；一直沒動就以 `FAIL` 結束（exit 1）。
- `NOT FINISHED`：在背景時被 iOS 或人關掉，或手機一小時連不上。不是 App 的錯，但也不算測過（exit 3），要再跑一次。

拔線、離開 Wi-Fi 只是 Mac 看不到，測試在手機上照走，連上後接著讀。紀錄一課可能好幾分鐘沒有新的一行，不表示卡住，看有沒有 `STUCK`。測試中不要用 lldb 接手機上的 App：接的時候 lldb 自己當掉，會把 App 一起關掉（2026-12-25 兩次）。
