# 讓 AI 操作（REST 和 MCP）

兩種連法，指令是同一份：**同一個 Wi-Fi**（下面第一部分，issue 2271）和**雲端的 AI**（[Claude、ChatGPT 和 Codex](#雲端的-aiclaudechatgpt-和-codex)，issue 2297）。

App 裡有一個小 server，讓使用者自己的 AI 操作 App：上課、走小鎮、移動鏡頭、讓教練說話、看 3D 畫面。issue 2271、2783。iPhone、Android、Mac、Windows 四個 App 都有；網頁版有另外兩種連法，看[網頁版](#網頁版webmcp-和雲端-ai)。下面寫「手機」的，電腦也一樣；不一樣的只有[電腦上](#電腦上mac-和-windows)那一節寫的。


**英文**：App 選 English 時，說明、指令、回答都是英文，在 `remote-commands.js` 的 `out()` 和 `remote-http.js` 出去前才換（`trLines`、`trAll`）；課程包和模型照人寫的原樣給。新指令的中文說明要在 `src/devices/language/en/remote.js` 有一份英文，沒有的話 `tests/english.test.js` 不會過。
## 打開之前，先講明所有資訊都會給外部的 AI

ChengYeh（2026-12-25）：「開啟時必須講明，所有資訊都給外部LLM」「可以把所有的資料都給AI, 包含相機畫面」。

兩種連法都一樣：每次從關到開，先出現說明（`#ai-consent`），按「同意並開啟」才會開；按「取消」就維持關著。原生端要收到同意的記號才開（`RemoteGuard` 的 `agreed`／`AGREED`、`src/devices/platform/ai-consent.js`），以前開著的人更新後是關著。說明的意思改了，記號就換一個號碼，每個人再問一次。

## App 和外部 AI：誰看得到、誰能開關

| | 平常（沒有外部 AI） | 外部 AI 連上時 | 誰能開關 |
|---|---|---|---|
| **3D 畫面**（教練和場景） | 只在手機上 | 文字：`describe_screen`，`get_state` 的 `screen` 也有，說在哪裡、教練在哪邊、面向哪裡、左邊右邊各有什麼、下面在問什麼（`src/flow/screen-words.js`，照 3D 場景裡真的在畫面內、有名字的東西算；被擋住的也可能列出來）。圖：`screenshot` 拿一張 JPEG | — |
| **拍教練的鏡頭** | 程式自己運鏡，使用者用手指或說的調 | `camera`（特寫、全身、正面、左右、背面、拉近拉遠、升降、還原）、`camera_to`（自己填角度和距離），上課、表演、小鎮都能用，跟著她走；換地方自動還原。現在的角度和距離在 `get_state` 的 `view`：`turn` 繞著她幾度（0 正面、90 她的左邊）、`up` 比她的眼睛高幾度、`distance` 幾公尺 | 使用者，或 AI |
| **相機畫面**（使用者本人） | 只在手機上算姿勢，不存、不送 | `camera_picture` 拿一張 JPEG；拿的時候畫面上寫「外部 AI 正在看相機」。相機沒開就回答沒開，不給舊的 | 打開「讓 AI 操作」時就關掉。打開：只有使用者自己按相機圖，再按「同意」；AI 用 `ask_camera_on` 讓教練請他按，不會跳出視窗。關掉：使用者，或 AI 用 `camera_off` |
| **姿勢** | 在手機上算，給提醒和分數用 | `get_pose`：關節、分數、提醒的話；這堂課的紀錄在 `get_context` | 跟著相機 |
| **嘴巴有沒有在動** | 看得到嘴巴時，在動才聽；看不到時，上課只靠麥克風，其他地方要按按鈕（[VOICE.md](VOICE.md)） | 不變 | 跟著相機 |
| **App 的麥克風** | 聲音轉成字，做口令和回答；錄音不存 | AI 拿得到**辨識出來的字**（`get_talk`），拿不到錄音 | 打開「讓 AI 操作」時就關掉。打開：只有使用者自己按麥克風圖，再按「同意」；AI 用 `set_microphone` 讓教練請他按。相機不用開。別的 App 在通話時 AI 不能請。關掉：使用者，或 AI |
| **外部 AI 自己的麥克風** | — | 是那個 AI 的 App 在聽，和 Yoga 無關 | 在那個 AI 的 App 裡 |
| **教練的聲音** | 口令、提醒、回答 | 只有一個聲音：AI 要說的話用 `say` 交給教練，`is_speaking` 問她講完沒；說的時候，正在進行的事先停住 | 使用者，或 AI 用 `set_sound`（`coach`） |
| **音樂和音效** | 表演、跳舞時的配樂 | 不變 | 使用者，或 AI 用 `set_sound`（`music`） |
| **沒聲音時** | 通話結束會自己重開；網頁要點一下畫面 | AI 用 `restart_sound` 重新啟動音樂和教練的聲音，回答說清楚是正在播、使用者自己關了、在通話，還是要點一下 | 不動開關，不切斷通話 |
| **App 自己的 AI**（本機） | 在手機上回答和給提醒 | Wi-Fi AI：還是照常；兩邊會搶著回答時，AI 用 `set_local_ai` 關掉它。雲端 AI：不載入，連試都不試，記憶體留給 3D；選回「手機上的 AI」才載入（ChengYeh 2026-12-29） | 使用者，或 AI（雲端 AI 不能把它打開） |
| **課程、設定、裝置** | 在手機上 | `get_context` 一次給齊 | `get_settings`、`set_setting`：選單裡的每一項；做不到的和原因寫在 `src/flow/remote-menu.js` |
| **效能** | 選單的「效能監測」 | `get_performance`：3D、相機、辨識每秒幾次，App 用的 CPU 和 GPU 時間（估算）、顯示卡記憶體、發熱、錯誤。拿不到的寫原因，不猜。不用先打開「開發者選項」 | `set_setting`、`performance_mark` |
| **貓、問答、房間裡的選擇** | 使用者點 | `get_state` 的 `cats`、`question`；`look_at_cat`、`leave_cat`、`choose` | 使用者，或 AI；會拿掉東西、送照片、給字串或綁定碼的選項只有使用者能按 |
| **教練的骨架** | 照課程做 | `get_skeleton`；`hold_pose`、`set_pose`、`move_joint`、`undo_joint`、`save_pose` | AI |
| **教練的 GLB** | 存在手機上 | `get_coach_file`、`add_coach_file`、`restore_coach` | 使用者，或 AI |
| **課程包** | 存在手機上 | `get_course_pack`（清單、格式說明、整包下載）、`add_course_pack`、`restore_course_pack` | 使用者，或 AI |

**原則**（ChengYeh 2026-12-26）：AI 連上時，擁有人的權限；人按得到的，AI 都要做得到。頁面上每一個按鈕和欄位都要在 `src/flow/remote-menu.js` 有一個位置：設定、有自己的指令，或寫明為什麼只留給人。多一個按鈕沒寫，`tests/remote-menu.test.js` 就不過。

AI 動過的聲音和本機 AI，在開關關掉、AI 十分鐘沒有動靜，或 App 關掉後重新打開時（馬上，不用等十分鐘），會還原成使用者原來的樣子；使用者中間自己改過的不動，換課程（頁面重新載入）之後也一樣（`createBorrowed`）。相機和麥克風不在這裡面，看[相機和麥克風](#相機和麥克風)。

**不給**：key、密碼、登入資料、麥克風的錄音。錄音不給是因為 Claude 的文件只寫了收文字和圖，ChatGPT 的沒寫能收聲音，給了也聽不到。

### 本機 AI 和外部 AI 的差別

| | App 自己的 AI | 外部 AI（Claude、ChatGPT） |
|---|---|---|
| 在哪裡跑 | 手機上，資料不離開手機 | 那家公司的雲端 |
| 拿到多少 | 精簡：現在的姿勢、這個動作、最近幾句話（它一次讀得下的很少） | 完整：`get_context` 給整堂課、姿勢紀錄、說過的話、設定 |
| 看得到畫面嗎 | 看不到，只有關節的數字 | 看得到相機和 3D 畫面 |
| 適合 | 上課中馬上提醒、離線也能用 | 看整堂課、給長一點的建議、操作 App |

`get_context` 內容長，每頁約 2 萬字（Claude 的 App 單次約 15 萬字，Claude Code 約 2.5 萬 token；ChatGPT 沒有寫上限），有下一頁時回答裡有 `next`，不會默默截斷。之後用 `since` 只拿新的。姿勢每 2 秒記一筆，和說過的話都只放在記憶體，開關一關就清掉（`src/flow/remote-diary.js`）。

## AI 圖示

上面那一排按鈕裡的「AI」（直拿時在 ⋯ 下面），看得出外部 AI 是開還是關（#2781）：

| 樣子 | 意思 | 按下去 |
|---|---|---|
| 畫斜線 | 關著 | 出現同意畫面，按「同意並開啟」才開。開的是上次用的那一種連法，第一次是同一個 Wi-Fi |
| 深綠色 | 開著，還沒有 AI 連進來 | 馬上關掉，兩種連法都關 |
| 深綠色，外面一圈亮的，加綠點 | 開著，一分鐘內有 AI 來過 | 一樣 |

位置和 key 在選單裡。AI 自己不能按它。程式在 `src/devices/platform/ai-button.js`。

## 相機和麥克風

ChengYeh，2026-12-27（#2774）：「MCP 開啟時，要先關閉相機跟麥克風，要開的時候要同意畫面，點同意」「MCP 的時候，先關閉，等人點打開」「第一次打開時就問同不同意，不同意就關著，顯示禁止，點禁止的時候才在問一次」「只要畫面表示人禁止相機，就要關掉相機；畫面表示人禁止mic ，就要關掉mic」。

| 什麼時候 | 相機 | 麥克風 | 誰能打開 |
|---|---|---|---|
| 第一次打開 App | 問 | 問 | 馬上用系統的詢問問，兩個分開；Windows 不會替桌面程式問，由 App 自己問（`windows/Yoga2/MediaConsent.cs`），語音辨識也等同意後才開始。允許就開，下次打開 App 照樣開，不再問 |
| 不允許 | 關 | 關 | 只關不允許的那一個，畫上斜線。記下來，重開 App 也不問；系統還在問的時候不算回答（#2796）。開始上課、回到 App、點別的地方都不再問；按那個圖才再問一次。手機系統不能再問的，iPhone 和 Android 帶到手機的設定，Windows 由 App 再問一次，其他的她說到哪裡允許 |
| 按鈕是關著，或沒有權限的樣子 | 關 | 關 | 使用者再按那個圖。關是真的關掉，馬上還給手機，不只是不用。兩個各自開關：相機關著、沒有權限或找不到，麥克風照它自己的按鈕 |
| 切到背景 | 關 | 關 | 回到前景，照使用者原來要的再開 |
| 打開「讓 AI 操作」（同一個 Wi-Fi、雲端或 WebMCP） | 關 | 關 | 先關好才打開這個開關；關不掉就不打開，並說明原因 |
| 開關開著，使用者按相機或麥克風的圖 | 問 | 問 | 出現同意畫面，按「同意」才開。相機和麥克風分開問，按哪個問哪個 |
| 開關開著，開始上課，或 AI 來請 | 關 | 關 | 不會自己打開，也不會跳出視窗。課照上，沒有分數；AI 來請時，教練說一句請使用者自己按 |
| 開關開著，同意過 | 開 | 開 | 換課程、AI 離開又回來，都不再問 |
| 開關開著，App 關掉再打開 | 關 | 關 | 再同意一次 |
| 網頁版從一種連法換到另一種 | 關 | 關 | 先關掉原來那一種和這兩個，才出現新的那一種的同意畫面；按「取消」就兩種都關著。換好以後要再同意一次 |
| 關掉「讓 AI 操作」 | 不變 | 不變 | 關著的不會自己打開，使用者按那個圖就開 |

- 關掉就是關掉，不會每隔幾秒、從背景回來、或點畫面別的地方就自己又打開。手機系統給過的權限 App 收不回來，所以打開「讓 AI 操作」後由 App 自己問。
- 第一次打開直接用系統的詢問，前面不放自己的畫面（Apple 的設計指南：前面的說明只能有一個會打開系統詢問的按鈕）。同一份指南也建議不要一打開就問，除非功能需要；一打開就問是 ChengYeh 的決定。
- AI 拿資料時畫面會寫：相機畫面「外部 AI 正在看相機」、`get_pose`「姿勢」、`get_talk`「說過的話」、`get_context`「姿勢和說過的話」。`get_state` 裡的兩個分數不另外寫。
- 程式：`flow/default-media.js`（`answers`、`shutOut`、`question`）、`flow/remote.js`（`before`）、`devices/platform/remote-switch.js`（`leftOn`）。這張表由 `tests/remote-camera-and-microphone.test.js` 檢查。

## AI 模式

⋯ →「語音與 AI」→「AI 模式」，三種選一種（`src/flow/ai-mode.js`）：

| 模式 | 誰想 | 誰操作 App |
|---|---|---|
| 手機上的 AI（預設） | 手機上的小模型 | App 自己的規則和小模型 |
| Wi-Fi AI | Claude、ChatGPT 或別的 AI，在同一個 Wi-Fi 的電腦上 | 它，經過 Wi-Fi |
| 雲端 AI | Claude 或 ChatGPT，在它們自己的 App 裡說 | 它們，經過雲端 |

三選一（ChengYeh 2026-12-27：「全部就3個AI, 手機上的AI, WiFi AI, 雲端AI, 三選一」）。選 Wi-Fi AI 或雲端 AI 就是打開：先看同意畫面，不同意就留在原來選的。換一種，前一種真的關掉；選回「手機上的 AI」，兩種都關，AI 借用的聲音和本機 AI 還原。以前兩種都開著的人，留雲端的；key 和配對不變。這個版本沒有的不列出來。

## 使用者怎麼開

1. ⋯ →「語音與 AI」→「AI 模式」選「Wi-Fi AI」。預設關著；打開後會記住，⋯ 上有一個綠點。
2. 按「複製連線資料」，貼給自己的 AI。裡面有位置、key 和「先讀 `/agent.md`」。
3. 不用了就關掉；key 給錯人就按「換一把 key」，舊的馬上不能用。

手機沒連 Wi-Fi 時沒有位置，「複製連線資料」按不了，那一行字會說要先連上 Wi-Fi。只有同一個 Wi-Fi 裡的 AI 連得進來：跑在自己電腦上的可以，跑在雲端的不行。

App 要在畫面上才連得到；手機鎖住或切走就停，回來自己再開。電腦不一樣，看下一節。

## 電腦上（Mac 和 Windows）

issue 2783。頁面那一半（指令、同意畫面、相機和麥克風先關、AI 圖示、標示）和手機是同一份。不一樣的只有這些：

| | 手機 | 電腦 | 為什麼 |
|---|---|---|---|
| AI 從哪裡連 | 同一個 Wi-Fi 的電腦 | **同一台電腦**用 `https://127.0.0.1:47200`；同一個網路的另一台電腦用選單裡的第二個位置 | 電腦上的 AI（例如 Claude Code）多半就在同一台。Mac 的防火牆開著時，連同一台 Mac 從網路位址進來的也會擋，要人允許才放行；127.0.0.1 不用問，換網路也不會變 |
| 沒有網路 | 連不進來 | 同一台電腦照樣連得到，選單不寫第二個位置 | |
| 同一台電腦的 AI 要不要 key | — | 要，同意畫面、key、`Host`、憑證都一樣 | 電腦上別的程式和網頁不能因為在同一台就進得來 |
| 切到別的視窗 | 停 | **照樣回答** | 使用者正在看的就是 AI 的視窗 |
| 縮到最小，或整個被蓋住 | 停 | 照樣回答，也拿得到 3D 圖。但頁面算在背景：課和表演停著等，相機關著，和平常一樣。`get_state` 的 `window_hidden` 是 true，AI 就請使用者把 App 放到看得到的地方 | 頁面的背景規則只有一套 |
| 關掉 App | 停 | 停。下次打開，開關還開著就再開，相機和麥克風從關著開始 | |
| 雲端 AI | iPhone、Android 都有 | 沒有 | 電腦本來就連得到自己 |

- **網路卡**：選真的 Ethernet 或 Wi-Fi，兩個都有就用電腦自己正在用的那一張；VPN、虛擬機、自己給自己的 169.254 都不算（Mac：`mac/Yoga2/RemotePlace.swift`，Windows：`windows/Yoga2/RemotePlace.cs`）。只在這兩個位址上聽，不是全部。每個位址各有一張憑證，同一張根憑證簽的，AI 那邊信任一次就好。
- **防火牆**：第一次打開時系統可能會問要不要讓 Yoga 3D City 接受連線，同意畫面先說。AI 在同一台電腦，不允許也連得到；在另一台，要允許（Windows 選「私人網路」）。
- **key 和私鑰放哪裡**
  - Mac：App 自己的沙盒資料夾（`Application Support/remote`），只有這個使用者讀得到，不進備份；macOS 14 起，別的 App 要讀別人的沙盒，系統會先問人。不放鑰匙圈：不問密碼的那一種只給有開發者團隊簽名的 App，現在發的是 ad hoc 簽名；登入鑰匙圈把每一版都當成另一個 App，每次更新就會跳出來要密碼。給位址用的私鑰只在記憶體。
  - Windows：`%LOCALAPPDATA%\Yoga2\remote`，用 Windows 的 DPAPI 替這個使用者加密，複製到別台電腦打不開。給位址用的那一把由 Windows 收在這個使用者自己的金鑰裡，不用了就刪（Windows 的 TLS 不能用只在記憶體的私鑰）。
- **複製出來的連線資料**：憑證存成 `~/.yoga2-computer.pem`，連線叫 `yoga-computer`，和手機的 `yoga` 可以並存。`NODE_EXTRA_CA_CERTS` 只收一個檔案：兩個都要用，就把兩張憑證放進同一個檔。Windows 上給的是 PowerShell 的寫法。

## 只有一個聲音

ChengYeh（2026-12-25）：「你负责听，然后把想要做的事情交给 App。你开口的部分交给 App 开。」連上的 AI 只負責聽，自己不出聲；要對使用者說的話一律寫成文字用 `say` 送來，由教練說，排在她自己的話後面。`is_speaking` 問她現在有沒有在講話。有 AI 連上時，她的聲音照使用者的開關，AI 可以用 `set_sound` 把教練說話和音樂分開開關；`get_state` 的 `sound` 說現在各自開著沒。

**AI 說話時，正在進行的事停住**（ChengYeh 2027-01-01：「LLM 出聲，把MV 聲音壓低是不可以的，要LLM 送文字，MCP 暫停MV , 出LLM 聲音，再回MV」「看起來這不只MV, all」「MCP 的guideline 要講這個」）。在哪裡都一樣：上課和 Full Class（停留的計時也停）、每一關的表演、夜總會的派對、MV、小鎮裡走路、跳舞、坐車、Tour。

1. AI 用 `say` 送文字。
2. 正在進行的事先停住：畫面、動作、音樂、計時、歌詞一起停，才開口。
3. 教練把話說完，安靜 0.7 秒，從停下的那一秒接著。

- AI 不用 `set_sound` 關音樂，也不用自己 `pause`、`play`。這一段寫在 AI 讀得到的每一個地方：連線時的說明、`how_to_play`、`/agent.md`、`say`、`start_mv`、`set_sound` 的描述，中英文都有。
- 只有 AI 用 `say` 說的話會這樣。教練自己的口令、提醒和表演的台詞是課和表演的一部分，照舊。口令說到一半時 AI 的話到了：口令先停，AI 的話說完，課接著走，那句口令從頭再說一次。
- 一句接一句馬上送的，只停一次。
- 教練的聲音關著：只寫在畫面上，什麼都不停。5 秒還沒有聲音出來：先接著走，聲音真的出來再停。
- 本來就停著的、使用者自己暫停的，說完還是停著。使用者按了暫停時，話先寫在畫面上，等他繼續才說。
- 進場或離開一關時，AI 的話不會被切斷；新的表演等它說完才開始。
- 停著的這幾秒，`get_state` 的課照樣算在進行（`playing` 是 true），AI 不會收到「課停下、課開始」的事件。
- 程式是 `src/flow/her-line.js`，測試 `tests/her-line.test.js`。

## 用說的加一堂課、改一堂課

1. AI 先用 `get_course_pack`（不寫 `pack`）讀清單、格式說明和一個完整的小範例。要改現有的，用 `pack` 下載整包；使用者改過的那一份優先，不是內建的。
2. 寫好用 `add_course_pack` 送進來。和手動上傳用同一套檢查（`src/courses/pack.js`）；沒過會說第幾個動作、第幾步、哪一欄錯，改好再送。
3. 過了就出現在課程清單，頁面重新載入，畫面上寫一句加了哪一堂；AI 用 `start_lesson` 開始上。
4. 同一個 `id` 取代舊的，換一個 `id` 和名稱就兩堂都留著，由 AI 決定。舊的都留著：`restore_course_pack` 或選單的「退回上一版」可以退回去，再退一次又回來；內建的一直都在。
5. 沒有指定課程時，打開的是使用者最後加的那一包的第一堂；舊課在課程清單裡照樣選得到。

基本課程一、二和訓練課程是程式寫的，下載時換成課程包的寫法：每一句口令是一步，姿勢照那時候的樣子寫。繞圈這種連續的動作會變成一步一步。改好的是另外一堂，原來的還在。

`tests/remote-packs.test.js` 把整條從頭跑到尾。

## 專家用說的改姿勢

專家說哪裡不對，AI 動 Luna 的關節，停在那裡給專家看，直到專家說對，再存成課。

1. `hold_pose` 停在一個姿勢；`get_skeleton` 讀每個關節的位置（公分）和角度，左右前後都照 Luna 自己。
   - 先用 `set_pose` 一次到位（手、腳、腰、頭的常用位置，`src/coach/lesson/pose-places.js`）：肩膀、手肘、掌心一起到自然的角度，腳踩平、重心在腳上，跟上課時一樣。左右是教練自己的；加 `sides: screen` 就是畫面上的。再用 `move_joint` 微調；`undo_joint` 一步退回整個動作。地板姿勢不能用，用 `move_joint`。
2. `move_joint` 一次動一個關節：哪一個、往哪邊、幾度，例如 `trunk` 往 `up` 25 度是「上半身打直」。一步一步疊上去，`undo_joint` 退回。腳照樣踩在墊子上，重心照樣在腳上面。
3. AI 用 `screenshot` 和 `get_skeleton` 看，專家看手機。App 不會擋下真人做不到的角度，由專家判斷。
4. `save_pose` 存起來：`new` 是新的一堂，舊的留著；`replace` 換掉原來那一堂，可以用 `restore_course_pack` 退回去。同一個動作裡一樣的姿勢一起改。

課程包裡寫成姿勢的 `adjust`（`src/coach/lesson/adjust.js`），下載下來看得到、改得到。課程裡的左右是練的人自己的，存的時候會換過來。

## 教練的 GLB

- `get_coach_file` 分段下載現在的教練（base64，一段 30000 個位元組）；`add_coach_file` 換上一個，分段送。App 自己不從網址下載，每個版本都一樣：檔案從哪裡來不管，送進來就好（ChengYeh，2026-12-27；[RULES.md](RULES.md)「自訂內容」）。最多 30 MB。
- 和手動匯入同一套檢查（[GLB_IMPORT.md](GLB_IMPORT.md)）：沒過說原因，教練不變；過了就地換上，表演中等演完。只存在這支手機上，和 App 自己的 Luna 無關。
- AI 換下來的那一個留著，Luna 也算：`restore_coach` 的 `previous` 退回去，再退一次又回來；`luna` 換回 App 自己的 Luna。使用者自己換教練或按「還原預設教練 Luna」時，留著的那一個一起刪掉。
- 經過中轉站時一小時有次數的上限，一個 6 MB 的檔案要 200 多個要求。

## 畫面換了，主動告訴 AI

照 MCP 的 Events 擴充（`io.modelcontextprotocol/events`，[SEP-3415](https://modelcontextprotocol.io/seps/3415-events-extension)），`src/flow/remote-events.js`。只有 2026-07-28 版的連線有；舊版的連線不變。

- 三種事件：`screen.changed`（換地方、換關卡、換教練、下面的問題或選項變了，附畫面的文字說明）、`lesson.changed`（開始、停下、換動作、上完）、`coach.speech`（她開始說一句，附接下來要說的）。
- 送法是 `poll`：AI 的程式用 `events/poll` 來問（同一個 Wi-Fi 每 3 秒，經過中轉站每 15 秒），只拿得到上次之後發生的事。最後 100 件留在記憶體；換課程會重新載入頁面，那時從頭算，回答會說 `truncated`。
- **還沒有的**：一直開著的連線（`push`）和 `webhook`，要改兩支手機的 server 和主機。
- 誰收得到要看那個 AI 的程式支不支援；不支援的，照樣用 `get_state` 和 `describe_screen` 自己看。

## 和別的 App 的聲音

ChengYeh（2026-12-26）：「我们应该要支援整个是混音的」。使用者可能一邊和別的 App 通話，一邊用 Yoga。

- 教練說話、音樂、音效一律和別的 App 混音，不要別的 App 停下來。
- **iPhone 的網頁版**（ChengYeh，2027-01-01，一邊用 Claude 語音一邊開網頁版，Claude 的聲音被關掉：「有一点像是混音的模式啊」）：
  - 原因：網頁不說要怎麼出聲時，Safari 自己決定。網頁只要用播放器放過一次聲音，就被當成播放器，到離開為止都不和別人混音，別的 App 被停掉。Yoga 第一次點畫面時放的那段空白聲音就是這樣，麥克風關著也一樣。
  - 做法：網頁一打開就設成 `navigator.audioSession.type = 'ambient'`（混音）。只有網頁自己的麥克風要用時才改回 `auto`，因為混音時 Safari 不給網頁麥克風；麥克風關掉、不允許，或沒有相機所以不聽，馬上改回混音。打開「讓 AI 操作」時麥克風是關的，所以整段都是混音。
  - **做不到的**：在 iPhone 網頁上打開 Yoga 的麥克風，別的 App 的語音還是會停，網頁也不知道別人正在通話。所以外部 AI 連著時，同意畫面先寫明再打開。沒有連 AI、麥克風本來就開著的人，要先關 Yoga 的麥克風，或先打開「讓 AI 操作」，再開始 Claude 語音。
  - 代價：混音時 iPhone 的靜音開關會關掉音樂和音效。麥克風開著時照舊。教練說話時，iPhone 可能把別的聲音暫時調小（[WebKit 278598](https://bugs.webkit.org/show_bug.cgi?id=278598)），網頁改不了。
  - 根據：[W3C Audio Session](https://w3c.github.io/audio-session/)，和 WebKit 的 `MediaSessionManagerCocoa::updateSessionState`、`MediaDevices::getUserMedia`。真的 iPhone 還沒確認。
- 麥克風的順序：**別的 App 的通話 → 連上的 AI → Yoga 自己**。通話時 Yoga 不聽，教練和畫面說一次原因（開課前就開始的，按「開始帶練」時說）；通話結束自己恢復，還沒說的就不說了，使用者的開關不變。`get_state` 的 `call_elsewhere` 說現在是不是這樣。
- 外部 AI 第一次真的要做事或看東西時（只問怎麼連、有哪些指令的不算：手機每次連上主機，主機都會自己問一次），教練說一次、畫面也寫一次：「外部 AI 連上了，相機和麥克風先關掉了。要停請按「暫停」；要打開，按相機或麥克風，再按同意。」使用者已經同意打開的，只說前後兩句。同一次連線不重複說；AI 離開（十分鐘沒有動靜）後再來，會再說一次。
- 外部 AI 三分鐘內叫她做過事，手機就不會自己鎖上，免得連線斷掉；只看（`get_state`、`screenshot` 這類）不算。
- Android App：別的 App 只要在用麥克風就先讓，不一定要在通話（[VOICE.md](VOICE.md)「通話狀態怎麼進、怎麼出」）。
- iPhone 不告訴 App 別人是在通話還是在放不能混音的聲音（例如音樂 App），所以兩種都當通話，Yoga 先不聽。
- 按鈕是關著的樣子，麥克風就馬上還給手機，她正在說的那一句從頭再說；通話來了也一樣。只有表演的音樂開始時（使用者還是要開），等她那一句說完才還。
- 沒有要說的話、也沒有在聽的時候，App 不佔用聲音。iPhone 由 `ios/Yoga2/SoundSession.swift` 一個檔案管，網頁那一半是 `src/devices/platform/sound-session.js`。
- 手機把聲音拿走過（通話、Siri、別的 App、App 在背景），要說話或要聽之前就重新拿一次。iOS 不一定會說「結束了」：App 回到前面、連續兩次（每 2 秒）都沒有別人在用聲音，就當作結束，麥克風不會一直留給一通已經結束的電話。

## 介面

每個要求都帶 `Authorization: Bearer <key>`。

| | 做什麼 |
|---|---|
| `GET /agent.md` | 給 AI 的完整說明，從指令清單產生 |
| `GET /tools`、`POST /tools/<指令>` | 全部指令；做一個指令，內容是參數的 JSON |
| `GET /state`、`/lessons`、`/levels`、`/screenshot` | 現在、課程、關卡、3D 畫面（JPEG，長邊最多 1024） |
| `GET /context`、`/pose`、`/talk`、`/camera` | 完整資料、姿勢、說過的話、相機畫面（JPEG，長邊最多 768） |
| `POST /mcp` | MCP，Streamable HTTP，回答一律是 JSON，不開串流、沒有 session |

MCP 接兩代：[2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http)（每個要求自己帶版本，`server/discover`）和 2025 的三版（先 `initialize`）。

### 少來回幾次

ChengYeh（2026-12-26）：AI 要能很有效率地用。每個指令來回大約一秒，所以：

- **App 收到就回答，不等動作做完**（ChengYeh 2026-12-26，#2562）：`go_level`、`take_taxi`、`look_at_cat`、`start_lesson`、`walk`、`dance` 這些回答的是「開始了」，不是「做完了」。要知道結果，用 `get_state` 看，或用 `wait_event` 帶 `kinds` 等（有上限秒數）。
  - 會等的只有這幾個：`wait_event`；`do_steps` 指定了 `wait` 的那一步；`restart_sound` 等教練說完再看音樂起來沒（最多 8 秒）；拍照和換教練的檔案，要等圖或檔案好。
  - **逾時只放在底層的連線**：中轉站把要求送到手機，最多等 25 秒；手機 60 秒沒有聲音就當作斷線。動作指令自己不設逾時。
- `do_steps`：一次送最多 10 步，照順序做，中間可以等（全部最多 15 秒）；先檢查每一步，有一步寫錯就一步都不做；做到一半沒成就停，每一步的結果都回。換課程、存姿勢、加課程包會重新載入頁面：做到那一步就停，後面的等 5 到 20 秒再送。最後一張圖會附上。
- `list_commands`：App 現在有哪些指令。較早開的對話會一直拿著連上時的工具清單，App 更新後看不到新指令；從這一版起，清單裡有 `do_steps` 就叫得到任何一個。伺服器不開串流，不能主動說清單變了；2026-07-28 版的回答說清單可以留 1 分鐘（以前是 1 小時）。
- `get_map`：整張小鎮的地圖，每一關和三個計程車站的位置，從教練現在的地方走路和坐車各幾秒、哪個快。路線和速度跟她真的走的、車真的開的是同一份（`src/coach/roam/town-map.js`）。
- `taxi_cameras`：計程車的九個車上鏡頭，跟點那台車一樣。

### 第一次連上就知道怎麼玩

ChengYeh（2026-12-26）：「这很重要啊，不然的话，新的 AI 根本不知道怎么玩啊。」「一些有的没的功能…都要放进去。」

`how_to_play` 是完整的玩法（`src/flow/remote-guide.js`）：兩個地方、上課和兩個分數、相機怎麼擺、小鎮和計程車、每一關有什麼，還有使用者可能不知道可以做的事。連上時的短說明（MCP 的 `instructions`）會叫 AI 先讀它；同一個 Wi-Fi 和經過中轉站拿到的是同一份。**加一個關卡就要在這裡加一句，測試會擋；加一個使用者想不到的功能，也寫進「可能不知道可以做的事」。**

### 她正要說什麼，和等事情發生

ChengYeh（2026-12-26）：「你应该要收到露娜讲什么话或预计讲什么话的资讯吧？…不然的话，AI 怎么有办法预判做事情？」

- `get_speech`：正在說的那一句、排著的、接下來一分鐘預計要說的（課程口令、表演台詞、計程車到站的那句），各還有幾秒；還有剛說過的五句。預計的話在她真的說出來以前都可能變：課停了、使用者問了問題、表演跳過了。會問問題的關卡，下一題沒有先給。
- 要等她說完、走到、課程或畫面換了：`wait_event` 帶 `kinds`，看下一節。
- Events 多兩種：`coach.speech`，她每開始說一句就有一則，內容和 `get_speech` 一樣；`person.said`，使用者說完一句就有一則，`waits` 是 true 就是等 AI 回答。
- 程式在 `src/flow/remote-speech.js`；話的來源是她真的會說的那一份，沒有另外寫一份。

### 對著 App 跟 AI 說話：wait_event

ChengYeh（2027-01-01）：「LLM 就是call blocking wait_event, MCP 有event 才會沒event 就讓LLM 等」「我說話，就應該暫停，然後等AI 回答完再繼續」「之前內建AI 的做法」「減少call llm 次數，但是event 資訊不能省，幾點幾分幾秒發生什麼事都要知道」「Wait event 可以拿到上次call 到這次call 中間的event」。

一次對話：AI 叫 `wait_event` 停著等 → 使用者開口，正在進行的事全部停住 → 口令（「暫停」「下一首」）App 自己做，不等 AI；不是口令的，`wait_event` 馬上回答 → AI 用 `say` 回答，教練說 → 說完從停住的那一秒接著 → AI 再叫 `wait_event`。

| 項目 | 怎麼做 |
|---|---|
| 呼叫 | 不用帶參數。取代 `wait_for`：舊名字不列出，叫了會轉過去（`what` 變成 `kinds`） |
| 什麼會結束等待 | 使用者說了要 AI 回答的話（`ask`）。換歌、換畫面、換動作、教練說的話、App 做完的口令都不會，只記錄 |
| 還想等別的 | `kinds`：`speech_end`、`speech`、`arrived`、`lesson`、`screen`，可以好幾個；發生了回答裡有 `happened`。`speech_end` 和 `arrived` 是「現在就是這樣」：同一次只講一遍，再等就等下一次（一直站著，不會每次都馬上回答） |
| 回答 | `events`：上次叫到這次之間的每一件事，照順序，一件一行，前面是手機的時:分:秒。AI 自己的話只寫「教練說出你的話」，不再給一次 |
| 看到哪裡 | App 替每個 AI 記（用它報的名字分；都沒報名字的算同一個） |
| 回答沒送到 | 等的時候頁面離開過畫面，那次回答當作沒送到，下次重新給。其他時候帶更早那次回答的 `cursor`，從那裡重新給 |
| 太多 | 一次最多 120 行、6,000 字，`more` 是還剩幾件，再叫一次接著給。App 記最近 5,000 行；真的不在了，或換課程頁面重新載入過，`lost` 會說 |
| 最久等幾秒 | 20 秒（中轉站等手機 25 秒，App 的伺服器 30 秒）。沒有事就回很短的一行，AI 馬上再叫 |

停住和接著用的是內建 AI 的那一套（`src/coach/talk/voice-panel.js`，`pause.js` 的 `hearing`），外面的 AI 站在內建 AI 的位置上，沒有第二套。

- **不會卡住**：AI 拿到話以後 30 秒沒有回答、話 25 秒沒有人來拿、AI 沒有回答就再叫 `wait_event`，都自己接著。晚到的 `say` 當一般的一句話說。
- **沒有 AI 在等**（最後一次等待結束超過 60 秒）：跟沒有連 AI 一樣，由 App 自己回答。App 答不出來的話留 60 秒，AI 這時候來等就拿得到。
- **聲音不算開口**：AI 在等的時候，要認出字才停，只有聲音不停；跟正在唱的歌詞一樣的字也不算（`devices/mic/echo.js` `isSung`）。
- AI 還在想的時候又說了一句：不打斷，記下來，下一次 `wait_event` 馬上給。口令照樣馬上做。
- 醫療的問題仍然是 App 固定的那一句，不給 AI 回答。
- 「不聊了」「掰掰」：AI 說完最後一句，App 就不再等它，到它下次叫 `wait_event` 為止。
- 上瑜伽課時：使用者自己按麥克風的圖、再按「同意」，之後一直聽，不用碰手機。其他地方：相機看得到嘴巴就直接說；看不到就點一下畫面中間下方的麥克風，一直聽到再點一下（[VOICE.md](VOICE.md) 第 1 條的表）。AI 只拿到辨識出來的字。
- 正在放的歌：`get_state` 的 `song`（歌名、第幾秒、總長）；還在準備時是 null。
- **切去看別的 App 就會斷，在 iPhone 上留不住**：網頁離開畫面，iPhone 會讓它睡著，線也掛斷（網頁版本來就只在畫面上時連得到）。回到 Yoga 馬上自己再連，AI 再叫一次 `wait_event` 就接上，中間的事都還在。
- **同一句話只給一次**：畫面一直在前面，只是忙（例如載入 3D 幾秒），線沒有斷，就算給到了。離開過畫面，或超過 24 秒（中轉站只等 25 秒），才算沒給到，下一次再給；剛好在 24 到 31 秒之間的，AI 接著用 `say` 回答，就算給到了。

量到的（0.21.16，電腦上的 Chrome，沒有人說話）：十分鐘叫 30 次；MV 十分鐘約 8 件事，回答全部加起來約 1,300 字；上課十分鐘約 140 件事，約 5,000 字；空的一次約 35 個字。

程式：`src/flow/remote-talk.js`（等、誰回答、放開）、`src/flow/remote-log.js`（發生了什麼）、`src/flow/remote-events.js`（記在同一個地方，Events 擴充也從這裡拿）。

### 同一個 Wi-Fi 怎麼接（HTTPS）

iPhone 從 0.20.77 起、Android 從 0.20.79 起只有 HTTPS，沒有 HTTP（更舊的是 http，選單會寫沒有加密，只在自己的 Wi-Fi 開；下面的 `https://` 換成 `http://`，憑證的步驟不用做）。憑證是手機自己做的，不用網域也不用錢，所以電腦要先信任它一次。選單的「複製」把下面整段連憑證和 key 一起放進去，貼到終端機就好：

1. 把憑證存成 `~/.yoga2-phone.pem`。它不是秘密，也開不了任何東西。
2. 加這個連線：`claude mcp add --transport http yoga https://<手機的位置>:47200/mcp --header "Authorization: Bearer <key>"`
3. 用信任它的方式打開 Claude Code：`NODE_EXTRA_CA_CERTS=~/.yoga2-phone.pem claude`。想每次都有，就寫進 `~/.claude/settings.json` 的 `env`（那裡要寫完整路徑，不能用 `~`）。

curl 用 `--cacert ~/.yoga2-phone.pem`；Node 的程式一樣用 `NODE_EXTRA_CA_CERTS`。**不要裝進系統，也不要關掉憑證檢查。** 手機換了位址，再按一次「複製」改第 2 步就好，憑證不用再存；重裝 App 或換手機才要。


指令只有一份清單，在 `src/flow/remote-commands.js`；REST、MCP 和說明都從它來，加指令只改那裡。每個指令走的路和按按鈕、說口令一樣；小鎮和關卡的直接用教練原本的工具（`src/coach/talk/coach-tools.js`）。

**AI 準備，本人按**（ChengYeh，2026-12-26）：這兩件 AI 先弄好，手機上寫清楚會怎樣，使用者的手指按了才發生。沒有指令能代按，程式做出來的按也不算。一次只問一件；AI 斷線，問題就收掉。

| | AI 做什麼 | 使用者按什麼 | 結果 |
|---|---|---|---|
| 拿掉自己加的寵物、造型、房子（只有網頁有這些；App 沒有，所以 App 不列這兩個指令） | `get_my_things` 看有哪些，`ask_remove` 選一個 | 「放走」「移除」「移走」或「不要」 | `get_answer` |
| 公開回報 | `fill_report` 填一行說明 | 看過、可以改，再按「回報問題」 | `get_report` |

相機和麥克風不在這裡：AI 只能請教練說一句，使用者自己按（看[相機和麥克風](#相機和麥克風)）。關掉 AI 可以直接做（`camera_off`、`set_microphone`）。問的那個視窗是 `src/devices/platform/ask-person.js`，拿掉東西的字在 `src/flow/remote-things.js`。

**不開放**：上傳使用者的照片、拍照存檔、東西的 ID 和綁定碼、這個開關和 key。

## 怎麼保護

| 規則 | 在哪 |
|---|---|
| 預設關著，只有使用者能開 | iPhone、Mac `ios/Yoga2/RemoteServer.swift`；Android `RemoteBridge.java`；Windows `RemoteBridge.cs` |
| 只收同一個 Wi-Fi：從 Wi-Fi 的位址進來、對方在同一個網段。行動網路、VPN、別的網段不收。電腦再加自己（127.0.0.1） | `RemoteGuard.onWiFi`；Windows `RemoteGuard.OnNetwork` |
| 帶 `Origin` 的（瀏覽器裡的網頁）和 `Host` 不是這支手機位置的，403 | `RemoteGuard.refuses`；Windows `RemoteGuard.Check` |
| 只有 HTTPS（TLS 1.2 以上），http 連不上。手機自己做一張根憑證（10 年，只做一次），再替現在的 Wi-Fi 位址簽一張；位址變了就重簽。根憑證只能替位址作保，不能替任何網域作保；私鑰不離開這支手機：iPhone 兩把都在鑰匙圈；Android 簽章的那把在系統的 AndroidKeyStore，拿不出來，給位址用的那把只在記憶體，每次開 App 重做；電腦看[上面](#電腦上mac-和-windows) | iPhone `PhoneCertificate.swift`、`RemoteServer.swift` 的 `RemoteCertificate`；Android `PhoneCertificate.java`、`RemoteBridge.java`；Mac `mac/Yoga2/RemoteKeys.swift`；Windows `RemoteCertificate.cs`、`RemoteStore.cs` |
| 沒有 key 或不對，401，內容不讀 | 同上 |
| key 在手機上產生（約 128 位元），只存在這支手機：iPhone 在鑰匙圈，Android 在 App 自己、不會備份也不會搬到新手機的資料夾（`getNoBackupFilesDir`）。不進日誌、除錯包和截圖；頁面上蓋著，按了才看得到 | `RemoteKey`、`src/devices/platform/remote-switch.js` |
| 標頭最多 16 KB、內容 64 KB、同時 8 個、每個 30 秒 | `RemoteGuard`、`RemoteServer` |

四個 App 的規則是同一套，用三種語言各寫一份：`ios/Yoga2/RemoteGuard.swift`（iPhone 和 Mac 共用，`RemoteServer.swift` 也是）、`android/…/RemoteGuard.java`、`windows/Yoga2/RemoteGuard.cs`，改一份就要改另外兩份。Android 的測試真的把 server 開起來、連進去試（`tests/java/RemoteServerTest.java`）；真手機用 `scripts/android-remote-test.mjs`。Android 關掉開關或離開畫面時，正在連的也馬上切斷。

**知道的限制**：電腦沒有信任憑證就連不上，不會改走沒加密的路。iPhone 0.20.76、Android 0.20.78 和更舊的 App 是 http，沒有加密。

## 原生端和頁面怎麼接

原生端只有開關、key、Wi-Fi 的規則和收發，不懂指令。

- 頁面 → 原生：`look`、`on`、`off`、`new-key`，回 `{ on, address, network, key, certificate, problem }`（`certificate` 是根憑證，PEM；`network` 只有電腦有：給另一台電腦的位置）。iPhone 和 Mac 是 `messageHandlers.yoga2Remote`；Android 是 `Yoga2RemoteNative.ask(字, 打的字, 號碼)`，回 JSON 文字；回 `{"later":true}` 的，答案之後照號碼送到 `window.__yoga2Remote.later`。Windows 是同一個 `Yoga2RemoteNative`，用 WebView2 的訊息做的，所以每一個答案都是之後才到。
- 原生 → 頁面：`await window.__yoga2Remote.handle({ method, path, headers, body })`，回 `{ status, type, body, base64?, headers? }`。`headers` 的名字用小寫，不含 `authorization`。不能等 promise 的 WebView 叫 `handleFor(號碼, 要求)`，回答從 `Yoga2RemoteNative.answer(號碼, JSON 文字)` 來。
- 頁面還沒載好（包括換課程）：回 503；經過中轉站時，做指令的回答改成 MCP 的「正在載入，等 5 到 20 秒」（`isError`），AI 看得懂。
- **沒有做的事，說出原因**（#2808，iPhone 和網頁版）：太忙、過期、使用者關掉了、不收這種要求，都用 MCP 的回答說（`isError`），不是 503；只回 503，AI 會一直重試。同一件（同一個 `id`）只做一次。做到一半換了頁，回「可能已經做了，先看現在的狀態」。Android 的原生程式還沒有。
- **一把 key 只有一支手機在線上**：另一支接上時，前一支收到 `refused: moved`，自己關掉開關，不搶回來；key 沒有用了（`refused: key`）就丟掉，要再配對。主機要換成有這個的程式才會說。
- **問事情的間隔**：同一個 Wi-Fi 每 3 秒，經過中轉站每 15 秒（`flow/remote-events.js`）；原生端在要求裡寫 `relay: true`。

## 雲端的 AI（Claude、ChatGPT 和 Codex）

```
Claude / ChatGPT / Codex ──https /mcp（OAuth）──▶ 中轉站 ◀──WebSocket（手機主動連出）── iPhone 或 Android App
```

手機不用在 Wi-Fi，行動網路也可以。預設關著，打開前先同意。

### 經過哪裡：雲端中轉站，或個人中轉站（#2808）

「雲端 AI」裡選了「個人中轉站」，就看得到「下載個人中轉站」和「複製網址」（#2930，ChengYeh 2026-12-28：「所有的中轉站，不管是 App 或者是 Web，都要可以看到個人中轉站的安裝」；位置：選了個人中轉站才出現，配對過也不藏）：開關關著、已經配對過都一樣；選雲端中轉站或別的 AI 模式時不出現。連結固定在 App 鎖定的中轉站版本（現在是 relay-v0.4.0），打開 GitHub 的下載頁；複製的網址可以傳到要裝的 Mac、Windows 或 Linux 電腦。

選單「經過哪裡」選一種，換的時候會先關掉原來的。各有自己的網址、開關和 key，key 不會送到另一個網址。

| | 雲端中轉站（`relay`） | 個人中轉站（`own`） |
|---|---|---|
| 要準備什麼 | 沒有。按同意就拿到這支手機自己的 key（`POST /api/remote/enrol`） | 在自己的電腦上打開個人中轉站的程式，把它顯示的「網址 配對碼」貼到選單 |
| 資料經過 | 開發者在 Cloudflare 的中轉站 | 自己的電腦（用 ngrok 或 Cloudflare Tunnel 這類服務的網址時，也經過那家公司），不經過開發者 |
| 哪裡有 | iPhone、Android、網頁版 | iPhone、Android、網頁版（網頁版看下面「網頁版的個人中轉站」） |

2026-12-27 以前還有第三種，經過開發者的主機；ChengYeh 說淘汰，App 和網頁都拿掉了（#2898）。

**「刪掉這個連線」**：手機跟中轉站說「忘掉」，等它說刪好了，才丟掉自己的 key。開關關著或還沒連上時，會為了這件事連過去一次。10 秒內沒有刪成，選單寫「還沒刪掉」，key 留著，可以再按。個人中轉站連不到時，手機先忘掉，並說電腦上的要在那裡刪。刪的時候 AI 不能操作。

中轉站的程式在 [MCPTunnelKit](https://github.com/WangChengYeh/MCPTunnelKit)（`relay/`，協定在它的 `docs/PROTOCOL.md`）。它只存 key 和登入的雜湊值、裝置的種類（iPhone 或 Android）、登入的 AI 名稱、時間，和 App 的指令清單；不存經過的內容。90 天沒用就刪掉。

**個人中轉站（`own`）**：在自己的電腦上裝 MCPTunnelKit 的程式，把它顯示的「網址 配對碼」整串貼到選單。選單裡有下載頁的連結（MCPTunnelKit 的 GitHub 下載頁，固定在 relay-v0.4.0；中轉站出新版、使用者同意了才換，Mac、Windows 和 Linux 都有）。配對碼不會送出去：電腦先證明它知道，手機才證明自己知道（iPhone `OwnRelay.swift`、`tests/own-relay.test.js`；Android `OwnRelay.java`、`tests/android-own-relay.test.js`；都對協定的固定答案）。只收公開的 `https` 網址，不跟著轉址走，`xn--` 的多問一次；不接受外面的連結。

**掃一次就從頭到尾**（MCPTunnelKit `docs/PROTOCOL.md` 第 4 到 6 節）：
- 選單有「掃 QR code」（iPhone 用 App 自己的相機畫面 `CloudLink.swift` 的 `Scanner`；Android 用 `QrScanner.java` 的相機畫面、`QrText.java` 讀字，程式庫是 ZXing，不用 Google Play 服務；state 有 `scan: true` 才顯示，也就是選了個人中轉站、打開了、還沒配對，而且有相機）。掃到「網址 空白 配對碼」就照上面檢查、配對、接線，中間不用再按。掃的畫面只在手機上讀，不存、不傳；只收 App 自己掃到的或使用者貼上的。只填網址時說「還少 12 個字的配對碼」，掃到沒有配對碼的 QR 說「這個 QR 沒有配對碼」。
- 接上後 relay 的 `state` 有 `"asks": true`，手機才送 `{"do":"asks"}`，每條線都送一次。relay 送 `ask`（哪個 AI、回到哪裡、三個數字、幾秒），App 跳出「允許 Claude 操作？」（`#signin-ask`，網頁那一半在 `cloud-switch.js`，兩支手機共用）：三顆數字和「不是我」，沒有不用看數字的同意鈕，不記按過什麼。按了送 `allow`（只送顯示過的數字）或 `refuse`（iPhone `CloudLink.swift`、Android `CloudLink.java`，同樣的規則）；收到 `asked` 就拿掉，`yes` 說「好了，回到登入頁就行」，`wrong` 說「數字不對，在登入頁再按一次」。線斷了就關掉、丟掉手上的 `ask`。沒有 `asks` 的（舊的 relay、雲端中轉站）照舊用登入碼。
- 連上後有「加到 Claude」：打開 Claude 官方的預填連結（`claudeLink`），名稱和 `/mcp` 網址都填好，人自己按新增；旁邊照樣有「複製網址」。

**中轉站關著的時候**（MCPTunnelKit 的 `closed`）：自己用的版本用 `--relay-invite <邀請碼>` 啟動一次才拿得到 key，其他人打開時會看到現在不收新裝置。邀請碼只存在那支手機的鑰匙圈，不寫進任何檔案。一個網址一把 key。

**網址只有一個**（`relay.yoga3dcity.workers.dev`），寫在三個地方：iPhone 的 `CloudLink.relayAt`、Android 的 `CloudLink.RELAY`、網頁的 `web-line.js`，`tests/android-cloud.test.js` 和 `tests/web-remote.test.js` 看都一樣。中轉站存什麼、留多久有改時，兩份隱私權政策（中英文）、`PrivacyInfo.xcprivacy`、`docs/STORE_IOS.md`、`docs/STORE_ANDROID.md` 在同一個 PR 改（RULES 23；`tests/privacy-words.test.js`、`tests/remote-cloud-line.test.js` 會擋）。

在 Mac 上試，不用帳戶：開 MCPTunnelKit 的假 Cloudflare，模擬器的 App 加 `--self-test self-test.json --mute --relay 127.0.0.1:<port> --hold 60`。Android：`adb reverse tcp:<port> tcp:<port>`，啟動時加 `--ez selftest true --es relay 127.0.0.1:<port>`；中轉站要用同一個網址 `http://127.0.0.1:<port>`。

### 第一次設定

1. ⋯ →「語音與 AI」→「AI 模式」選「雲端 AI」→ 同意。用個人中轉站的話，再選「個人中轉站」，按「掃 QR code」掃電腦上的圖，或貼上網址和配對碼。
2. Codex 用下方的指令。Claude 可以直接按「加到 Claude」，名稱和網址都填好了。Claude 或 ChatGPT 也可以自己加一個自訂 connector：名稱填「Yoga 3D City」，網址在 App 同一區，按「複製網址」。網址是中轉站告訴 App 的，裡面沒有 key。有得選登入方式就選 OAuth。
3. 個人中轉站：AI 的登入頁打開時，手機跳出「允許 Claude 操作？」，選跟登入頁一樣的數字就好。沒跳出來，或用雲端中轉站時，登入頁會要登入碼：在 App 按「登入碼」，5 分鐘內輸入。在同一支手機上做也可以：先按登入碼、記下來，再切過去，App 到背景時碼還有效。個人中轉站用 ngrok 免費網址時，第一次會先出現一頁警告，按「Visit Site」。

| | 在哪裡加 |
|---|---|
| Claude | claude.ai → Customize → Connectors → Add custom connector。OAuth client 選「Claude's OAuth client」 |
| ChatGPT | chatgpt.com/plugins → ＋ → Add custom MCP server。2026-12-25 查到的說明只寫 Business、Enterprise、Edu 可以用；Plus 和 Pro 沒有寫 |

### 在電腦上用 Codex 登入

把以下網址換成手機「雲端 AI」裡複製的完整網址（結尾是 `/mcp`）。`yoga2-cloud` 和同一個 Wi-Fi 用的 `yoga2` 可以並存。

```sh
codex mcp add yoga2-cloud --url https://example.org/mcp --oauth-client-registration dcr
```

在啟動 Codex 的電腦上開啟登入頁，確認是自己剛發起的登入，再輸入手機顯示的登入碼。電腦上的其他程式也能使用相同格式的回傳網址，請勿使用別人傳來的登入連結。若已經加過伺服器，只要執行 `codex mcp login yoga2-cloud --oauth-client-registration dcr`。

### 關掉

- App 關掉開關：手機掛斷，AI 只會收到「手機現在連不到」。
- App 按「全部登出、換 key」：所有 AI 都要重新登入，手機的密鑰也換掉。
- 「刪掉這個連線」：見上面。

### 怎麼保護（中轉站，MCPTunnelKit 的 `docs/SAFETY.md`）

| 規則 | 內容 |
|---|---|
| 沒有密碼 | 登入要手機上的登入碼：5 分鐘、用一次、錯 5 次作廢。App 切到背景時還有效，因為在同一支手機上登入就得離開 App |
| OAuth 2.1 | PKCE 只收 S256；存取權杖 1 小時，更新權杖 90 天、每次換新，舊的再用就整組作廢 |
| 導回的網址 | Claude、ChatGPT 用官方公布的網址。Codex 只收 [本機回呼](https://www.rfc-editor.org/rfc/rfc8252.html#section-7.3) `http://127.0.0.1:埠號/callback`，一般登入在後面再加一段 12 字元的隨機路徑。中轉站核對註冊、登入和換取權杖的完整網址 |
| 存什麼 | 只有雜湊值、名稱、時間和指令清單，90 天沒用就刪；不寫日誌 |
| 手機 | 密鑰在鑰匙圈；只收 `POST /mcp`；開放的項目和 Wi-Fi 一樣 |

中轉站看得到經過它的內容（指令、回答、相機畫面），不存也不記。它不懂指令：MCP 的回答都是手機的；手機不在時，AI 剛連上會問的那幾句用手機上一次的回答，做指令就說手機連不到。

登入的規則照官方文件：[Claude](https://claude.com/docs/connectors/building/authentication)、[ChatGPT](https://developers.openai.com/apps-sdk/build/auth)。ChatGPT 不接受固定的 key，所以兩邊都用 OAuth。

### Android 的線

**Android**（2026-12-27 起，開發版和商店版是同一份程式）：和 iPhone 同一套規則。

- `CloudLink.java`：兩種走法各有開關和 key（放在不備份的資料夾）、斷了隔 1、2、5、10、30 秒再打、離開 App 就掛斷。`HostLine.java`：WebSocket，憑證一定要是對方的；安靜 25 秒就問一聲（文字 `ping`），再 25 秒沒有回答就當斷了。
- 頁面 30 秒還沒做完：不回答，中轉站會告訴 AI「可能已經做了」。
- 要等的事（配對）先回 `{"later":true}`，答案之後用號碼送給 `window.__yoga2Remote.later`：Android 的橋當場回答時，整個頁面會停住。
- 雲端 AI 的問題用負的號碼，Wi-Fi 的用正的，回答不會送錯邊。
- 測試時指到電腦上的中轉站，用的是另一把 key，真的 key 不會送過去。

試過（2026-12-27，Pixel 7，開發版，中轉站是 MCPTunnelKit 的 `self/home.mjs`，開在 Mac 上）：自己拿到 key、登入碼、AI 登入、`get_state`、上課和暫停、安靜 70 秒還連著、中轉站重開後自己接回、離開畫面和關掉時 AI 聽到原因、「刪掉這個連線」後 AI 要重新登入。沒有試過：真的 Cloudflare、商店版。個人中轉站（0.20.130，Pixel 7 英文、OnePlus 中文）：每一種貼錯的說明、配對、AI 登入、關掉再打開、刪掉；選單在 Pixel 7 直的橫的都看過。沒有試過經過 ngrok 的真網址。

## 網頁版：WebMCP 和雲端 AI

ChengYeh，2026-12-27（#2784）：「用 WebMCP」「iPhone web 怎麼辦」「做經過你的主機轉」「WebMCP/跟主機都給選」。後來主機那條改成雲端中轉站（「所以整个 UI 上面就是云端中转站跟个人中转站」，#2898）。

選單「AI 模式」三選一：這台裝置上的 AI、這個瀏覽器裡的 AI（WebMCP）、雲端 AI（經過雲端中轉站）。指令、同意畫面、相機和麥克風、AI 圖示、「外部 AI 正在看相機」的標示，都是 App 用的那一份。

| | WebMCP | 雲端 AI |
|---|---|---|
| 誰連得進來 | 這個瀏覽器裡的 AI；你裝的擴充功能也可能用得到 | 用登入碼放進來的 Claude、ChatGPT、Codex |
| 資料經過誰 | 那個 AI 和它的公司 | 先經過開發者在 Cloudflare 的中轉站，再到那個 AI 和它的公司。中轉站不存內容、不記 |
| 哪裡能用 | 有 WebMCP 的瀏覽器：現在只有 Chrome 在試用 | 有新一點瀏覽器的都可以，iPhone 也可以；不用配對，每個瀏覽器自己拿一把 key |
| 不能用時 | 開關是灰的，寫：這個瀏覽器沒有 WebMCP（iPhone 另外寫） | 打開後寫原因：連不到中轉站，或現在不收新的連線 |
| 關掉 | 按開關，指令馬上從瀏覽器拿掉 | 按開關，馬上掛斷 |

- **開關只到這個分頁關掉為止**（App 是一直記住）。換課程會重新載入頁面，那時自己接回去，不用再同意。關掉的分頁重新打開、複製分頁、整個瀏覽器還原，都是關著，要開就再問一次同意（`devices/platform/tab-visit.js`）。
- **換一種**：先關掉原來的，相機和麥克風也關，再出現新的那一種的同意畫面。按「取消」就兩種都關著。
- **AI 圖示**：第一次按，或上次用的那一種現在不能用，就打開選單讓人選；不然出現上次那一種的同意畫面。
- **雲端 AI 只有網頁在畫面上時連得到**，切到別的分頁就掛斷，回來自己再連。WebMCP 不會斷，但是網頁在背景時相機關著、課停著：看 `get_state` 的 `window_hidden`。
- 沒有選雲端 AI、沒有同意的人，網頁不會連中轉站。

### 網頁版的個人中轉站（#2808）

ChengYeh 2026-12-28（經工頭）：網頁版的選單也要看得到個人中轉站的安裝，跟 App 一樣；頁面上要老實寫，不要讓人以為網頁一定連得上。

- 選單和 App 一樣：「經過哪裡」選個人中轉站，下載連結（固定 relay-v0.4.0），貼「網址 配對碼」，按「連上」；連上之後一樣有加到 Claude、登入碼、「允許」選數字（`asks`）和刪掉這個連線。網頁沒有相機掃 QR code 的按鈕。
- 配對照 MCPTunnelKit docs/PROTOCOL.md 1（`src/devices/net/own-relay.js`，和 `ios/Yoga2/OwnRelay.swift` 同一套檢查和證明）；配對碼不送出去。key 存在這個瀏覽器，連同配對的網址，只送到那個網址。
- 個人中轉站 0.4.0 認得 `https://wangchengyeh.github.io` 這個來源（`webOrigins`），配對的預檢也收 `ngrok-skip-browser-warning`，所以中轉站這邊不用改。
- **免費 ngrok 的網址很可能連不上**：對瀏覽器的要求，ngrok 免費版先回它自己的警告頁。配對的 `fetch` 可以加跳過的標頭；瀏覽器的 WebSocket 不能加標頭，所以接上之後的那條線很可能過不去。2026-12-28 只用 curl 試過（帶瀏覽器 User-Agent 的 GET 和 WebSocket 升級都回 `200 text/html`），還沒有在網頁上真的連過。選單裡寫在「個人中轉站」下面（`#cloud-own-web`）；用 ngrok 免費網址、從來沒連上過時，狀態列也這樣說。Cloudflare Tunnel、自己的網域、ngrok 付費版沒有這一頁。App 不受影響（原生程式可以加標頭）。

### WebMCP

這個標準很新，還在改。2026-12-27 查到的：

| 來源 | 寫什麼 |
|---|---|
| [規格草案](https://webmachinelearning.github.io/webmcp/)（[原始檔](https://github.com/webmachinelearning/webmcp/blob/main/index.bs)，2026-12-24 改過） | `window.toolManager.registerTool({ name, execute, naturalLanguageProperties })`；用 `AbortSignal` 拿掉 |
| [Chrome 的說明](https://developer.chrome.com/docs/ai/webmcp)、[怎麼寫指令](https://developer.chrome.com/docs/ai/webmcp/imperative-api)、[安全](https://developer.chrome.com/docs/ai/webmcp/secure-tools) | Chrome 149 起的試用（origin trial）是 `document.modelContext.registerTool({ name, description, inputSchema, annotations, execute })`；160 起多一個 `waitForToolsUntil` |

兩種寫法都認得（`src/devices/platform/web-mcp.js`），先看新的，沒有再看 Chrome 現在的；都沒有就是不能用，不會出錯。指令全部登記成功才算開，少一個就全部拿掉。回答是 MCP 的格式（`content`、`isError`）；瀏覽器裡的 AI 會不會把裡面的圖當成圖看，標準沒有寫。Chrome 建議每次回答不超過 1500 字，`get_context` 這類會超過。

**試用已經加入**（ChengYeh 2026-12-27 登記）：網址 `https://wangchengyeh.github.io`，**2027-05-25 到期**。試用碼放在 `src/devices/platform/web-mcp-token.js`，只有這一個地方；它本來就公開在網頁裡，不是秘密。到期前要由 ChengYeh 到 [Chrome 的 origin trials](https://developer.chrome.com/origintrials) 更新（要登入 Google、同意條款），再把新的碼放進去。過期後，只有自己打開 `chrome://flags/#enable-webmcp-testing` 的 Chrome 能用。

### 雲端 AI（經過中轉站）

```
Claude / ChatGPT / Codex ──https /mcp（OAuth）──▶ 雲端中轉站 ◀──WebSocket /api/remote/web（網頁主動連出）── 網頁
```

和手機那條同一個中轉站、同一個網址，但是網頁有自己的 key 和登入：登入碼是哪裡顯示的，AI 就操作哪裡。手機和網頁可以同時連著。打開的方法和 [App 一樣](#第一次設定)，不用配對。

| 怎麼保護 | 內容 |
|---|---|
| 別的網站 | 中轉站只收 `Origin` 是 `https://wangchengyeh.github.io` 的網頁，別的 403。這只擋得住瀏覽器裡的網頁，擋不住自己寫的程式，所以真正的門是 key |
| key 怎麼送 | 瀏覽器的 WebSocket 不能帶 `Authorization`，所以 key 是連上後的第一句話。網址裡只有裝置的編號 |
| key 放在哪 | 瀏覽器的 `localStorage`。同一個網址（`wangchengyeh.github.io`）下別的網頁也讀得到，瀏覽器沒有辦法像鑰匙圈那樣收 |
| key 被拿走會怎樣 | 佔走這條線（原來的網頁會關掉，寫「另一個分頁接手了」），或拿登入碼讓自己的 AI 登入，之後你的網頁連上時那個 AI 也用得到；選單會寫誰登入過。相機仍然要你自己按、再同意 |
| key 怎麼結束 | 90 天沒用就作廢；「全部登出、換 key」把 key 和登入一起換掉；「刪掉這個連線」全部刪掉 |
| 網頁連去哪 | 中轉站的網址寫在程式裡，不從檔案讀。別的網址上的網頁不連；這台電腦上的網頁只連 `?relay=127.0.0.1:<埠>` 指定的測試中轉站 |

## 測試

網頁版：`tests/web-remote.test.js`（兩種 WebMCP 的寫法、同意、換一種、線、拿 key、刪掉、中轉站不收時怎麼說）。

雲端的部分：`tests/remote.test.js`、`tests/remote-native.test.js`、`tests/remote-cloud-line.test.js`、`tests/android-relay.test.js`；中轉站自己的測試在 MCPTunnelKit。手機到中轉站那一段：App 用 `--self-test self-test.json --mute --relay 127.0.0.1:<埠> --hold <秒>` 開（模擬器），加 `--relay-delete` 會再試「刪掉這個連線」（中轉站不在、回來；看 `Documents/test-relay.txt` 關開中轉站的是跑測試的腳本），或 `--relay-trial` 走真的中轉站（自己用的版本，手機也可以）。

`tests/remote.test.js`（指令、說明、REST、兩代 MCP、開關）、`tests/remote-native.test.js`（在 Mac 上把 `RemoteGuard.swift` 編起來跑）。收發本身由 iPhone App 的自我測試走一遍（`ios/test.sh`，`--remote` 只跑這一項）：關著沒有回應、打開後沒有 key 被拒絕、有 key 能做、再關掉又沒有回應。模擬器裡用 127.0.0.1 當它的 Wi-Fi（Mac 的防火牆會擋住從 Wi-Fi 位址進來的），所以真的 Wi-Fi 那一段只有手機上試得到。

電腦（issue 2783）：

- Mac：`mac/test.sh --remote`（不出聲，晚上也可以跑），和 iPhone 是同一份檢查（`ios/Yoga2/RemoteCheck.swift`），再加兩項：畫的相機開著，打開開關時真的關掉；縮到最小照樣回答。`--hold <秒>` 讓它開著，這台 Mac 上的 curl 或 Claude Code 可以連進去；位址和 key 那段時間放在 `~/Downloads/Yoga2-self-test/test-remote.json`。這份檢查會自己按同意，所以只編進 `mac/test.sh` 建的那一個，發佈的 App 裡沒有。
- Windows：`dotnet run --project windows/Tests/RoundGateTest.csproj` 把 server 真的開起來、連進去試，Mac、Linux、Windows 都能跑（`windows/Tests/RemoteTest.cs`）。橋（`RemoteBridge.cs`）、DPAPI、防火牆那一問，要真的 Windows 才試得到。
- `tests/desktop-remote.test.js`：Mac 選網路卡和存 key 的程式編起來跑；兩邊怎麼接起來從程式讀。
