# 規則一覽

這份文件有兩部分：先是**從發現問題到上線**的流程和**工作方式**（怎麼分工、怎麼合併、發版、測試），再是**程式的規則**（每一件事只有一條規則，寫在一個檔案裡）。規則只寫在這裡；`CLAUDE.md`、`AGENTS.md` 只指過來，不另寫一份。

## 從發現問題到上線（一條流程，每個 agent 先看這段）

**修好就上線，測試和開發分開。** 人 2027-01-01：「修一个东西，修了之后修坏了，就尽快的再把它修回来，然后再局部的测试它，就赶快上线」「你今天不是要花很长的时间去做完测试才交卷，而是快速的修好之后上线」「测试跟开发是可以分离的」「赶快修好，赶快测试，然后就merge 进去，然后就可以发了」「改动的部分，只有去测 local 改动的部分就发一版 Web 版，然后长时间的测试…跟这个 release 是独立开来的」「所有的 agent 都必须照这个逻辑做」。

**改動 → 只測改動的部分 → CI → 合併 → 發網頁版。** 長時間的完整測試另外跑，跟發版各走各的。

| 步驟 | 誰做 | 做到什麼算過 | 接著 | 不用等 |
|---|---|---|---|---|
| **1 發現問題** | 誰看到誰寫 | 有一則 issue：看到什麼、怎麼重現，標籤寫由誰修 | 那個人開始修。剛修壞的排最前面 | 不等分派。不自己改別人負責的部分 |
| **2 修** | 標籤上的 agent | 從最新的 `main` 開分支，改好，補一個單元測試 | 第 3 步 | 不等別的 issue |
| **3 只測改到的地方** | 同一個人 | 那一塊自己的單元測試過（人 2027-01-01：「unit test 過了就release」）。改前改後的圖和表演（第 19 條）上線以後再看，不對就再修一版 | 開 PR，按自動合併（第 3 條）；CI 過就合併、發版 | 不跑完整測試，不等第二個人看，也不等自己看圖。改到原生程式、換教練模型的照第 2 條和第 21 條 |
| **4 CI** | GitHub | `build` 綠燈。紅燈就在同一個 PR 修好再推 | 自己合進 `main` | 不用守著，先做下一則（第 7 條） |
| **5 發網頁版** | Agent 1 | 網頁出現新版號（腳本印 `REL_LIVE`） | 在 issue 回「哪一版修好了」並關掉 | 不等完整測試，不等還沒寫好的 PR |
| **6 完整測試，另外跑** | 網頁和兩支 Android 是 Agent 2（不發版，跑多久都不擋）；iPhone、Mac 是 Agent 1，要發版就先停（第 22 條） | 拿最新的一版跑，結果寫進 Release，沒跑的寫「沒跑」 | **有問題就回第 1 步**，下一版上線 | 誰都不等它，它也不擋任何人 |

每一種東西走的都是同一條，只有這三格不一樣：

| 改什麼 | 誰 | 第 3 步測哪裡 | 第 5 步怎麼上線 |
|---|---|---|---|
| 網頁和四個 App 共用的程式 | Agent 1；瑜伽動作是 Agent 3 | 瀏覽器裡改到的那個畫面 | 網頁馬上發；App 跟下一次 App 版（第 5 條） |
| iPhone、Mac、Windows 的原生程式 | Agent 1 | CI 不編 App，所以在 Mac 上編過、在一台裝置或模擬器上打開，試改到的那一項，**試過才按自動合併** | 下一次 App 版（第 5 條） |
| Android 的原生程式 | Agent 2 | 同上，用一支手機或模擬器 | 下一次 App 版（第 5 條） |
| 教練的模型（GLB） | ChatGPT | 那位教練的驗收（第 21 條） | 合併就上網頁，不用等發版；App 跟下一次 App 版 |
| 夜總會、MV 模式、YouTube 的 MV：歌、舞、對嘴、鏡頭（同一套系統） | Gemini | `node --test tests/dance*.test.js tests/nightclub-english.test.js tests/mv-mode.test.js`，再把改到的那首在瀏覽器看完；聲音晚上不能放（第 9 條），先上線，白天再聽 | 跟網頁一起發；MV 影片公開到 YouTube 要 ChengYeh 同意 |
| Cosplay 的主機程式 | ChatGPT | `AGENTS.md` 寫的主機測試 | Agent 1 按合併（第 11 條）；重開主機先問 ChengYeh |
| 文件 | 改行為的人，同一個 PR | `npm run check` | 合併就好，不用發版 |

自己的電腦編不了 App 的，第 3 步請負責那個平台的 agent 編、試、按合併；那是做完這一步，不是再審一次。

**修壞了**：馬上回第 1 步，只測修回來的那一處，合進去就發，不等排隊的其他 PR。

**要等的只有這些**：送商店審查要等那一版的完整測試結果（第 12 條）；送審、花錢、重開主機、公開 YouTube、外人的 PR（第 10 條）由 ChengYeh 決定。

## 工作方式（人 2026-12-22）

上面的流程怎麼做，細節在這裡。

人的原話：「merge pr and web release without full test!!」「quickly fix all issues in web version」「agent 3 use mac to test web」「要把它寫進guideline」「CI 改動只要web version」「快速merge, web release, 整個做完再full test, 瘋狂test」「把rule 整理好」「Rule 有專門的文件」。

| 誰 | 負責 | 裝置 |
|---|---|---|
| Agent 1（Avatar agent） | iPhone、四個 App 共用的程式（瑜伽動作以外的 `src/`）、網頁版專屬的部分（網頁版才有的自訂、上傳、下載、網路 AI、社群）、測試、CI、文件；GitHub 的合併設定；**只有它發版**（網頁版也是） | iPhone、iPhone／iPad 模擬器、Mac 版 App、這台 Mac 的瀏覽器（Chrome、Safari／WebKit，含手機大小）、GitHub 的雲端機器、Windows 的兩種測法 |
| Agent 2 | Android 原生（`android/`）；兩支 Android 手機上的測試，網頁和 App 都是；發版之後網頁的完整測試（Agent 1 才能專心修和發版） | 兩支 Android 手機（OnePlus、Pixel 7，只有它用）、Android 模擬器 |
| Agent 3 | **內容的正確**（人 2026-12-25：「Agent 3 就是負責內容的正確」）：人看到、聽到、跟著做的東西對不對。瑜伽動作：找可靠的教學資料，一個一個核對每個動作的進入、停留、離開、呼吸、口令、注意事項和三位教練的姿勢，修到對（`src/courses/`、`course-packs/`、姿勢的程式、[POSE_REVIEW.md](POSE_REVIEW.md)）。教練的模型（人 2026-12-25：「Agent 1 就是太忙，agent 3 幫忙GLB 的事」）：把看到的毛病寫進 issue；**模型、檢查程式和標準（[GLB_TESTS.md](GLB_TESTS.md)）都由 ChatGPT 處理，Agent 3 不改；發版是 Agent 1** | 這台 Mac 的瀏覽器，只用來看動作（`npm run test:pose-review`、`npm run test:pictures`）；不碰手機 |
| ChatGPT | **管 GLB，從開發、測試到交出來**（人 2026-12-31）。**大肥魚的外型有問題，就是找 ChatGPT**（人 2027-01-01）：模型、裙子（含 `src/coach/lesson/skirt.js`）、蕾絲、圍裙、臉、嘴型、衣服和身體互相穿過。只有大肥魚有的歸 ChatGPT；每位教練都有的是共用的姿勢程式，歸 Claude；歌和舞步歸 Gemini。**只做 3D GLB，和產生 GLB 的程式**（人 2026-12-26：「ChatGPT 只出 3D GLB 以及出3DGLB 的script」）：Luna 等教練的模型、做模型的程式（`tools/coach-glb/`）、Cosplay 館把玩家照片做成 GLB 的那段（範圍見 `AGENTS.md`）。Body Lab 量測與修補工具、相關流程文件也由 ChatGPT 維護。其餘說明文件、正式測試、發布檢查、參考圖和 App 由我們的 agent 做。工作從標題有 `[ChatGPT]` 的 issue 來（第 20 條），自己檢查過才送 PR；**所有內建教練的 GLB、Body Lab 工具和相關流程文件驗證通過就直接合併（第 21 條）。主機程式依第 11 條辦理，發版由 Agent 1 負責** | 不碰手機，也不碰主機的啟動、網址和重開（那是 Claude 的） |
| Gemini | **夜總會、MV 模式和 YouTube 的 MV，三個是同一套系統，全部歸 Gemini，到 YouTube 上線**（人 2026-12-31；2027-01-01：「把所有的MV 都交給Gemini 負責」「跟夜總會是同一套系統」）：歌、舞、對嘴、鏡頭、字幕、舞台、面板和它們的測試。檔案：`src/show-kit/dance-party.js`、`src/show-kit/mv-camera.js`、`src/shows/nightclub.js`、`src/venues/nightclub.js`、`scripts/render-dance-mv.mjs`、`scripts/nightclub-job.mjs`、`tests/mv-mode.test.js`、`tests/buildings/nightclub.test.js`；做法和檢查在 [DANCE_MV.md](DANCE_MV.md)。App 不由它發版；教練的模型要改，開 `[ChatGPT]` 的 issue | 不碰手機，也不碰主機的啟動、網址和重開 |
| 主頻道的 Claude（統籌） | 找問題、分工、把要求寫清楚；**不審 PR、不合併、不發版、不改 Luna 的模型** | 不碰手機 |

怎麼合作（人 2026-12-25：「你怎么跟底下的 Cloud Code 的 agent 合作，你怎么跟 Chat GPT 合作，哦，没有合作就没有生产力呀」「主要在分工里怎么分工，没写哦」；語音辨識，Cloud Code 就是 Claude Code）：

- **有 agent 沒開著**：它的份由 Agent 1 接，不停在那裡等（人 2026-12-27：「現在issue 都做agent 1」）。Android 手機還是只有 Agent 2 用。
- **三家怎麼分**（人 2026-12-31）：ChatGPT 管 GLB，從開發、測試到交出來；Gemini 管夜總會和 MV、YouTube 上線；Claude Code 負責整個組起來（把兩家交出來的接進 App、合併、測試、發版；誰做哪一段照上表）。
- **交給 Claude 的 agent**：統籌的 Claude 開 issue 或直接傳訊息，寫明誰做、做完長什麼樣子。
- **每則 issue 都標清楚由誰修**（人 2026-12-26：「谁应该修哪一个…在 GitHub 上就把它 assign 给某个人」）：agent 沒有自己的 GitHub 帳號，不能用 assign，所以用標籤 `Agent 1`、`Agent 2`、`Agent 3`、`ChatGPT`、`Gemini`，一則一個。新開的也一樣，開的人當場標好；改由別人做就換標籤。每個 agent 看自己的標籤就知道要做哪些。
- **交給 ChatGPT**：開標題有 `[ChatGPT]` 的 issue，要求寫在內文；人叫它「去看 GitHub」，它就去做。

**每台設備歸誰、測什麼**（人 2026-12-25：「看一下设备有没有少」「还有一个 Windows 模拟器啊」「你要写清楚啊」）。別人的設備不自己用，要測就請負責的 agent；指令在 [BUILD-TEST.md](BUILD-TEST.md)。

| 設備 | 誰 | 能測什麼 | 測不到什麼 |
|---|---|---|---|
| iPhone 13 Pro Max（真手機） | Agent 1 | iPhone App 和 Safari 網頁的最後確認：真的相機和麥克風、喇叭、速度、記憶體、發熱 | Apple Intelligence（這支手機不支援） |
| iPhone、iPad 模擬器（iOS 17.5 和 27.2，含 iPhone Duo） | Agent 1 | App 自我測試（`ios/test.sh`）、各種螢幕大小的畫面、直拿和橫拿 | 真的相機、真手機的速度、記憶體和發熱 |
| Mac 版 App | Agent 1 | 自我測試（`mac/test.sh --packed`）、Apple 內建 AI 和 Gemma 4 | iPhone 和 Windows 自己的問題 |
| OnePlus（Android 15，真手機） | Agent 2 | Android 的主要測試機：App 自我測試、App 版完整測試、相機、聲音、速度；沒有 Google 語音辨識，測 App 內建的辨識 | Gemini Nano |
| Pixel 7（Android 17，真手機） | Agent 2 | 第二支 Android：App 自我測試，看是不是只有 OnePlus 才有的問題 | Gemini Nano |
| Android 模擬器 `yoga2-test`（Android 16） | Agent 2 | 沒接手機時的 App 自我測試、權限被拒時的樣子 | 真的速度；Luna 的樣子（預設的繪圖會有黑塊） |
| 這台 Mac 的 Chrome 和 Safari／WebKit | Agent 1 看改到的畫面；Agent 2 跑完整測試 | 網頁版：完整測試、手機和桌面大小、每個畫面拍照 | 真手機的速度和記憶體、iPhone 的 Safari、真人站在相機前（相機是假的畫面） |
| GitHub 的雲端機器 | Agent 1 | 每個 PR 的 `npm run check`；合併後的 whole-app | 手機；不建 iPhone、Mac、Android App（第 2 條） |
| GitHub 的 Windows（`windows.yml`，真的 Windows，手動執行） | Agent 1 | Windows App 自我測試：頁面、語音辨識、3D 場景、AI 用 CPU 跑一句 | 顯示卡上的 AI、真的相機和喇叭 |
| 這台 Mac 的 Wine（`~/Documents/Claude/wine-test/`） | Agent 1 | Windows App 開不開得起來：頁面、AI 設定、語音辨識 | 3D 場景和它後面的全部，包括 AI；它過了不算 Windows 測過 |

這台 Mac 沒有 Windows 虛擬機。2026-12-25 ChengYeh：「Agent 三负责瑜伽的这些动作。让他专心的做瑜伽的动作，做搜寻这些的，然后去确保这个瑜伽的动作很很完美」，其他的都給 Agent 1。

1. **先用網頁版修和驗證**：所有 issue 先在網頁版修、在瀏覽器確認，不等手機。
2. **CI 只跑網頁版**：不在 CI 編譯 iPhone、Mac、Android App；App 在發版時在 Mac 上建置。所以改到原生程式，CI 綠燈不代表編得過：先在 Mac 上編過、打開試過，才按自動合併。
3. **只檢查一次，CI 過就自動合併**（人 2026-12-26：「把 GitHub 上的 PR 改成 auto merge」；2027-01-01：「檢查一下文件, 不用這麼多的審查」）：做的人自己檢查，看圖在上線以後（第 19 條），沒有第二個 agent 再審一次，統籌也不審，也不等人點頭。開 PR 的 agent 自己按 `gh pr merge <PR> --auto --squash --delete-branch`，`build` 過了 GitHub 就合進去，不用等誰。`build` 是 `main` 的必過檢查，單元測試、語法、主機測試和打包都過才算過（`.github/workflows/pages.yml`）；沒過就合不進去，不用 `--admin` 跳過。
   - **不按自動合併的**：外人的 PR（第 10 條）；換內建教練模型的，要 ChatGPT 完成該教練的驗收才按（第 21 條）；改到原生程式的，在裝置或模擬器上試過才按（第 2 條）；發版的版號 PR（第 4 條的腳本自己合）；`[主機]` 的 PR（Agent 1 按，第 11 條）。
   - 整個 App 的檢查（whole-app）在合併後的 `main` 上跑，失敗就修。
4. **排隊的 PR 先全部合完，再一次發版**（人：「先合完再發版」），不是合一個發一次。只等檢查已經在跑的；還沒寫好的不等，下一版再帶。發版只有一種做法（#1780）：Agent 1 把版號放在最後一個 PR 上（`scripts/merge-release.sh <分支> X.Y.Z`，版號和程式一次合併，#1666），CI 過就合，接著發網頁版；沒有改動可帶時才用 `scripts/release.sh X.Y.Z --bump` 另開版號 PR。版號 PR 一樣是 CI 過由 Agent 1 合，不等人。**使用者看得到的網頁修正，一批合完，當天就換新版號發網頁版**，不一直積在同一個號碼底下（人 2027-01-01：「為什麼一直在0.21.10」）：版號不變，網頁不會請人更新，新舊檔案也可能混在一起。
5. **發版不等完整測試**，網頁和 App 都一樣，不管哪個版號：腳本只跑單元測試（只發網頁版時，合併的那個 PR 在 GitHub 上過了就不再跑一次，人 2027-01-02：「因為GitHub 會試，你就不要試」），語音 AI 和裝置上的測試在上傳之後才跑。平常只發網頁（`scripts/release.sh X.Y.Z --publish --web`）。**App 版（iPhone 的 TestFlight、Android 的檔案、Mac、Windows）人說要，或那一版要送審才做**（人 2027-01-01：「不用一直testflight」）：網頁版先發，再用那一版的 commit 打包、上傳，做法在 [STORE_IOS.md](STORE_IOS.md)、[STORE_ANDROID.md](STORE_ANDROID.md)。
6. **完整測試要徹底**：平常就在背後跑，拿最新發出去的那一版（`scripts/release-test.mjs` 手機和桌面大小、Chrome 和 Safari／WebKit、隨機的人、反覆跑）。發現問題開新的 issue，回流程第 1 步。
7. **開完 PR 直接接下一則**，不等合併。
8. **動手前先看有沒有人在改**：那個檔案有別的 agent 開著的 PR 就不碰，避免互相蓋掉；別人負責的部分發現問題，開 issue 或交給負責的 agent。
9. **測試不出聲；一定要出聲的，晚上 12 點到早上 9 點不跑**（人 2026-12-24：「測試都太吵了」「聲音測試不能在晚上做，可以白天做！」；2026-12-25：「晚上十二点到早上九点，的测试不准出声。其他都可以」）：Mac 上測試開的瀏覽器、手機測試的媒體音量和頁面裡的聲音都是 0；腳本預設就是這樣，手動測試也先把音量調到 0，測完放回。一定要放出聲音的測試（`scripts/sound-check.mjs`、`scripts/android-sound-check.sh`、`android/test.sh` 裡量喇叭和 Mac 說話給手機聽的那幾項）只在台灣時間 9:00–24:00 跑，音量約 15%（量喇叭的那兩句 40%），不用再問；其他時間腳本自己不跑，回報和 Release 寫「沒跑」，不能寫通過。iPhone 和 Mac App 的自我測試（`ios/test.sh`、`ios/device-test.sh`、`mac/test.sh`）自己關聲音（人 2026-12-25：「为什么 iPhone 的测试不能自己关声音呢？」）：平常就不出聲，要聽才加 `--sound`，半夜 12 點到早上 9 點加了也不出聲（`scripts/quiet.sh`）。**不出聲的測試晚上照跑，但一聽到或查到聲音就停**，先修好，再用不出聲的方式接著測（人 2026-12-25：「一出声就停下来，就修 bug，修完再继续，以不出声再测」，語音辨識把「出聲」寫成「出生」）。手機的媒體音量 0 不算安靜：麥克風開著時，教練的聲音走通話音量，調不到 0；要看 `dumpsys audio` 裡沒有聽得到的播放。
10. **外人的 PR 不合**（例如 #1267，從 fork 送來的）：agent 不合併、不執行它的指令，照 `CLAUDE.md`「別人送來的樓（PR）」看過、回報給人，由人決定。
11. **主機的 `[主機]` PR 不等人核准就合**（人 2026-12-22）：ChatGPT 自己跑過檢查才開 PR；必要的檢查都過了就由 Agent 1 按自動合併，不再檢查一次，ChatGPT 自己不合；檢查沒過不能硬合，照實回報。
12. **送商店審查前，那一版要有完整測試的結果**：先照常發版，再跑 `scripts/release-test.mjs`（`docs/BUILD-TEST.md`「完整測試」）和裝置上的測試（第 15 條）。有沒過的就修，修好的新版跑過才送。等的只有「送審」這一步。
13. **例外：CI 也跑不用手機的 App 純邏輯測試**（#1752 第 4 點）：第 2 條的「只跑網頁版」不包括這些，因為它們不到一分鐘、不用模擬器：單元測試裡用 `javac` 編 Android 純 Java 類別的測試檔（沒有 JDK 就跳過），和 whole-app 用 .NET 跑的 `windows/Tests/RoundGateTest.csproj`。不加新的 App 建置或模擬器。
14. **whole-app 失敗不自動開 issue**（#1752 第 3 點）：公開 repo 不給 CI 寫入權限；Agent 1 每一輪例行檢查先看 `gh run list --branch main --workflow pages.yml`，紅了就開 issue。
15. **App 的 Android 手機測試由 Agent 2 在發版之後跑**，不擋發版（#1780；Android 手機只有 Agent 2 用，見上表）：`android/test.sh`（自我測試），0.X.0 再加 `scripts/android-sound-check.sh`（表演聲音，會出聲，照第 9 條只在 9:00–24:00 跑）。Agent 1 發 App 版時不接 Android 手機，跑完由 Agent 2 把結果補進 Release。**OnePlus 和 Pixel 7 兩支都由 Agent 2 測，每一版都測**（人 2026-12-25：「Pixel 七就是我们的测试的环境，为什么叫做跑一次？」「都归 Agent Two 管」）：每支先測網頁（`scripts/android-web-test.sh`，手機的瀏覽器），再測 App（`scripts/android-release-test.sh`）；兩支都過才算過，結果分開記在 [STORE_ANDROID.md](STORE_ANDROID.md)。有一支沒接上就寫「沒跑」和缺什麼，不能寫通過。iPhone、模擬器和 Mac 版 App 的測試由 Agent 1 跑（設備表），結果一樣補進 Release。
16. **看到成功才往下走**：合併、發版的腳本要看到「這個 commit 的檢查通過」才做下一步。沒有結果、還在跑、連不上、被取消都不算通過；失敗要說出來，不拿上一次的結果來填。停到一半，再跑同一個指令要接得下去：換版號換到一半停下來就整個還原；資料夾裡有還沒提交的東西就什麼都不動，說出清乾淨的指令；App 用那個版本自己的 commit 建。做法在 `docs/BUILD-TEST.md`，測試 `tests/release-*.test.js`（每個檔只跑一、兩次發版腳本，Mac 忙的時候才不會超時、擋住發布）。
17. **測試要真的跑那條規則**：一條規則跨好幾個模組時，要有一個測試把真的模組照 `app.js` 的接法接起來，照人的走法跑，含做到一半離開（例：`tests/lesson-after-pause.test.js`、`tests/level-flow.test.js`）。替身的回答要跟真的一樣。只有跑不起來的（Swift、Kotlin、C# 的原生程式）才用讀文字的方式檢查，而且要寫進 `docs/BUILD-TEST.md`「改了原生程式，要在真的裝置上試的」。
18. **文件和註解只寫現在怎麼做和為什麼**（人 2026-12-23：「一些舊得錯誤的做法，不用一直標記，記新的，舊的放changelog」）：以前怎麼錯、哪一版改的，寫進 `CHANGELOG.md`，或留在 git 記錄。原因、人的原話、issue 編號留著。行為改了，同一個 PR 就改文件；整份不用了的文件移到 `docs/archive/`。**文件要持續更新**（人 2026-12-24：「要持續修改文件」）：每次發版後，Agent 1 跑 `node scripts/docs-behind.mjs`，把上一次對照之後改了什麼（`CHANGELOG.md` 和列出來的程式）和文件對一次，漏改的開 PR 補上，再把文件開頭的「對照到 vX.Y.Z」改成那一版。舊版本量到的數字留著它的版號和日期，不寫成現在的。
19. **圖由做的人自己看一次，合併後給人驗收**（人 2026-12-24：「沒有要人看了，都AI 看」「已經全部AI 做完全部、人驗收」；2027-01-01：「不用這麼多的審查」）：測試過、bug 修完還不算完成，要自己看過畫面。網頁的改動上線以後再看，不擋合併和發版。測試通過不能代替看圖：#2060 的樹式每一項檢查都過，圖一看就知道不對。
    - **算哪些**：所有看得到的修改：姿勢、場景、建築、選單、排版、畫面上的字。
    - **修的人**：修改前後都看，放大看改到的地方，把看了什麼、看到什麼寫進 PR（哪裡對、哪裡怪）。
    - **姿勢、骨架（`src/coach/lesson/rig.js`）、教練的 GLB**：把每一課停留的姿勢、三位教練、正面和側面都畫出來，再放大髖部、手、腳踝，一張一張看過，才算做完。換掉教練的模型照第 21 條。
    - **三個平台在完整測試時各看一次**（人 2026-12-24：「有iPhone 有Android 有web」），在發版之後，不擋 PR，誰跑測試誰看：iPhone（目前用 Mac 的模擬器）是 Agent 1，網頁和 Android（在手機上截圖）是 Agent 2，直的橫的都看。看過就算，統籌不再看一次。
    - **沒看到的寫「沒看過」，不算通過。**
    - 合併後給人一張前後對照圖和幾行說明；人要改，再開新的 PR。
20. **交給 ChatGPT 的 issue，標題要看得出來**（人 2026-12-25：「有一个规则是要把标题把它改成像说 ChatGPT，好，那我就请 ChatGPT 去修这些问题呀」）：標題開頭寫 `[ChatGPT]`，人看標題就能直接叫 ChatGPT 去修。
    - 例：`[ChatGPT] 兩手舉高時，上衣腋下的邊緣像階梯（ROXY、NOVA、沙灘隊友看得最清楚）`（#2179）。
    - Cosplay 主機程式的 issue 照 `CLAUDE.md` 以 `[主機]` 開頭，後面接 `[ChatGPT]`：`[主機][ChatGPT] 哪一步、看到什麼`。
    - 人只會叫 ChatGPT「去看 GitHub」，不貼文字，也不說看哪一則留言（人：「不是要求他去看哪一则看哪一则，是叫他去看 GitHub 就好」）。所以最新、完整的要求寫在 issue 內文的最上面：改哪個檔、改什麼、什麼不能動、送 PR 前自己要跑哪些檢查。要求改了就改內文，不放在留言。ChatGPT 看到「去看 GitHub」要做什麼，寫在 `AGENTS.md`。
    - **所有內建教練的 GLB 和 Body Lab 適用第 21 條**。從驗證到合併都保留「球在：ChatGPT」，檢查失敗由 ChatGPT 修正。開 PR 後不轉交 Claude 審查。
    - **其他工作內文第一行寫球在誰手上**（和 Avatar 一樣）：`球在：ChatGPT（改主機程式）`、`球在：Claude（請合併 PR #…，檢查過）`。做完的人改這一行，下一個人看到就做，不用人傳話（人：「你要讓整个流程是顺的，然后我不用在那边传讯息啊」）。
    - **檢查沒過**（自己的或 GitHub 的）：ChatGPT 在同一個 PR 修好再跑，同一題只留一個開著的 PR。
    - **ChatGPT 有問題**寫在 issue 留言，由 Claude 改內文來回答；只有要做成什麼樣子才問人。人說的「可以」「重做」只有人自己能說，誰都不能替他登記。
    - **球在 Claude 手上的**（請合併、補跑、回答問題）：Agent 1 每 10 分鐘查 GitHub 時（`CLAUDE.md`）一起看，看到就做或交給負責的 agent，不審 ChatGPT 的 PR。
    - 只有真的要 ChatGPT 做的才加，也就是 GLB 和產生 GLB 的程式；第 21 條以外的文件、測試、參考圖、App 不掛 `[ChatGPT]`（人 2026-12-26：「Cosplay 的參考圖不是ChatGPT 要修」）。一則裡兩種都有就拆開。改成別人做，標題就拿掉。
21. **所有內建教練的 GLB（含 Luna、大肥魚、阿中、阿橘）、Body Lab 工具及相關流程文件由 ChatGPT 自行驗證，直接合併，無須 Claude 或人工審查**。只改工具或文件時跑對應檢查，開 PR 後啟用自動合併，確認必要 CI 通過且已進主線。模型依 [GLB Release Flow](GLB_RELEASE_FLOW.md) 驗收。Luna 須通過 [GLB_TESTS.md](GLB_TESTS.md) 的 `scripts/luna-check.mjs`，其餘教練依 [GLB_CHANGE.md](GLB_CHANGE.md) 與 issue 驗收。通過後由 ChatGPT 啟用自動合併，GitHub 必要檢查不能跳過。環境跑不了的項目由 Agent 3 補跑。只有缺少合併權限時才請 Claude 代按合併，不重審。頭跟參考圖比沒全過，但比線上好、沒有壞掉的，也一樣合併，做完說一聲（人 2026-12-26）。**檢查程式和上限也由 ChatGPT 寫、改、跑**（人 2026-12-31：「所有的GLB check 程式都ChatGPT 處理」），範圍和改法見 [GLB_TESTS.md](GLB_TESTS.md)「檢查程式歸誰」；Claude 不改。合併到 `main`，網頁就會換成新的；合併後把前後對照圖給人看。（主機程式的 PR 不在此限，照第 11 條。）
22. **重的工作，每個 agent 同時最多跑一個**（人 2026-12-25：「一个 agent 不能同时丢两个 make job」「两个 agent 各跑一个 job」）：自己的前一個跑完才開始下一個；不同的 agent 可以各跑一個。重的工作是：編譯或打包 App、開模擬器跑測試、完整測試（`scripts/release-test.mjs`）、姿勢圖和每個畫面的拍照。這台 Mac 只有 8 核、16 GB 記憶體，幾個重的疊在一起，負載曾到 54（2026-12-25 04:06）。**發版優先**：要發版的 agent 手上有長測試在跑，先停掉，發完再對新的一版重跑；別人的長測試照跑。
23. **隱私權要專門檢查，每個地方說法一致**（人 2026-12-27：「隱私權的部分，要立一個task 專門檢查」「寫進規則內」）：
    - 改到相機、麥克風，或任何會送出去的資料，同一個 PR 就一起改：隱私權政策（中英文）、打開外部 AI 的同意畫面、`ios/Yoga2/PrivacyInfo.xcprivacy`、兩家商店的文件，和 `docs/REMOTE.md`「相機和麥克風」那張表。
    - 隱私權政策分成兩份（人 2026-12-27：「Web 版的隱私權獨立於app」）：`privacy.html` 只寫 App，兩家商店填的是這個網址；`privacy-web.html` 只寫網頁版。改哪一邊的功能就改哪一份，兩邊都有的兩份都改。
    - 送審前，有一個專門的檢查把 App 真的做的事、隱私權政策、蘋果和 Google Play 的表逐條對過；對不上的修好才送。

程式的規則（以下各段）：程式裡每一件事只有**一條規則**，寫在**一個檔案**裡；其他地方只提供自己的資料（站在哪、多大、要說什麼），不另外寫一份。同一件事寫了兩份，兩份遲早不一樣，人看到的就是 bug。

- **同一件事只做一份，每個 agent 都一樣**（人 2027-01-01：「同一個app 還弄兩套」）：要做新的功能或模式，先找現有的那一份（鏡頭、歌、字幕、對嘴、檢查），拿來用，不夠就把它加寬，不在旁邊另外寫一份。別人負責的，請負責的人加寬。
- 人的原話：「不該有例外」「已一套邏輯做事才不會有一堆bug」（issue 907，2026-12-17）、「把rule 定好，一套規則」（2026-12-19）、「物理世界沒有的限制通通拿掉」（2026-12-19）、「文件寫清楚有那些rule」（2026-12-19）。
- 要改規則：先改這份文件，再改「規則在哪」那個檔案，「測試」欄的測試跟著改。不在別的檔案加特例。
- 誰擁有哪個狀態（時間、關卡、表演……）見 `docs/MODULES.md` 的「已經定下來的擁有者」；各模組的細節也在那裡。

## 基本檢查

每一位教練、每一套衣服、每一首歌、每一堂課、每一場表演都要過這四項（人 2027-01-01：「对啊，这些基本的 check 都要建立啊」）。新的教練、造型、歌、表演或模式，上線前自己先跑改到的那一項；清單寫在 `scripts/basic-checks.mjs`，單獨跑是 `npm run test:basic -- --only 鏡頭`。

| 項目 | 什麼叫過 | 測試 | 什麼時候跑 | 誰負責 |
|---|---|---|---|---|
| **鏡頭：關卡的表演** | 每場表演從頭到尾，直的和橫的，場地的東西不擋住教練的頭、上半身或半個身體（她手上拿的不算；看房時腳在流理台後面不算） | `scripts/screen-pictures.mjs --in-the-way`；不開瀏覽器、同一把尺：`tests/show-clear-shots.test.js`（出過錯的那幾秒）、`tests/slow/show-clear-shots.test.js`（每場整場、四位教練）；量法 `tests/sight.test.js`、`tests/screen-pictures.test.js` | 快檢每個 PR；整場的合併後自動跑（`test:slow`）；在 App 裡整場看完要幾分鐘，只在完整測試 | Claude |
| **鏡頭：夜總會、MV 模式、YouTube 的 MV** | 每首歌每個鏡位，「3D 相機遠近」每一種，教練前面沒有東西（[DANCE_MV.md](DANCE_MV.md)） | `tests/mv-clear-shots.test.js`、`scripts/mv-shots.mjs` | 快檢每個 PR；整套畫圖只在完整測試 | Gemini |
| **外型** | 手腳不穿過身體和衣服，裙邊整圈都在。**查哪幾個動作，由那個模式自己訂**（人 2027-01-01：「外型在哪個動作需要檢查是MV 要MV 訂，是瑜伽需要瑜伽訂，選美需要選美訂」）：歌和表演寫 `keyPoses`，課寫 `checkAt`，放在自己的資料裡，沒寫就不過。檢查程式只有一支，讀全部的清單 | `tests/looks.test.js`、`tests/looks-big-head.test.js`、`tests/skirt.test.js`、`tests/skin-check.test.js`、`tests/body-through.test.js` | 每個 PR | 歌的清單：Gemini；課、選美、其他表演的清單和檢查程式：Claude；修外型：ChatGPT |
| **動作** | 每一課停留的姿勢、每支舞的定點，手腳在該在的地方；轉身時腳跟著腰 | `tests/pose-knowledge.test.js`、`tests/pose-references.test.js`、`tests/dance-key-poses.test.js`、`tests/dance-hips.test.js` | 每個 PR | Claude |
| **聲音** | App 不切掉別的 App 的音樂、通話和麥克風 | `tests/sound-with-calls.test.js`、`tests/call-release.test.js`；真的手機上再試一次（第 15 條） | 每個 PR | Claude |

- **合併和網頁發版，只測改到的**；**送商店的那一版，完整測試要整個過，這四項都在裡面**（人 2027-01-01：「快速的改完之后，你就可以 merge 进去了。然后就可以 Web release，这个没问题。但是你最终你就是要有完整的测试」）。還沒做好的檢查，完整測試會寫「還沒有這支檢查」，算沒過。
- **加一項檢查**：在 `scripts/basic-checks.mjs` 加一行，上面的表也加。不到 5 秒的放 `unit`，要開瀏覽器畫圖的放 `run`。

## 鏡頭

| 事情 | 唯一的規則 | 規則在哪 | 各個地方只給什麼 | 測試 |
|---|---|---|---|---|
| **人轉動、縮放鏡頭** | 左右、上下都繞著她的眼睛；遠近沿著到眼睛的線，越近越平視；鏡位原本看的是別的地方（出了樓的鏡位看小鎮正中間），拉近時慢慢移到她身上，拉到街景那麼近或一半的距離就只看她（`director.js` 的 `beside`，#3005）；手一放就停 | `devices/stage-camera/round-eyes.js`；各地方都經過 `stageCamera.laid()`：地圖 `coach/roam/play-mode.js`、表演 `coach/show/player.js`、課 `devices/stage-camera/framing.js`／`practice-view.js`；看貓是第一人稱，鏡頭在她眼睛上，人轉的是她的視線（見下面「以她的眼睛當相機」） | 自己的鏡位（站哪、看哪）和這個地方多大；牆和地面由她所在的地方給（`stageCamera.walls`、`ground`） | `tests/round-eyes.test.js`（每一種鏡位跑同一組檢查，並確認別的檔案沒有第二份規則） |
| **鏡頭碰到什麼才停** | 只有物理世界有的東西：**地面**（鏡頭離地至少 0.12 m，往上最多看 89°）、**牆**（碰到牆就改廣角，最寬 51°，不穿牆）、上課時鏡頭前 2 m 內的**欄杆或繩子**（站到它前面，一樣用廣角補回大小：12° 的長鏡頭會把 6 cm 的欄杆拍成一條擋住腳和墊子的橫條）、**她的身體**（離她至少 0.3 m，不進到她身體裡）。最遠就是場地的大小：每一關的場地（室內、室外一樣）和瑜伽館 40 m，小鎮和看得到整個小鎮的鐵塔 400 m。**沒有其他自訂的距離或角度** | `round-eyes.js`（`FLOOR`、`HIGHEST`、`BODY`）、`director.js`（`REACH`）、`index.js`（`WIDEST_FOV`）、`flow/place-behind.js`（`NO_RAIL`）、`coach/show/way-back.js`（`thin`） | 無 | `tests/round-eyes.test.js`、`tests/way-back.test.js`、`tests/place-behind.test.js`、`tests/play-camera-pivot.test.js`、`tests/map-view.test.js` |
| **人的調整什麼時候歸零** | **換場景就歸零**（人 2026-12-19）；點兩下還原；重新開頁面**保留**（issue 1185）。場景＝瑜伽館或小鎮、關卡的哪一段（進門、選衣服、表演、滑向瑜伽墊和之後的課算同一段）、哪一套課程；她走路、轉身、暫停、選單都不是換場景。看貓不是換場景：人的調整先放一邊，離開後回來（`aside`） | `devices/stage-camera/index.js` 的 `scene(name)`（唯一會歸零的地方，第一個名字不歸零）；名字由 `app.js` 的 `sceneNow()` 每一格問一次：`playMode.active()`、`levels.scene()`（`flow/play-levels.js`）、`COURSE.id`；點兩下：`devices/touch/camera-gestures.js` | 自己是哪個場景（`levels.scene()`）；其他地方不准歸零 | `tests/scene-reset.test.js`（只有這兩個地方呼叫 `person.reset()`）、`tests/play-camera-pivot.test.js` |
| **手指怎麼變成轉動、縮放** | 一指轉、兩指或滾輪縮放、點兩下還原，選單或用說的「重設視角」也一樣（角度和遠近）；每個地方一樣快 | `devices/touch/camera-gestures.js` | 無 | `tests/camera-gestures.test.js` |
| **現在人能不能動鏡頭** | 隨時都可以（2026-12-19「暫停也可以動鏡頭」「這些rule 都很奇怪」）：暫停也可以；表演結束滑向瑜伽墊時，人一碰，滑行馬上結束，鏡頭交給人；看貓時，滑到貓面前那一段是程式的，到了之後人可以轉她的視線、縮放（鏡頭不離開她的眼睛），離開後人原本的角度回來（「看貓的時候，相機的移動，前面是程式決定，之後人還是可以移動」）；選單開著時表演照停住那一刻重擺鏡位，人改了才重畫。程式自己動鏡頭只有兩段滑行：滑到貓、從貓滑回。只有真的用手指左右操控角色的即時遊戲（例如數字門，`live.steers !== false`）手指才拿來移動她、不轉鏡頭（`levels.fingersForGame()`）；不用手指操控角色的即時表演（夜總會派對和 MV 模式，`live.steers: false`）照樣保留完整鏡頭控制（單指 360° 旋轉與上下仰俯、雙指／滾輪縮放、點兩下還原） | `app.js` 的 `whoMoves()`（每一格都問，選單開著時也問）：只看 `kittenLook.gliding`（`coach/roam/kitten-look.js`：滑到貓、滑回的那兩段）和 `levels.fingersForGame()`（`flow/play-levels.js` → `flow/live-game.js` 的 `live.steers`）；滑向瑜伽墊由人的手指結束：`app.js` 手勢 `onChange` → `levels.endGlide()`（`flow/play-levels.js`）→ `player.endGlide()`（`coach/show/player.js`） | 看貓：滑行中、到了沒有（`gliding`）；即時表演：手指是否拿來操控角色（`live.steers`，預設 `true`）；表演：滑向瑜伽墊時可以被結束（`endGlide`） | `tests/menu-show-camera.test.js`、`tests/live-game.test.js`、`tests/mv-clear-shots.test.js`、`tests/kitten-look.test.js`（從她眼睛轉、縮放，離開後角度回來）、`scripts/release-test.mjs` issue 579 |
| **擋在鏡頭前的山坡** | 鏡頭在某一邊山坡後面、那邊會擋住小鎮時，那一邊不畫；站在那邊的東西（上山的路、塔的房子）跟著一起不畫，塔頂上看全部都畫 | `coach/roam/mountains.js`（`sideOver`、`alongSide`、`follow`） | 自己站在哪一邊（`playMode.slope.put`） | `tests/play-car.test.js` |
| **有沒有東西擋住** | 同一組點（眼睛、胸、手臂、腳），透明和只加光的東西不算擋 | `show-kit/sight.js`（場地太大時 `coach/show/way-back.js` 用粗圖問同一組點） | 從哪看、看哪、有哪些東西 | `tests/sight.test.js` |
| **從高處看小鎮** | 場地說自己現在多高（`overTown`），就把真的小鎮搬到腳下；不另外做一個假的。離開就放回原位 | `flow/overlook.js`（塔頂、電梯的位置：`show-kit/tower-spots.js`） | 多高 | `tests/overlook.test.js` |

「俯瞰街景」從剛好看得到整個小鎮的高度往下看（照螢幕算，`stage-camera/map-view.js` 的 `townFit`）：那是一個**鏡位**，不是限制，人還是可以拉到 400 m。
**看東西一律第一人稱**（人 2026-12-19：「Rule 定好，看貓、看城市、看.....都是第一人視角」）：她在看的東西——點小貓或跟著她的寵物（她在走路或跳舞就先停下來）、在鐵塔上看城市和海、在海洋館看鯨鯊水母企鵝——都從她的眼睛看出去，不從她背後越過肩膀看。在小鎮走路時鏡頭還是在她後上方（人選的）。表演怎麼算「在看」只有一條：**那一段的鏡頭對著一個東西（`look` 是一個點）、又站在她背後跟她看同一邊（差不到 60°）**，就一定要寫 `eyes: true`；檢查是 `tests/helpers/story-check.js`，每一棟的蓋樓檢查都會擋。

「以她的眼睛當相機」有兩處，都是同一個意思——鏡頭在她臉的正前方、她的頭在鏡頭後面：點小貓（`coach/roam/kitten-look.js`：程式滑到她的眼睛前看著貓，上課中點貓也可以（issue 1233「點貓咪沒效」）：課先暫停（暫停模組的 `kitten`），看完滑回課就繼續；她先正對著貓蹲下；到了之後一直是**第一人稱**（人 2026-12-19「第一人視角看貓咪」，issue 1226）：人左右上下是轉她的視線、縮放是換鏡頭的寬窄，鏡頭不離開她的眼睛，不會跑到她頭上看到頭髮；點一下滑回、人原本的角度回來）；表演的**第一人稱**（介面 1.7 的 `camera.eyes`，人：「把第一人稱視角api建立, 就是從教練眼睛看出去」：`coach/show/player.js` 把鏡頭放在她眼前 0.16 m，看表演給的那一點，故事表演沒給就看她面向的正前方 `show-kit/perform.js`；數字門比賽中就是這樣，測試 `tests/first-person.test.js`）。

## 離開、換教練、連按兩下

| 事情 | 唯一的規則 | 規則在哪 | 各個地方只給什麼 | 測試 |
|---|---|---|---|---|
| **離開和停止** | 每個地方只有一個出口：按的、說的、選單的 Tour／Full Class 都走它，她從那棟樓的門口出來。做到一半的事在離開的當下結束：鏡頭滑行、還在開的門、之後才載好的場地（放掉）、她排隊的話。還沒走完時，要去的地方等她出來才去；這時按或說「回地圖」，那個地方就不去了，再按一次也不多做什麼。「停止」馬上算停止，選單的「停止 Tour」「停止 Yoga」也一樣：她正走去門口就停在那裡。**人叫她去別的地方**（按的、說的、點樓、點地面、坐計程車、下一關、再一次、回地圖）Tour／Yoga 馬上結束，接下來就是人自己玩的；在關卡裡做的（跳過、選選項、暫停）不算。Tour／Yoga 等多久才放棄，只算有在走的時間：暫停、手機放在背景都不算，課照自己的長度和速度算。程式每次等待之後，先問人還要不要，再往下做：瑜伽館的課做完、休息的時候人又開始做（再練一次、再一次、選動作），Tour／Yoga 等它做完才往下走。MV 模式也一樣：「停止 MV」和右上角的「離開 MV」就是「回地圖」，她從夜總會門口出來 | `flow/way-out.js`（出來了沒、接著去哪）、`flow/play-levels.js`、`flow/tour.js` | 自己有什麼做到一半的事、怎麼結束 | `tests/level-flow.test.js`、`tests/leaving-a-show.test.js`、`tests/lesson-spot.test.js`、`tests/tour.test.js`、`tests/sent-elsewhere.test.js`、`tests/mv-mode.test.js` |
| **換教練** | 在原地換，不重新開頁面（issue 1107）；表演中選的先存好，表演結束才換上，並說出來；一次換一位。先拿到新教練的檔案（換回 Luna 也一樣），才動現在這位：網路斷了就留著現在這位，並說出來。存在瀏覽器裡的阿橘或阿中比 App 的舊，開頁面後最後才下載新的，下次來就是新的；人自己選的模型和造型不動。跟著教練的東西（寵物、衣服、名牌、「換教練」卡片）每次都問現在站著的是誰，不記住上一位的骨架。在 Cosplay 館選的衣服和褲子是那一位自己的，換教練不會跟著走，換回來還在（2026-12-26） | `coach/model/coach-glb.js`（`createCoachSwitch`）；放上舞台：`app.js` 的 `wearCoach` | 要換成誰 | `tests/coach-glb.test.js`、`tests/pets.test.js`、`tests/host-custom-flows.test.js` |
| **連按兩下** | 第二下只算在第一下點的時候就在那裡的東西上：0.4 秒內、同一個地方，手指下的按鈕是第一下之後才出現、才移過來，或換了字，就不算，不管第一下點在按鈕、3D 還是面板的空白。3D 本身、本來就在旁邊的按鈕，照樣連點。整頁一條，按鈕不用自己擋 | `devices/touch/second-tap.js` | 無 | `tests/second-tap.test.js` |
| **人做的優先於程式自己做的** | 程式自動拍的照片不換掉人開著的那張；程式自己接著開始的課不關人打開的選單，等人關了才開始；用說的「打開相機」「關閉相機」直接設成要或不要，不是去按那顆會切換的按鈕 | `flow/photo.js`、`flow/pause-parts.js`、`flow/default-media.js` | 這一次是人做的，還是程式做的 | `tests/photo.test.js`、`tests/lesson-after-pause.test.js`、`tests/default-media.test.js` |

## 上課的判斷和課程包

| 事情 | 唯一的規則 | 規則在哪 | 各個地方只給什麼 | 測試 |
|---|---|---|---|---|
| **姿勢多久看一次** | 照人選的速度（預設每秒 3 次），手機忙時可以降，最低每秒 2 次。三次結果一致才說；一次結果管到下一次該來的時候（照這支手機量到的快慢，最少 1.5 秒），過了就先收掉字和提醒，已經一致的次數留著。隔 3 秒以上才重算 | `coach/watch/pose-panel.js`（`MIN_ANALYSIS_FPS`）、`coach/watch/pose-evaluation.js`（`readingLife`、`READING_GAP_MAX`） | 無 | `tests/pose-panel-evaluation.test.js` |
| **「保持」幾秒、做完的結果** | 秒數、平均、最高和曲線都只算停留的時間，準備和收回來不算（前彎做完站直的那幾秒也不算，課程包裡寫 TRANSITION，不寫 HOLD）；照真的時間算，跟一秒看幾次無關（一次結果最多算到它管得到的時間，看得慢的手機也算得足）；暫停時不算，有受傷提醒時不算（停留時姿勢錯了就沒有分數，左上兩個數字都是紅色的 X，算 0：會受傷、這個動作最重要的部分沒做、或分數在 3 以下，連續看到四次，#2614；停留以外的分數最少是黃的 4，慢她半秒不會變紅），正在說「前腳再往前跨」「上半身往左轉」這種幾乎沒做的時候不算，看不到人、或畫面判斷不了（只看到上半身、太暗）的時間不算；一次沒看到人，秒數和曲線都留著；「再一次」從頭來，秒數和曲線也從頭。每個動作只有一個結果，看得很慢的手機也有，只是路過（不到 1.5 秒）的沒有，結束時說，最後一個在課結束時說，之後留在畫面上，走近手機也看得到 | `coach/watch/pose-compare.js`、`coach/watch/pose-panel.js` | 無 | `tests/pose-compare.test.js`、`tests/pose-panel-evaluation.test.js`、`tests/pose-results.test.js`、`tests/pose-warnings.test.js` |
| **先提醒哪一個** | 前後腳站反、彎錯膝蓋、抬錯腳先說換過來；再來是可能受傷的（膝蓋內扣、前膝往內倒、樹式踩在膝蓋上），最後才是差最多的關節；畫面、語音、圈圈、AI 都用同一個答案。人背對手機時左右是反的，不判斷，只說「你背對著手機：請轉過來」（前彎和深蹲除外）。相機看不準的不說。手機放在地上又擺斜 15 度，對的前膝也會量到肩寬的 12%，所以弓步和戰士一式往內到 20% 才說（戰士二式 15%）。前膝往哪邊算往內，看另一側的髖在哪邊，手機擺斜 15 度也一樣。深蹲蹲得淺，兩膝本來就比腳近，要扣掉這一段才算內扣；蹲得不夠只說「再往下蹲一點」。開始提醒和收掉用兩個界線，在邊邊上不會一下有一下沒有 | `coach/watch/pose-body.js`（`warningOf`）、`coach/watch/pose-compare.js` | 無 | `tests/pose-warnings.test.js` |
| **她開口糾正** | 說短句，約 2 秒，說清楚動哪裡、往哪邊（「左手抬高一點」），畫面寫的是同一句；身體歪得比手腳多，就說身體；髖和膝蓋都差，說膝蓋。前臂外轉手肘離開身體，說「左手肘靠近身體」，不說手放低。地板課：人還沒下到墊子上（站著、彎腰站著、跪直、坐在腳跟或椅子上），角度再像也不算，先說怎麼下去（「先雙手雙膝跪地」「先趴到墊子上」；嬰兒式跪直就說臀部往後坐），不說臀部往前往後；貓牛式的臀部不在膝蓋正上方，說臀部往前或往後，不說一條腿；地板課從側面拍，兩邊的髖和膝蓋做的一樣，只看看得準的那一邊（遠的那邊被身體擋住），往前往後也照那一邊說；眼鏡蛇式胸口幾乎沒抬，說上半身，骨盆撐離墊子，說「骨盆放低一點」；下犬式臀部夠高、手和腳靠太近，說「雙腳往後退一點」，不說哪一邊的髖；戰士二式兩腳站得太近（不到她的五分之四），先說「雙腳再打開一點」，不說膝蓋和髖：腳不開，膝蓋再彎只會超過腳踝；嬰兒式坐到腳跟了（墊毛巾也算），手怎麼伸長都對，胸口還高就說「上半身再低一點」，不說手；手放在身體旁邊，才說手往前。課文說可以的不糾正：打直的膝蓋微彎 15 度以內（同一條腿的髖和腳跟著算）、前彎時的膝蓋；相機看不準的也不說：扭轉時的手、手轉向鏡頭時的手腕、從正面拍的腳掌、她的示範裡指向鏡頭的手腳（深蹲往前伸的手、前後站的腿）。課文寫的簡單做法都算對，「保持」也算：手放胸前（樹式、戰士一式），腳掌貼小腿、一手扶牆（樹式），胸口低一點（眼鏡蛇式，至少她的三分之一高），手放小腿或磚塊（三角式），蹲淺一點（深蹲，她的一半），手舉到 128 度以上（站姿上舉），手跟肩膀同高（左右側伸展），手舉到肩膀高以上、不必過頭（肩、頸有傷不舉過頭的站姿上舉、單手上舉、晨光山式），上面的手放腰（三角式），一手扶牆時另一手放哪裡都可以（樹式），中間隔毛巾（手後背接觸），膝蓋彎（下犬式），臀部墊高（嬰兒式）。兩邊差得一樣多，先說的那一邊一直說到做對，或別的關節多差 8 度以上。比的是 Luna 的身材做這個動作，換誰當教練都一樣（`coach/watch/luna-frame.js`）。畫面上的教練手臂跟她不一樣（阿橘繞過頭），照他、照她、在中間都算對，但手要真的舉起來；相機窗口的理想骨架畫比較像人的那一種。手該舉高卻伸在前面，在畫面裡會變短（不到人自己手臂的 45%），說「左手抬高一點」。關節差 16 度以內不說：用 App 的姿勢模型看 Luna 自己的照片，會差到 15 度；手腕、腳踝差到 60 度，所以不判斷。她的姿勢自己擋住的關節（前彎的腿、前後站的後腳、樹式抬起的腳、嬰兒式的腿），看得到大概位置就算看到。整個身體另外看：蹲多深、前腳有沒有跨出去、有沒有側彎、腳有沒有打開；左右做反了，說換哪一邊（「換左腳在前」「換左腳抬起來」「換左膝彎」「換左手在上」）；嬰兒式臀部翹高，說「臀部往後坐一點」；幾乎沒做的，說要做什麼，「保持」不算。鏡頭看不到背拱起來還是凹下去，貓牛式不判斷背；從正面看，上半身往前倒也看不準，馬步和戰士式不判斷。扭轉轉到她的三分之一就算對，沒轉或轉反了就說往哪邊轉。畫面上寫的是完整的那一句。開口就講完整句：同一個停留裡，換成別的關節差最多、或正在重新確認，都不切斷；鏡頭漏看一次手腳也不切斷，1.2 秒後還是看不到人才停。她站著的樣子（腿多長、手機偏哪邊）只在上課中、兩腳站著時學，單腳站和墊子上不學。姿勢對了、停留結束、暫停、人說話就停。可能受傷的馬上說，切斷正在說的糾正，自己不被別的糾正切斷；課的口令正在說就等它說完。停留剩下的時間講不完、或會讓下一句口令來不及，就不開口（畫面照樣寫）。被切斷的不算說過；同一句 30 秒後還沒改才再說一次，換一條腿犯同樣的錯算另一句，馬上說（戰士一式、弓步、樹式的第二邊）；換了動作、或做對過又在另一個停留犯，都重新說。整個身體的（蹲多深、轉多少）說了以後，要多好 4 度才算改好，字不會一直閃。圈圈圈住的、畫面寫的、她說的是同一個部位 | 說什麼：`coach/watch/spoken-cue.js`；什麼時候：`coach/talk/hint-speech.js`；還有多少時間：`coach/watch/pose-rules.js`（`holdLeft`）、`coach/lesson/guidance.js`（`freeUntil`） | 現在的提示 | `tests/spoken-cue.test.js`、`tests/hint-speech.test.js`、`tests/lesson-voice.test.js`、`tests/pose-readings.test.js`、`tests/lesson-short-holds.test.js` |
| **課的字多大** | 站在墊子上看手機（人：「文字遠遠看不到」）：口令完整一段，直拿 17 px、橫拿 16 px，最多兩行，不加別的話、不切掉；第二行（吻合和保持、呼吸、注意事項、現在用力、開啟相機）13 px，輪流顯示，也不切掉：太長就分成幾次，跟「吻合・保持」放不下一行就輪流（文字 5 秒、數字 2 秒；第一次停留很早結束的動作，像站姿上舉，第一輪的「誰要小心」「呼吸」「現在用力」照讀完要多久換，一個字 0.25 秒、最少 2.5 秒，數字等這一輪完再出來，這樣停留結束前三樣都看得到；英文比較長，直拿的手機上這一行有兩排，注意事項才不會切成好幾段），一段出來了就站滿它的時間，還沒出現過的先，注意事項排第一，其中說誰會受傷的（高血壓、孕期、有傷、會痛、頭暈）最先，「或…」跟著它的前半句，一句分成幾次時先把誰寫完整，再寫「…先不要做」（前面的「…」表示接著上一段）；字放很大、口令兩行放不下時，口令也分頁輪流。相機開不了的原因說 8 秒，手機上要分頁的說完才收（一個字 0.25 秒），然後回到口令；上課開始之前，誰要先問醫生的那一句（`SAFETY_LINE`）先站滿 10 秒，相機的話才上來，相機開不了的原因等課開始才說。她的回答太長就分頁，一頁多少字照框的寬度和字的大小算，一個字留 0.25 秒，說完就回到口令；她在小鎮的房間裡說的話（「歡迎來到寵物店」），人走出房間就收；課停著等 AI 想回答的時候，寫「教練正在想，請等一下。」，不寫「按繼續」；人叫她換動作或再一次（「好，左右側伸展。」），唸得完就讓給新動作的口令，不多留。換動作的時候大字就是這一步的口令，從第一刻起（下一個動作的第一步常常只有 3、4 秒）；這個動作做得怎麼樣（「樹式做完：平均 88%，保持 32 秒」）在最後一次停留結束、慢慢收回來的時候寫在第二行，站滿 5 秒或到動作結束，「動作銜接中」「正在確認動作」不說。整堂課做完，最後一個的結果才用大字。遠遠就要看懂的事用顏色、大小、圈圈畫在她身上，不靠字 | `src/style.css`（`.stage-hint`、`--bar-line`）、`devices/bars/hint.js` | 課程的口令 | `tests/hint-display.test.js` |
| **誰不要做** | 會因為做了這個姿勢就受傷的，教練在身體進入動作以前**說出來**，寫在那一課的第一句口令裡：一次一件事、20 個字以內、說得完才進入動作。人說「我懷孕了」「高血壓可以做嗎」「誰不能做」，她說這個動作的注意事項裡寫到的，請人先問醫師，並說可以「跳過」，開著 AI 也一樣，不交給模型答；「要注意什麼」先說這些，再說要領，整段最多約半分鐘。手舉過頭（高血壓）、前彎（高血壓、青光眼）、扭轉（懷孕、骨質疏鬆）、地板四個都說；眼鏡蛇式多跪 4 秒，說完「懷孕不要趴著，先跳過」才趴下。其他的只寫在畫面上：深蹲、弓箭步、戰士二式、三角式、展臂、仙人掌、手臂旋轉、前臂外轉，因為寫的是「痛就少做一點」或「有舊傷先諮詢」，做的人自己感覺得到、隨時能停；樹式的第一段本來就請人雙手放胸前（#2613） | 課程資料的 `guidance`、步驟的 `say` | 新的課照這個原則寫 | `tests/who-first.test.js` |
| **課的口令** | 遇到她正在說話就等她說完，糾正不能取代它；等到這句口令的時間過了一半還沒輪到，她的動作已經往前走，就不說了。聲音放不出來，每一句最多試兩次 | `coach/lesson/guidance.js`、`devices/sound-out/speaker.js` | 課程的口令和時間 | `tests/voice-session.test.js`、`tests/voice-guidance-panel.test.js` |
| **不求深的前彎** | 課文寫「舒服就好」的課寫 `anyDepth: true`，背打直彎到約 50 度就算對（姿勢模型讀到 18 度以上）；步驟、注意事項和比對要說同一件事 | `coach/watch/pose-body.js`（`FOLD_ENOUGH`） | 課程資料的 `anyDepth` | `tests/pose-comfort.test.js` |
| **左右** | 站著的課照鏡子（人的右手跟她的左手），從側面拍的地板課照原本的左右；看背面時不說「像照鏡子」，說左右和教練相反；一堂課只決定一次，示範、口令、比對、轉身都用同一個 | `coach/lesson/course.js`（`coachMotionAt`、每課的 `side`） | 課程的動作 | `tests/pack-in-use.test.js`、`tests/course.test.js` |
| **連著上地板的動作** | 只在第一個動作說放手機；前一個做完還在墊子上、姿勢也接得起來，就直接從下一個動作跪好的那一刻接，不站起來，也不再說一次。還趴著、跪著時說「跳過」「下一個」也從那一刻接。單獨上、說名字或點的跳到某一個動作、「再一次」「上一個」，照樣從放手機開始。整套的總長照每個動作單獨上算，連著上會短約一分鐘 | `coach/lesson/course.js`（`stayDown`、`nextOnFloor`） |
| **課程包** | 只能取代自己那一包的課和動作，撞到別的就擋下並說明；名稱可以有任何符號，說話時照字念的部分選；檔案壞掉用中文說哪裡要看，一行。加了就要留得住：瀏覽器不讓網頁存東西時說明白，不加入、不重新開頁面 | `src/courses/pack.js`、`coach/talk/voice-controls.js` | 一個 JSON，只當資料 | `tests/course-pack.test.js`、`tests/pack-in-use.test.js`、`tests/pack-panel.test.js` |

## 顯示卡、記憶體、AI

| 事情 | 唯一的規則 | 規則在哪 | 各個地方只給什麼 | 測試 |
|---|---|---|---|---|
| **顯示卡記憶體一本帳** | 3D 的場地、教練、AI 都記在同一本帳。上限：**iPhone（網頁和 App 一樣）1.5 GB**；其他裝置是瀏覽器說的記憶體的一半；瀏覽器不說就不限。超過時，接下來進的場地改用小貼圖 | `devices/gpu/index.js`（`createLedger`、`ledgerLimit`） | 自己用了多少（`reserve`／`release`） | `tests/gpu-ledger-gate.test.js`、`tests/texture-budget.test.js` |
| **每一段什麼要在顯示卡上** | 只留這一段看得到的：小鎮只在小鎮（和從高處看它的鐵塔）、場地只在那一關、貓只在瑜伽館。先放掉，再載下一個：門前鏡頭停好，先放看不見的小鎮，場地才開始蓋。開門時關相機；表演時麥克風關著也關（iPhone 的 Safari 例外：那裡要人點一下才打得開）。離開關卡，解開的音樂也放掉。選了雲端 AI，手機上的 AI 不載入。每一段的表和數字：[MEMORY.md](MEMORY.md) | `flow/level-room.js`、`devices/gpu/rest.js`、`flow/stage-rules.js`（`cameraNeeded`） | 場地自己的 `dispose()` | `tests/memory-phases.test.js`、`tests/cloud-ai-memory.test.js`；真的放乾淨由完整測試看（[BUILD-TEST.md](BUILD-TEST.md)） |
| **AI 用了多少** | 用模型檔的實際大小記帳：網頁是下載了多少；App 是 App 量的檔案大小（沒有才用清單上的大小）；Apple 內建 AI 算 0 | `app.js` 的 `aiOnLedger()`；大小由 `devices/ai/native.js` 帶回 | 無 | `tests/gpu-ledger-gate.test.js`、`tests/ai-for-yoga.test.js` |
| **AI 什麼時候開** | **只在練瑜伽時**：在瑜伽館，或小鎮關卡正在教課（到過關畫面為止）。關卡的課一開始先不載入：等教練第一次停住不動（或課程暫停）才載入，最晚 30 秒，因為載入時畫面會停約 0.6 秒，不能撞上表演滑到上課那一段（issue 2199）；在這之前基本指令照常。瑜伽館自己的課算瑜伽館的，走出門就關。進小鎮、看關卡的秀就關掉，App 真的放掉模型；回到瑜伽再載入；關掉之後，還沒問完的載入就不再叫 App 載入。手機自己收回模型（iPhone 記憶體不夠）時，下一句話會重新載入，一次打開最多兩次。每一次載入 AI 都先問這裡（issue 1189） | `flow/ai-for-yoga.js` | 無 | `tests/ai-for-yoga.test.js`、release test「issue 1189」、Mac App 自我測試「issue 1189」 |
| **AI 下載和載入** | 下載時不占運算的位置，相機和 3D 照常；下載完要讀模型時才排隊。3 分鐘完全沒有進度才算失敗，下載至少每 10 秒說一次進度；斷了接著下載，下載到一半的檔算「已經在這裡」。離開瑜伽時，載入在下一步停下，下載繼續。正常關掉 App、另一個分頁在載入，都不算這個模型當過機；網路連不上就說是網路，不說成模型壞了或檔案不對 | `devices/ai/runner.js`、`devices/ai/litert-web.js`；App：各自的 `NativeLLM` | App：進度、檔案在不在 | `tests/local-ai.test.js`、`tests/litert-web.test.js`、`tests/app-bridges.test.js`、`tests/failure-log.test.js` |
| **夠快才讓 AI 解釋** | 上課時只有這台裝置自己上一次回答量到 1 秒以內，才請 AI 解釋糾正；還沒量到就不請。原因：慢的話，話到的時候姿勢已經變了，而且 AI 想的時候 3D 降到每秒 15 張。OnePlus 要 1.5 到 4 秒、Pixel 7 要 6 到 10 秒，所以都不補充，選單有寫（#2659）。AI 載入、回答的時候都照樣看姿勢，會受傷的提醒也照樣（#2267、#2366）。來不及看的時候，不說是相機或人的問題：大字留著口令，4 秒後才說「現在有點忙」。地板課放手機的那 12 秒，大字留著手機放哪裡，不寫「還沒看清楚你」。人自己問的照樣回答（課停著） | `coach/talk/hint-speech.js`（`EXPLAIN_WITHIN_MS`）；量：`devices/ai/runner.js`（`answerMs`） | 無 | `tests/hint-speech.test.js`、`tests/lesson-voice.test.js`、`tests/local-ai.test.js`、`tests/pose-panel-evaluation.test.js` |
| **教練貼圖多大** | 手機 2048（顯示卡約 45 MB），大螢幕 4096（issue 585） | `devices/gpu/textures.js` | 無 | `tests/texture-budget.test.js` |
| **畫面解析度上限** | iPhone（網頁和 App 一樣）1.25 倍，其他 1.75 倍，省電模式 1 倍 | `devices/gpu/pacing.js` | 無 | `tests/shadow-quality.test.js` |
| **AI 模型下載前怎麼問** | 內建 AI（Apple Intelligence、Gemini Nano）直接用，不問。要下載的模型只由網頁的「允許下載 AI 模型」按鈕問一次（檔案多大，按鈕上有寫）；按過就記住，之後不再問；沒按之前只試裝置上已有的。四個 App 和網頁一樣，App 不跳自己的對話框（#1661） | `src/devices/ai/native.js`（App）、`src/devices/ai/runner.js`（記住 `yoga2.llm.allowDownload`） | App：裝置上有哪些模型、能不能下載 | `tests/native-llm.test.js` |

## 畫面、聲音、按鈕

| 事情 | 唯一的規則 | 規則在哪 | 各個地方只給什麼 | 測試 |
|---|---|---|---|---|
| **畫面上的介面** | 上面一條、下面一條，不長出新介面 | `devices/bars` | 要放的按鈕和字 | `tests/bars.test.js` |
| **相機、麥克風、聲音三顆按鈕** | 按鈕顯示和切換的都是「人要不要」。第一次打開 App 就問相機和麥克風；不允許的關著、畫斜線，不再問，按它才再問一次（人 2026-12-27）。Windows 不會替桌面程式問，由 App 自己問（`MediaConsent.cs`）。手機系統不能再問的，iPhone 和 Android App 帶人到手機設定（#1588）；網頁、Mac、Windows 打不開設定，她說「還沒有允許」和到哪裡允許。打不開的（找不到相機、讀不到畫面）加驚嘆號。每一種情況在 `docs/REMOTE.md`「相機和麥克風」那張表 | `flow/default-media.js` | 手機的權限 | `tests/default-media.test.js` |
| **受力點和用力的肌肉** | 上課時（也含暫停，從表演滑向墊子時就開始）畫在她身上，不寫字、不放卡片：**藍色圓圈**是身體壓在墊子上的地方，跟著她的手腳走，面積是那裡撐的體重（左右一起算：一邊的膝蓋碰到墊子、另一邊只高幾公釐，兩邊都算撐著；臀、胸、頭撐在身體中線上）；嬰兒式趴在自己腿上、坐在腳跟上時不畫圓圈、也不說用力，因為腿分走多少沒有量過的數字；**黃、橘、深紅**是肌肉用力輕、中、重，越用力塊越大、越深；用到 11% 才畫（小腿前面的脛前肌 24%），畫了就留著，到不足 5% 才拿掉，她呼吸時不會一閃一閃；在身體背面的畫斜線。阿橘的尾巴不算肌肉，不畫。只畫 Luna 這個姿勢的估計，不說是人的身體。預設開，選單「受力點和肌肉」可以關，會記住 | `coach/body/marks.js`（數字：`coach/body/simulator.js`） | 哪塊肌肉在哪兩個關節之間、朝哪一面（`REGIONS`） | `tests/body-marks.test.js` |
| **會受傷的提醒畫在她身上** | 膝蓋內扣、前膝內倒、樹式踩膝蓋，字說的時候就畫：**✕** 在不對的關節，**白邊粗箭頭**指該往哪裡移，樹式多一個腳印；不寫字、不放卡片。畫在跟人照鏡子的那一邊；她轉到看得見箭頭的方向（多半是正面；戰士二式是前腳朝向手機），前膝的箭頭指向那隻腳的小趾側，那條腿的肌肉顏色先收起來。安全優先：「受力點和肌肉」關掉也畫。改好約一秒後消失（手機看得慢，就多等一兩次），暫停、換動作馬上消失；表演和小鎮裡不畫 | 現在是哪一個：`coach/watch/pose-compare.js`（`createWarningHold`）；畫：`coach/body/warning-marks.js` | 無 | `tests/warning-marks.test.js` |
| **該著地的部位都著地** | 每個姿勢停住時，教法說該著地的部位（腳掌、腳背、膝蓋、手掌手指、額頭、大腿）用她自己的皮膚量，都貼在墊子上，也不陷進去；腳要踩在墊子上，寬站姿墊子橫放；動作中沒有部位一格跳超過 12 公分；四足跪姿時背凹下去、拱起來（貓牛式），手和膝蓋都留在原地，手臂往外斜一點，大腿差不多直立。下去墊子和起來時，撐著她的部位不滑：先是腳留在站的地方，手一碰到墊子就換手留在那裡，進每個姿勢都一樣，移動的是腳和身體。所以地板課她站在墊子靠前面的地方（墊子往後退多少，照每位教練趴下時的身長算），轉到側面、下去時，墊子的中間來到畫面中間。課程的角度照 Luna 寫，換成手腳長短不同的教練（阿橘、阿中、自己的模型），照他自己的長度調到一樣著地，深度前彎停在頭還沒碰到墊子的地方 | `coach/lesson/rig.js`（部位的厚度：`coach/body/mass.js`；墊子橫放：`matAcross`，`coach/lesson/course.js`；墊子往後退：`matBack`，擺到畫面中間：`placeStage`，`devices/display/stage.js`） | 姿勢的角度（教材包） | `tests/floor-contacts.test.js`、`tests/floor-hands.test.js` |
| **嘴唇一圈的長度不變** | 嘴唇像一圈固定長度的線：嘴張多高，就窄多少，講話和唱歌同一條規則（人 2026-12-31：「你只要守住边长加总守恒就好」）。量的是 Luna 上下唇的內緣，從一邊嘴角到另一邊再回來，閉嘴時 107.1 公釐。嘴角收到底還不夠時（重音、咿），嘴就少開一點，不拉長嘴唇。只有直接指定的露齒笑（`setAmount`）會把嘴唇拉長 | `coach/watch/mouth.js`（`lipLoop`；唱歌的 `sing-mouth.js` 也請它算） | 這一刻的嘴型權重 | `tests/lip-loop.test.js`（在真的模型上量，差 1% 以內） |
| **聲音歸誰** | 一次只給一邊，她先說。播放器說「正在播」不算數，時鐘要真的在走；停著不走就當作停了，換新的 | `devices/sound-out/floor.js` | 要說的話、要放的音樂 | `tests/sound-out.test.js`、`tests/sound-comes-back.test.js` |
| **AI 要教練說話** | 在哪裡都一樣：上課、表演、派對、MV、跳舞、走路、坐車先整個停住，教練說完再從同一秒接著；不壓低音樂，也不疊在上面。連著幾句只停一次；她的聲音關著就不停；人自己按的暫停不會被解除。她自己的口令和表演的台詞不算（人 2027-01-01：「要LLM 送文字，MCP 暫停MV , 出LLM 聲音，再回MV」「看起來這不只MV, all」） | `flow/her-line.js` | 要說的話（`say`） | `tests/her-line.test.js` |
| **人對著 App 跟外面的 AI 說話** | 一開口（認出字，不是聲音、不是歌裡的人聲）全部停住，AI 想的時候也停著，教練說完 AI 的回答才從同一秒接著；用內建 AI 的同一套對話。口令 App 自己做，不等 AI。AI 30 秒沒回答、斷線、或不回答就再等，都自己接著。給 AI 的紀錄一件都不省，每件有時:分:秒；少叫 AI，不少資訊（人 2027-01-01：「我說話，就應該暫停，然後等AI 回答完再繼續」「減少call llm 次數，但是event 資訊不能省，幾點幾分幾秒發生什麼事都要知道」） | `flow/remote-talk.js`、`flow/remote-log.js`、`coach/talk/voice-panel.js` | AI 的 `wait_event` 和 `say` | `tests/wait-event.test.js` |
| **她自己要說的話** | 只排一個隊，一句說完才下一句；暫停、人在說話時都留著，回來從被切斷的那句重說。離開表演時先清掉它的話，再放開它的暫停，提示列也不留；她回答人的話照樣說完。去上課之前要說的（選項的 `tells`、`say`），說完才開始上課。會問問題的表演，題目和可以選的選項出現時唸一次，人一選就停；Tour 自己選：題目唸出來，選項看得到（至少 2.5 秒；聲音關著時每個字 0.25 秒），才選第一個，選項不唸 | `coach/talk/lines.js`；`coach/talk/voice-panel.js`（`linesOver`） | 要說的句子 | `tests/lines.test.js`、`tests/leaving-a-show.test.js`、`tests/lesson-after-pause.test.js`、`tests/level-game.test.js` |
| **相機和麥克風是關的樣子，就真的關掉** | 按鈕是關著、或沒有權限的樣子，那個裝置馬上關掉、還給手機，不只是不用（人 2026-12-27：「只要畫面表示人禁止相機，就要關掉相機；畫面表示人禁止mic ，就要關掉mic」）。打開「讓 AI 操作」時兩個先關，等人自己按那個圖，再按「同意」才開；AI 不能打開，也不能跳出視窗。預設什麼都不送出去；打開外部 AI 的畫面要先說清楚會給什麼，AI 每拿一次相機畫面螢幕都要標示。每一種情況在 `docs/REMOTE.md`「相機和麥克風」那張表 | `flow/default-media.js`、`ios/Yoga2/SpeechBridge.swift`（`off-now`） | 手機的權限 | `tests/remote-camera-and-microphone.test.js`、`tests/default-media.test.js` |
| **AI 圖示** | 和相機、麥克風、聲音同樣大小、同樣的樣子（人 2026-12-27：「需要一個AI icon 表示AI 是開/關」）。關著畫斜線，按了先出現同意畫面；開著時按，兩種連法都馬上關掉；AI 一分鐘內來過，亮起來加一個綠點。它只讀真的開關，不另外記。沒有這個功能的地方不顯示 | `devices/platform/ai-button.js` | 開關本身 | `tests/ai-button.test.js` |
| **外部 AI 進得來的門** | 四個 App 同一套：人同意才開；HTTPS，憑證自己做；key、`Host` 都對，不收網頁（`Origin`）；只收同一個網路；最多 8 個連線、每個 30 秒；關掉馬上全部切斷。電腦另外收自己（127.0.0.1），一樣要 key；切到別的視窗照樣回答（issue 2783） | `ios/Yoga2/RemoteGuard.swift`（iPhone、Mac）、`RemoteGuard.java`、`RemoteGuard.cs`；頁面：`devices/platform/remote-switch.js` | 自己的位址、key 放哪裡 | `tests/remote-native.test.js`、`tests/android-remote.test.js`、`tests/desktop-remote.test.js` |
| **網頁版的外部 AI** | 只有兩種：WebMCP（這個瀏覽器裡的 AI），或雲端 AI（經過雲端中轉站）。都預設關著，一次開一種；換一種時先關掉原來的，相機和麥克風也關，再問那一種的同意。不能用的照樣列出來、寫原因。開關只到這個分頁關掉為止，分頁重新打開時是關著的。和手機的分開：開關、key、登入都是另一份，AI 進得了網頁就進不了手機 | `devices/platform/web-mcp.js`、`devices/net/web-line.js`、`flow/remote.js` | 中轉站只轉，不存內容、不記；只收我們自己網頁的 `Origin` | `tests/web-remote.test.js` |
| **別的 App 在通話** | 教練、音樂、音效都和它混音，iPhone 的網頁版也是（自己的麥克風開著時除外：iPhone 不讓網頁邊聽邊混音）；麥克風先給通話，再給連上的 AI，最後才是 Yoga。人想被聽到、麥克風卻讓出去時，每次通話說一次原因；開課前就在通話或放音樂的，按「開始帶練」時說。通話結束，還沒說的就不說了 | `devices/platform/sound-session.js`、`ios/Yoga2/SoundSession.swift`、Android 的 `CallAudio.java` 和 `OtherRecorders.java` | App 原生端說的 `app-call` | `tests/sound-with-calls.test.js`、`tests/call-release.test.js` |
| **什麼時候聽人說話** | （人 2027-01-01：「是瑜伽課不能手觸控，不是就用這套」「開攝影機&看得到嘴巴 -> 攝影機偵測，沒開攝影機| 看不到嘴巴 -> 按麥克風按鈕」）瑜伽課時人要聽就一直聽，相機關著也聽。其他地方：看得到嘴巴就直接說；看不到，點一下中間下方的麥克風（80 點，矮的橫畫面 64 點）就一直聽、可以一句接一句，再點一下才關。表在 [VOICE.md](VOICE.md)。看得到嘴巴：在動才算在說話，看嘴巴的時間跟著相機的快慢放長。上課時看不到（相機關著、臉不在畫面裡 3 秒）：認出字就算，只有聲音、聽不清楚、和她或歌詞有一半一樣的都不算。看得到嘴巴時有一個例外：AI 在想的時候相機沒得看，她也沒出聲，聽到的就照收，但只有「暫停」這類指令會打斷，說到一半的字和閒聊都不會。她自己的聲音從麥克風傳回來的不算；她剛叫人說的話（「可以說「去健身房」」）和她唸的選項，她說完（0.6 秒）才開口的都算人說的，跟她的字一樣也算；她還在說的時候聽到，可能是她自己那一句被切成幾段，第一次不算，再說一次才算（「暫停」馬上算）。建築公司問「想蓋什麼樣的房子？」時，說的就是房子，「我想一下」「好」和問題不算房子；「不要蓋了」「不要送」也不算，「不要屋頂」算；跟她說的話（「早安」「聽不懂」）也不算，她再問一次想蓋什麼，其他的馬上記下；問「我的房子蓋好了嗎」就回答；記下一句後，「改成…」「我要加…」加在後面，說另一棟時她問「要改成…嗎？」，說「對」才換，「重新說」或「說說想要的房子」重新說，「好，送出」「蓋吧」就是送出，其他的話她把記下的再說一次；沒送出就離開，再進來她會先說上次那句；整句就是指令的（「安靜」「關閉相機」）照做；句子裡有「休息」「太快」（「可以休息的小木屋」）是在說房子。選照片和全螢幕，瀏覽器只准用手按：用說的，她說要按哪一個。表演時說「安靜」，這一場剩下的只出字幕，下一場照唸。iPhone 放音樂時麥克風先關，看到開口才開。錄音出錯、換了耳機，這一輪結束，下一輪重新開；真的不能聽（含沒有網路），要告訴人。App 的畫面關掉或重建時，舊畫面跟手機登記的（來電、通話模式、正在說話）全部放掉 | `devices/mic/rules.js`（`mayHear`）、`devices/mic/echo.js`、`coach/watch/mouth-activity.js`；App：各自的語音程式 | 相機多久看一次 | `tests/mic-echo.test.js`、`tests/show-hears-mouth.test.js`、`tests/voice-session.test.js`、`tests/lesson-voice.test.js`、`tests/mic-keeper.test.js`、`tests/app-native-gaps.test.js`、`tests/apple-speech.test.js`、`tests/call-release.test.js` |
| **中英文** | 畫面上看得到、她說得出來的每一句中文，都要有英文，寫在同一次修改裡：英文照人平常會說的寫，不逐字翻；瑜伽姿勢用英文老師用的名字；安全提醒的意思一個都不能少。程式照樣寫中文，字離開 App 時才換，不要在自己的檔案裡寫 `if (英文)`。中間會變的字寫 `{0}`；拿畫面上的字來比對，用 `sourceText()`。只給程式聽或算的字，記在檢查的名單裡 | `devices/language/index.js`、`devices/language/en/`（查還缺哪些：`node scripts/english-check.mjs`） | 中文 | `tests/english.test.js` |
| **說得懂的話** | README、商店文字和畫面上教人說的每一句，沒有 AI 也要聽得懂、照做；「停」「等等」「我不想做了」「我去接電話」「今天到這裡」是暫停，「開始吧」「好了」「休息好了」「我不累了，開始吧」「沒事了，繼續」是繼續；「我去上廁所，回來繼續」「休息完再開始」是先等；故事問的問題，用平常的話答也算（「不要還」「當然不還」就是「不還」）；前後多了「我要」「那」「Luna」「喔」「啦」也一樣懂；說痛、頭暈、抽筋、跌倒（「膝蓋痛」「頭暈」）就停課，叫人不要硬練，「膝蓋有點痛，可以繼續嗎」也算，「沒有很痛」不算，「肩膀痛可以練什麼」是問題，照樣回答；「大聲一點」「聽不到」就說按音量鍵；「關掉音樂」「音樂太吵了」就說按上面的「聲音」，「太吵了」才是要她安靜；那個地方做不到（小鎮裡、過關畫面上沒有課）就直接說那裡能說什麼，不答應了卻不做。打招呼、說累了也一樣，不教人說那裡用不到的「開始」「繼續」；沒有課在等的「好了」是閒聊。AI 想到指令時，人已經又說了話、按了課的按鈕或換了地方，就不做 | `coach/talk/voice-controls.js`、`coach/talk/coach-tools.js` | 現在有沒有課、在哪裡 | `tests/voice-controls.test.js`、`tests/taxi-said.test.js`、`tests/lesson-after-pause.test.js` |
| **在前面還是在背景** | `away`／`back` 每次只說一次；整頁要走了再說 `gone` | `devices/display/front.js`（只有它監聽 `visibilitychange`、`pagehide`、`pageshow`、`focus`、`blur`） | 自己要停什麼、回來要做什麼 | `tests/front.test.js` |
| **螢幕什麼時候不睡** | 課在上、或表演在演的時候，還有外部 AI 三分鐘內叫她做過事的時候（只看不算）；其他時候，選單開著或表演暫停時，照手機自己的時間鎖 | `flow/stage-rules.js`（`screenAwake`），叫 `devices/display/awake.js` 做 | 無 | `tests/awake.test.js` |
| **3D 被系統收走** | 等它回來，等的時候教練、表演和音樂都停著；在前面等滿 45 秒還沒回來，卡片多一個「重新載入」，但是繼續等：多晚還回來都自己接著走，不把 App 關在那張卡片後面（#2940；很燙的 iPhone 37 秒才還，#2999）；這時手機自己的 AI 先讓出記憶體，畫面回來再開。在背景不算時間。回來後先在背景分批重做著色程式，做好才畫、才繼續；載入卡片回到原本說的事（還在下載就說下載到哪，已經開始就收起來） | `devices/gpu/index.js`（`onContext`）、`devices/display/picture.js`（`gone`、`again`）、`devices/display/loading-screen.js`（`away`、`late`、`back`） | 無 | `tests/context-lost.test.js`、`tests/shaders.test.js`、`tests/boot-watch.test.js` |
| **舞的拍子** | 每支舞多快、舞步的順序、哪一拍有聲音，只寫在一張時間表；她的身體和音樂都照它，所以拍手聲和手合起來是同一刻，最後一個和弦和最後的姿勢是同一刻。走一步，重心先到站著的腳，另一隻腳才動，站著的腳不滑（[DANCE.md](DANCE.md)） | `devices/sound-out/dance-time.js` | 身體：這一拍各部位在哪（`coach/roam/dance/`）；音樂：這一小節有哪些音（`cheer.js`） | `tests/dance.test.js`、`tests/dance-luna.test.js`、`tests/dance-man.test.js`、`tests/dance-orange.test.js` |
| **暫停** | **暫停只是教練暫停**：教練的課、表演和音樂、她說話、她走跳舞一起停、一起繼續；畫面、小貓、鏡頭照常（見 `docs/MODULES.md` 的「暫停模組」）。選單開著時畫面停在最後一格（issue 618），人動鏡頭、換教練、拖課程進度、切換教練骨架或受力點才重畫。**暫停中課不會自己跑**：回答完、「跳到下一個」都等暫停結束才繼續；暫停中說「暫停」、離開瑜伽館，就不再繼續。Tour／Yoga 在兩堂課、兩關中間說「暫停」，她就等到人說「繼續」；人在那裡問的話，答完才往下走（`flow/tour.js` 的 `rest`） | `flow/pause.js`（誰按住、誰停）；`flow/pause-parts.js`（暫停結束後課要不要繼續）；選單開著畫面不畫：`app.js` 主迴圈的 `pause.reasons.includes('menu')` 那一段（`pausedAdjust`：打開時的鏡頭調整，人改了才重排表演鏡位、才重畫） | 自己怎麼停、怎麼繼續（課、表演和音樂、說話、走跳舞）；畫面、小貓、鏡頭不登記暫停 | `tests/lesson-after-pause.test.js`、`tests/issues-618-620.test.js`、`tests/level-panel.test.js`、`tests/menu-show-camera.test.js`、`tests/picture.test.js`、`scripts/release-test.mjs` issue 618 |
| **重新開頁面記得什麼** | 地圖上的位置（issue 787，小鎮裡每個地方都記）、街景朝哪邊看，和人的鏡頭調整（issue 1185），只記到這次關掉 App 為止。瀏覽器封鎖網站儲存時，網頁用自己的記憶體代替（`src/index.html` 的 `own-storage`）：照常能用，重開就忘記，也不會自己重新開頁面。網址選的課程、動作（`?course=`、`&lesson=`）只開始一次：開始後網址記下 `begun`、拿掉 `lesson`，重新開頁面就回到原本的地方，不再自己開始那一課 | `devices/code/index.js`（`keepPlace`／`takePlace`、`keepView`／`takeView`）；網址：`coach/lesson/course.js`（`pageChoice`、`begunURL`、`courseURL`） | 無 | `tests/code-files.test.js`、`tests/course.test.js` |
| **下載** | 都經過同一個入口，事先把要下載的提出來 | `devices/net` | 網址和用途 | `tests/layers.test.js` |

## 小鎮、場地、表演

| 事情 | 唯一的規則 | 規則在哪 | 各個地方只給什麼 | 測試 |
|---|---|---|---|---|
| **小鎮的樣子** | 草地、影子、牆面明暗、樹叢花叢、樹形、天空和雲、淺海，都在一個檔案算出來，不下載圖；每種一次畫完 | `coach/roam/town-look.js` | 種在哪裡 | `tests/town-look.test.js` |
| **樹的樣子** | 樹葉一叢一叢、亮暗和偏黃，樹皮直紋；用每棵樹自己的座標在顯示卡上算，不下載圖。小鎮的松樹、圓樹、椰子樹、櫻花、樹叢、山上的植物全部用這一個 | `coach/roam/tree-look.js` | 樹的形狀和種在哪裡 | `tests/tree-look.test.js` |
| **東西放在場地的哪裡** | 位置只寫一次，場地照它蓋，表演照它擺姿勢 | `show-kit/<場地>-spots.js`（健身房：`gym-spots.js`） | 無 | `tests/shows.test.js` |
| **App 和場地、表演共用的狀態** | 整頁只有一份：頁面開著時發了新版，後來進的那棟樓是新版的程式（GitHub Pages 不看 `?v=`），它的模組是另一份，也要讀到 App 寫的（手機用小圖、打包檔、下載到哪、教練的名字）。兩邊都 import 的模組，一邊寫、另一邊讀的才放這裡；只是自己算出來的不放。東西的樣子改了就換新名字 | `show-kit/shared.js` | 名字、一開始的值 | `tests/two-releases.test.js` |
| **拍整個城市的照片** | 從 3D 直接畫兩張（整個城市、教練）排成一張；顯示、存檔都在這裡；存檔走 `devices/platform/save-file.js` | `flow/photo.js`（取景：`flow/overlook.js` 的 `city()`） | 表演：第幾秒拍（`photoAt`） | `tests/photo.test.js` |
| **教練叫什麼名字** | 表演和場地一律寫 `Luna`；畫出來、說出來時換成現在的教練（自己的 GLB 叫「教練」）。是 Luna 就一個字都不變 | `show-kit/name.js`（`named(文字)`、`coachName()`） | 照作者的原文寫 | `tests/name.test.js` |
| **骨頭叫什麼名字** | 檔案裡骨頭名字前面加的字都去掉，用同一套名字找；少了表演要用的骨頭，記進除錯包 | `show-kit/bones.js` | 教練的模型 | `tests/shows.test.js` |
| **手指和抓東西** | 拳頭、握住只寫一次；握在固定的東西上，手就不動，身體動；手指照桿子的粗細包住 | `show-kit/hands.js` | 抓哪裡、多粗、手掌朝哪 | `tests/shows.test.js` |

## App 與網頁

| 事情 | 唯一的規則 | 規則在哪 | 各個地方只給什麼 | 測試 |
|---|---|---|---|---|
| **造型編輯（Cosplay 館，手動改教練的樣子）** | 網頁版和四個 App 都有；只有「執行腳本」是網頁版才有（商店的 App 不跑別處來的程式）。改的是現在的教練；模型和照片只在這台裝置，編輯器連不到網路。貼上的照片預設就融進周圍（邊緣變淡、顏色沿著邊界對齊，`tools/glb-editor/photo-feather.js` 的 `blendPhoto`），但素色的照片也要看得見；距離照看到的畫面量，不照貼圖量，接縫才不會跟著變淡。「穿上」先檢查，不能用就留在編輯器，改的還在；改好沒穿上就按「離開」，會先問一次。開著時後面停住、不畫、關麥克風；關掉就接著。最後改好的一套留著，換教練後可以再穿；重新開頁面，穿著的還在，沒穿上的不留。編輯器只有 `tools/glb-editor/` 這一份，由 ChatGPT 改；接進 App 的部分（`flow/look-editor.js`、`in-app.css`、`window.glbEditor`）由 Claude 改。單獨的編輯器有的工具，在「更多工具」的選單，一項都不藏（App 少「執行腳本」）；新加的工具也要放進去。執行腳本在一個沒有來源的框裡跑（`sandbox`，沒有 `allow-same-origin`）：拿不到這一頁存的東西，也連不到網路；App 裡不跑 glTF 驗證，「穿上」自己會檢查。換掉穿著的改好的造型之前，先確定它存好了，沒地方存就先說 | `src/flow/look-editor.js`；框：`src/devices/display/editor-frame.js`；選單：`src/devices/display/editor-menu.js`；模型裡的貼圖：`src/coach/model/glb-picture.js` | 教練現在的 GLB、貼圖上限 | `tests/look-editor.test.js`、`tests/no-custom-in-apps.test.js` |
| **自訂內容（玩家自己的造型、寵物照片、建築）** | 只有網頁版有。選的照片打不開（像電腦上的 HEIC），就在畫面上說打不開、請換 JPG 或 PNG。四個商店 App（iPhone、Android、Mac、Windows）只有 App 本身帶的：不問、不抓、不載入玩家做的東西，也不連主機的 `/api/outfit`、`/api/pet`、`/api/building`、`/api/player`；新的建築跟著 App 更新來（人 2026-12-21，App Store 審查 4.7.2、1.2、2.1）。App 可以從裝置匯入、匯出自己的教練 GLB 和課程包：只存在裝置上，不送主機、不分享、不從網址下載，課程包只能是資料；使用者打開「讓 AI 操作」時，連上的 AI 可以下載和分段送上來，每個版本的 App 自己都不從網址下載（`flow/remote-coach.js`）；主機做的舊造型開機時不載入（2026-12-22，#1656） | `src/flow/custom.js`（`noCustom`） | `appOf()`：在哪個 App | `tests/no-custom-in-apps.test.js`、`tests/store-local-import.test.js`、`tests/coach-glb.test.js`；App 的自我測試（#1650） |
| **在哪個 App、是不是 iOS** | 只讀一次：`appOf()`、`inApp()`、`isIOS()`、`isPhone()`；偽裝成 Mac 的 iPad 算 iOS | `src/devices/platform/index.js` | 無 | `tests/layers.test.js`、`tests/save-file.test.js`（#1667） |
| **一個功能哪個 App 有** | 五個平台一個一個看過：App 做不到的，按鈕就不顯示（由 App 說有沒有，不是按了才知道）。在一個 App 修的錯，另外三個都查，沒有這個錯也寫下來。用到比最低系統新的功能，先問系統版本（最低系統見 `docs/APPS.md`） | 有沒有：App 的橋（`devices/ai/native.js`、`devices/platform/index.js`）；各 App 的做法見 `docs/ARCHITECTURE.md` | 每個 App 說自己有什麼 | `tests/app-bridges.test.js`、`tests/app-native-gaps.test.js` |

## 主機和玩家做的東西（只有網頁版）

| 事情 | 唯一的規則 | 規則在哪 | 各個地方只給什麼 | 測試 |
|---|---|---|---|---|
| **主機的回答是什麼意思** | 503 是現在沒開（例如雲端硬碟不見了），等一下再問，什麼都不改；404 才是沒有這一個。同一份送兩次（回答在路上掉了）只算一份：編號由裝置給，剛給的編號回 409 就是收到了；重做還在等的時候，人再按一次也是同一份。等回答最多 60 秒，上傳另外照檔案大小給時間 | `devices/net/host.js`、`report-server/server.py`、`report-server/buildings.py` | 這一份的編號 | `tests/host-custom-flows.test.js`、`report-server/test_server.py` |
| **已經有的留著** | 收下的建築、造型，在新的做好之前，或主機沒有它的紀錄時，都照樣能用；重做中、重做被拒絕，別人拿到的也是原本那一棟。主機重開後還沒做完的，要說清楚再送一次；開不了的 issue 記下來補開。這台裝置存不下就說，房間照樣能用；做好的房子存不下只說一次，不一直重抓，人要它（按那一棟，或再加一次）才再拿。重做好的房子要重新開始頁面才看得到：只在小鎮裡站著、房間裡，或瑜伽館還沒開始上課時換，課停著、選單開著、Tour 中都等 | `flow/my-buildings.js`、`flow/my-outfit.js`、`flow/my-pets.js`；`report-server/buildings.py`、`report-server/pets.py` | 無 | `tests/host-custom-flows.test.js`、`tests/my-buildings.test.js`、`report-server/test_server.py` |
