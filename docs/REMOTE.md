# 讓 AI 操作（REST 和 MCP）

兩種連法，指令是同一份：**同一個 Wi-Fi**（下面第一部分，issue 2271）和**雲端的 AI**（[Claude 和 ChatGPT 的 connector](#雲端的-aiclaude-和-chatgpt)，issue 2297）。

App 裡有一個小 server，讓使用者自己的 AI 操作 App：上課、走小鎮、移動鏡頭、讓教練說話、看 3D 畫面。issue 2271。iPhone 和 Android 有；網頁版和 Mac、Windows 沒有。

## 打開之前，先講明所有資訊都會給外部的 AI

ChengYeh（2026-12-25）：「開啟時必須講明，所有資訊都給外部LLM」「可以把所有的資料都給AI, 包含相機畫面」。

兩種連法都一樣：每次從關到開，先出現說明（`#ai-consent`），按「同意並開啟」才會開；按「取消」就維持關著。原生端要收到同意的記號才開（`RemoteGuard` 的 `agreed`／`AGREED`、`src/devices/platform/ai-consent.js`），以前開著的人更新後是關著。說明的意思改了，記號就換一個號碼，每個人再問一次。

## App 和外部 AI：誰看得到、誰能開關

| | 平常（沒有外部 AI） | 外部 AI 連上時 | 誰能開關 |
|---|---|---|---|
| **3D 畫面**（教練和場景） | 只在手機上 | `screenshot` 拿一張 JPEG | — |
| **拍教練的鏡頭** | 程式自己運鏡，使用者用手指或說的調 | `camera`（特寫、全身、正面、左右、背面、拉近拉遠、升降、還原）、`camera_to`（自己填角度和距離），上課、表演、小鎮都能用，跟著她走；換地方自動還原。現在的角度和距離在 `get_state` 的 `view`：`turn` 繞著她幾度（0 正面、90 她的左邊）、`up` 比她的眼睛高幾度、`distance` 幾公尺 | 使用者，或 AI |
| **相機畫面**（使用者本人） | 只在手機上算姿勢，不存、不送 | `camera_picture` 拿一張 JPEG；拿的時候畫面上寫「外部 AI 正在看相機」。相機沒開就回答沒開，不給舊的 | 打開：只有使用者自己按。關掉：使用者，或 AI 用 `camera_off` |
| **姿勢** | 在手機上算，給提醒和分數用 | `get_pose`：關節、分數、提醒的話；這堂課的紀錄在 `get_context` | 跟著相機 |
| **嘴巴有沒有在動** | 看到嘴巴在動才聽（[VOICE.md](VOICE.md)） | 不變 | 跟著相機 |
| **App 的麥克風** | 聲音轉成字，做口令和回答；錄音不存 | AI 拿得到**辨識出來的字**（`get_talk`），拿不到錄音 | 外部 AI 一來就先關著；使用者，或 AI 用 `set_microphone` 再打開。別的 App 在通話時、相機關著時 AI 開不了（後者會連相機一起打開） |
| **外部 AI 自己的麥克風** | — | 是那個 AI 的 App 在聽，和 Yoga 無關 | 在那個 AI 的 App 裡 |
| **教練的聲音** | 口令、提醒、回答 | 只有一個聲音：AI 要說的話用 `say` 交給教練，`is_speaking` 問她講完沒 | 使用者，或 AI 用 `set_sound`（`coach`） |
| **音樂和音效** | 表演、跳舞時的配樂 | 不變 | 使用者，或 AI 用 `set_sound`（`music`） |
| **App 自己的 AI**（本機） | 在手機上回答和給提醒 | 還是照常；兩邊會搶著回答時，AI 用 `set_local_ai` 關掉它 | 使用者，或 AI |
| **課程、設定、裝置** | 在手機上 | `get_context` 一次給齊 | `set_option` 等 |

AI 動過的麥克風、聲音和本機 AI，在開關關掉、AI 十分鐘沒有動靜，或 App 被系統關掉後重新打開時，會還原成使用者原來的樣子；使用者中間自己改過的不動（`createBorrowed`）。

**不給**：key、密碼、登入資料、麥克風的錄音。錄音不給是因為 Claude 的文件只寫了收文字和圖，ChatGPT 的沒寫能收聲音，給了也聽不到。

### 本機 AI 和外部 AI 的差別

| | App 自己的 AI | 外部 AI（Claude、ChatGPT） |
|---|---|---|
| 在哪裡跑 | 手機上，資料不離開手機 | 那家公司的雲端 |
| 拿到多少 | 精簡：現在的姿勢、這個動作、最近幾句話（它一次讀得下的很少） | 完整：`get_context` 給整堂課、姿勢紀錄、說過的話、設定 |
| 看得到畫面嗎 | 看不到，只有關節的數字 | 看得到相機和 3D 畫面 |
| 適合 | 上課中馬上提醒、離線也能用 | 看整堂課、給長一點的建議、操作 App |

`get_context` 內容長，每頁約 2 萬字（Claude 的 App 單次約 15 萬字，Claude Code 約 2.5 萬 token；ChatGPT 沒有寫上限），有下一頁時回答裡有 `next`，不會默默截斷。之後用 `since` 只拿新的。姿勢每 2 秒記一筆，和說過的話都只放在記憶體，開關一關就清掉（`src/flow/remote-diary.js`）。

## 使用者怎麼開

1. ⋯ →「語音與 AI」→「AI 模式」選「讓 Claude 或 ChatGPT 操作（MCP）」，下面才會出現「讓 AI 操作（同一個 Wi-Fi）」，把它打開。預設關著；打開後會記住，⋯ 上有一個綠點。
2. 按「複製連線資料」，貼給自己的 AI。裡面有位置、key 和「先讀 `/agent.md`」。
3. 不用了就關掉；key 給錯人就按「換一把 key」，舊的馬上不能用。

手機沒連 Wi-Fi 時沒有位置，「複製連線資料」按不了，那一行字會說要先連上 Wi-Fi。只有同一個 Wi-Fi 裡的 AI 連得進來：跑在自己電腦上的可以，跑在雲端的不行。

App 要在畫面上才連得到；手機鎖住或切走就停，回來自己再開。

## 只有一個聲音

ChengYeh（2026-12-25）：「你负责听，然后把想要做的事情交给 App。你开口的部分交给 App 开。」連上的 AI 只負責聽；要對使用者說的話用 `say`，由教練說，排在她自己的話後面。`is_speaking` 問她現在有沒有在講話。有 AI 連上時，她的聲音照使用者的開關，AI 可以用 `set_sound` 把教練說話和音樂分開開關；`get_state` 的 `sound` 說現在各自開著沒。

## 和別的 App 的聲音

ChengYeh（2026-12-26）：「我们应该要支援整个是混音的」。使用者可能一邊和別的 App 通話，一邊用 Yoga。

- 教練說話、音樂、音效一律和別的 App 混音，不要別的 App 停下來。
- 麥克風的順序：**別的 App 的通話 → 連上的 AI → Yoga 自己**。通話時 Yoga 不聽，畫面上會說；通話結束自己恢復，使用者的開關不變。`get_state` 的 `call_elsewhere` 說現在是不是這樣。
- 外部 AI 來的第一個要求，App 的麥克風就關起來（只關一次；之後 AI 打開的、使用者自己按的都算數）。
- iPhone 不告訴 App 別人是在通話還是在放不能混音的聲音（例如音樂 App），所以兩種都當通話，Yoga 先不聽。
- 沒有要說的話、也沒有在聽的時候，App 不佔用聲音。iPhone 由 `ios/Yoga2/SoundSession.swift` 一個檔案管，網頁那一半是 `src/devices/platform/sound-session.js`。

## 介面

每個要求都帶 `Authorization: Bearer <key>`。

| | 做什麼 |
|---|---|
| `GET /agent.md` | 給 AI 的完整說明，從指令清單產生 |
| `GET /tools`、`POST /tools/<指令>` | 全部指令；做一個指令，內容是參數的 JSON |
| `GET /state`、`/lessons`、`/levels`、`/screenshot` | 現在、課程、關卡、3D 畫面（JPEG，長邊最多 1024） |
| `GET /context`、`/pose`、`/talk`、`/camera` | 完整資料、姿勢、說過的話、相機畫面（JPEG，長邊最多 768） |
| `POST /mcp` | MCP，Streamable HTTP，回答一律是 JSON，不開串流、沒有 session |

MCP 接兩代：[2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http)（每個要求自己帶版本，`server/discover`）和 2025 的三版（先 `initialize`）。用 Claude Code 接：

```
claude mcp add --transport http yoga http://<手機的位置>:47200/mcp --header "Authorization: Bearer <key>"
```

指令只有一份清單，在 `src/flow/remote-commands.js`；REST、MCP 和說明都從它來，加指令只改那裡。每個指令走的路和按按鈕、說口令一樣；小鎮和關卡的直接用教練原本的工具（`src/coach/talk/coach-tools.js`）。

**不開放**：打開相機、回報問題（會公開上傳）、刪除或上傳使用者的東西、拍照存檔、房間裡的選擇（會放走寵物、移除造型）、這個開關和 key。

## 怎麼保護

| 規則 | 在哪 |
|---|---|
| 預設關著，只有使用者能開 | iPhone `ios/Yoga2/RemoteServer.swift`；Android `RemoteBridge.java` |
| 只收同一個 Wi-Fi：從 Wi-Fi 的位址進來、對方在同一個網段。行動網路、VPN、別的網段不收 | `RemoteGuard.onWiFi` |
| 帶 `Origin` 的（瀏覽器裡的網頁）和 `Host` 不是這支手機位置的，403 | `RemoteGuard.refuses` |
| 沒有 key 或不對，401，內容不讀 | 同上 |
| key 在手機上產生（約 128 位元），只存在這支手機：iPhone 在鑰匙圈，Android 在 App 自己、不會備份也不會搬到新手機的資料夾（`getNoBackupFilesDir`）。不進日誌、除錯包和截圖；頁面上蓋著，按了才看得到 | `RemoteKey`、`src/devices/platform/remote-switch.js` |
| 標頭最多 16 KB、內容 64 KB、同時 8 個、每個 30 秒 | `RemoteGuard`、`RemoteServer` |

兩支手機的規則是同一套，各寫一份：`ios/Yoga2/RemoteGuard.swift` 和 `android/…/RemoteGuard.java`，改一份就要改另一份。Android 的測試真的把 server 開起來、連進去試（`tests/java/RemoteServerTest.java`）；真手機用 `scripts/android-remote-test.mjs`。Android 關掉開關或離開畫面時，正在連的也馬上切斷。

**知道的限制**：是 http，沒有加密：同一個 Wi-Fi 裡有心的人看得到 key，**也看得到經過的相機畫面和說過的話**，所以只在自己的 Wi-Fi 開。經過主機的那條路有加密。

## 原生端和頁面怎麼接

原生端只有開關、key、Wi-Fi 的規則和收發，不懂指令。

- 頁面 → 原生：`look`、`on`、`off`、`new-key`，回 `{ on, address, key, problem }`。iPhone 是 `messageHandlers.yoga2Remote`；Android 是 `Yoga2RemoteNative.ask(字, 打的字, 號碼)`，回 JSON 文字；回 `{"later":true}` 的，答案之後照號碼送到 `window.__yoga2Remote.later`。
- 原生 → 頁面：`await window.__yoga2Remote.handle({ method, path, headers, body })`，回 `{ status, type, body, base64?, headers? }`。`headers` 的名字用小寫，不含 `authorization`。不能等 promise 的 WebView 叫 `handleFor(號碼, 要求)`，回答從 `Yoga2RemoteNative.answer(號碼, JSON 文字)` 來。
- 頁面還沒載好（包括換課程）：回 503；經過主機時，做指令的回答改成 MCP 的「正在載入，等 5 到 20 秒」（`isError`），AI 看得懂。

## 雲端的 AI（Claude 和 ChatGPT）

```
Claude / ChatGPT ──https /mcp（OAuth）──▶ 主機（report-server）◀──WebSocket（手機主動連出）── iPhone App，或 Android 開發版
```

手機不用在 Wi-Fi，行動網路也可以。只給主機的主人自己用：要先配對，而且 App Store 和 Google Play 版看不到這個開關（TestFlight 和兩邊的開發版才有）。

### 第一次設定

1. 主機的 Mac：`python3 report-server/cloud_remote.py on`，再 `python3 report-server/cloud_remote.py pair`，會印出配對碼（10 分鐘內用一次）。
2. iPhone：⋯ →「語音與 AI」→「AI 模式」選「讓 Claude 或 ChatGPT 操作（MCP）」→ 打開「讓雲端的 AI 操作」→ 輸入配對碼。
3. 在 Claude 或 ChatGPT 加一個自訂 connector：名稱填「Yoga 3D City」，網址在 App 同一區，按「複製網址」。網址是主機告訴 App 的，裡面沒有 key。有得選登入方式就選 OAuth。
4. 登入頁會要登入碼：在 App 按「登入碼」，5 分鐘內輸入。在同一支手機上做也可以：先按登入碼、記下來，再切過去，App 到背景時碼還有效。ngrok 免費網址第一次會先出現一頁警告，按「Visit Site」。

| | 在哪裡加 |
|---|---|
| Claude | claude.ai → Customize → Connectors → Add custom connector。OAuth client 選「Claude's OAuth client」 |
| ChatGPT | chatgpt.com/plugins → ＋ → Add custom MCP server。2026-12-25 查到的說明只寫 Business、Enterprise、Edu 可以用；Plus 和 Pro 沒有寫 |

### 關掉

- App 關掉開關：手機掛斷，AI 只會收到「手機現在連不到」。
- App 按「全部登出、換 key」：所有 AI 都要重新登入，手機的密鑰也換掉。
- 主機 `cloud_remote.py off`：這些網址全部變成 404，手機也連不進來。

### 怎麼保護（`report-server/cloud_remote.py`）

| 規則 | 內容 |
|---|---|
| 沒有密碼 | 登入要手機上的登入碼：5 分鐘、用一次、錯 5 次作廢。App 切到背景時還有效，因為在同一支手機上登入就得離開 App |
| OAuth 2.1 | PKCE 只收 S256；存取權杖 1 小時，更新權杖 90 天、每次換新，舊的再用就整組作廢 |
| 導回的網址 | 只有 claude.ai、claude.com、chatgpt.com 官方文件寫的；所以不用去抓別人給的網址，也不用存註冊資料 |
| 只有一個網址 | 只在 ngrok 固定網址上有，臨時的 Cloudflare 網址上是 404 |
| 存什麼 | `~/.yoga2/cloud-remote.json`（只有自己讀得到），只有雜湊值。日誌只寫路徑，不寫後面帶的東西 |
| 手機 | 密鑰在鑰匙圈；只收 `POST /mcp`；開放的項目和 Wi-Fi 一樣 |

主機看得到經過它的內容（指令、回答、相機畫面），不存也不記。它不懂指令：MCP 的回答都是手機的；手機不在時，AI 剛連上會問的那幾句用手機上一次的回答，做指令就說手機連不到。

登入的規則照官方文件：[Claude](https://claude.com/docs/connectors/building/authentication)、[ChatGPT](https://developers.openai.com/apps-sdk/build/auth)。ChatGPT 不接受固定的 key，所以兩邊都用 OAuth。

## 用我的 Mac 當 AI

ChengYeh（2026-12-25）：App 需要外部 LLM 時，全部導向他的 MacBook，由 Mac 當他的 LLM 服務。方向和上面相反：不是 AI 來操作 App，是 App 去問 AI。只有 iPhone 的開發版和 TestFlight，還有 Android 的開發版，跟「讓雲端的 AI 操作」用同一條線、同一次配對。

**AI 模式**（`src/flow/ai-mode.js`），人（2026-12-25）：「有多種模式：mcp or 導向我的LLM」。三種選一種：

| 模式 | 誰想 | 誰操作 App |
|---|---|---|
| 手機的 AI（預設） | 手機上的小模型 | App 自己的規則和小模型 |
| MCP | Claude 或 ChatGPT，在它們自己的 App 裡說 | 它們，經過同一個 Wi-Fi 或雲端；各有自己的開關 |
| 我的 LLM | Mac 上的 Claude，對 Yoga App 說 | App 照它的回答做 |

一次只有一種，不會有兩個 AI 搶著操作。換模式時，前一個馬上斷開，它關掉的麥克風和本機 AI 還原；選了「我的 LLM」，已經登入的 Claude、ChatGPT 會被 App 拒絕（403，說明原因），登入還在，切回 MCP 就能再用。切到 MCP 不會自己打開，要按那個開關、看過同意才開。

一句話怎麼走：

1. 固定口令（暫停、慢一點、去第 2 關），和畫面上的按鈕用講的（打開相機、截圖、回報問題和接著的那一句），先由 App 的規則做，**不送出去**。上課、表演、小鎮都一樣。
2. 其他的話，加上 App 的狀態、姿勢、最近 8 句話和指令清單，沿手機打給主機的 WebSocket 送出（`src/flow/mac-ai.js`、`CloudLink.swift` 的 `cloud-ask`）。問到自己的姿勢或樣子（「我的背有直嗎」「我蹲得夠低嗎」「哪裡做錯了」「你看得到我嗎」）才附相機畫面；「想去看海」、說到痛的（「我腰痛可以做嗎」）不附。
3. 主機交給 Mac 上的 Claude Code（`report-server/mac_llm.py`），它回一個 JSON：教練要說的話，和要做的指令。
4. App 用外部 AI 那一份清單（`remote-commands.js`）檢查每個指令再做，話由教練說。

Mac 沒開或在睡、超過 20 秒、額度用完或沒登入：教練說一次原因（線已經斷了、沒有送出去的那一句也說），改由手機的 AI 回答；Mac 又答過一次之後再斷，才再說。連不到、額度用完、沒登入時，一分鐘內不再試。

issue 2338。

### 為什麼 LLM 不直接呼叫指令

交代的寫法是讓 LLM 用現有的指令操作 App。改成「它只寫要做什麼，App 來做」，因為：

- **它一個工具都沒有**，讀檔、跑程式、上網都做不到，不用靠權限擋。話或圖裡有人叫它做壞事，最多也只是一句話，或清單裡的一個指令。
- 一句話只要問一次；讓它呼叫指令，要來回兩三次。

### 怎麼保護

| 做法 | 在哪裡 |
|---|---|
| 只有配對過的那一支手機：走它的 WebSocket，沒有另外開網址 | `cloud_remote.py` `serve_phone` |
| 預設是手機的 AI；選「我的 LLM」時先看同一份同意說明 | `ai-mode.js` |
| 主機的開關預設關 | `mac_llm.py on`／`off` |
| 沒有工具、沒有 MCP、不讀這台 Mac 的設定和記憶、在空資料夾裡跑、不給主機的環境變數；啟動時看到它有任何工具就不用 | `mac_llm.py` `Claude` |
| 相機、麥克風和 App 的 AI，它不能開關 | `mac-ai.js` `NOT_HERE` |
| 同時一個問題；一句 500 字內；一小時 120 次、一天 600 次 | `mac_llm.py` |
| 不存、不記內容：不寫對話檔、不印、不進日誌；App 的紀錄只有代號和秒數 | `mac_llm.py`、`mac-ai.js` |

App 和 repo 裡沒有任何金鑰或登入資料。登入的是 Mac 上的 Claude Code，由使用者自己登入。

### 帳號的規定和額度（2026-12-25 查）

- **只能自己用。** Anthropic 不准產品讓它的使用者用 claude.ai 的登入或額度（[法律與合規](https://code.claude.com/docs/en/legal-and-compliance)、[Agent SDK](https://code.claude.com/docs/en/agent-sdk/overview)），帳號也不能給別人用（[消費者條款](https://www.anthropic.com/legal/consumer-terms)第 2 條）。所以只給擁有者配對的手機；要給別人用，必須改成 API key。
- **自己一個人這樣用，沒有明文准，也沒有明文禁。** 消費者條款第 3 條限制自動化存取，除非另外准許；Claude Code 的文件有腳本用的 `claude -p`，但也說訂閱的登入是給平常使用。這是我們的讀法，不是法律意見；要確定就問 Anthropic，或用 API key。
- **額度跟平常共用**：`claude -p` 算在方案的 5 小時和每週額度裡，跟 Claude 和 Claude Code 同一份（[說明](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan)）。原本說要改成另外計算，後來暫停了。
- `--bare` 不能用訂閱的登入，所以不用它。

### 換別的 LLM

`mac_llm.py` 的 `Claude` 類別有兩個方法：`ready(rules)` 先開好一個等問題的程式，`ask(program, message, picture, seconds)` 拿回文字。換 Codex 就再寫一個一樣的類別，交給 `MacLLM(llm=…)`；它也必須沒有工具。

### 打開

在主機的 Mac 上（Claude Code 要先登入：`claude auth login`）：

```bash
python3 report-server/mac_llm.py try      # 量一句話要幾秒，也看得出登入了沒
python3 report-server/mac_llm.py on       # 關掉：off
```

再到 App 的 ⋯ →「語音與 AI」→「AI 模式」選「我的 LLM（我的 Mac）」。配對沿用原來的，不用重新配對。

**Android**（2026-12-26，只有開發版；要上架的版本裡沒有這段程式，`src/release/…/CloudLink.java` 是空的）：和 iPhone 同一條線、同一套規則，雲端的 AI 和「我的 LLM」都走它。

- `CloudLink.java`（`src/debug`）：開關、key（放在不備份的資料夾）、斷了隔 1、2、5、10、30 秒再打、離開 App 就掛斷。`HostLine.java`：WebSocket，憑證一定要是主機的。
- 要等的事（配對、問 Mac）先回 `{"later":true}`，答案之後用號碼送給 `window.__yoga2Remote.later`：Android 的橋當場回答時，整個頁面會停住。
- 雲端 AI 的問題用負的號碼，Wi-Fi 的用正的，回答不會送錯邊。
- 測試時可以指到電腦上的主機：`adb reverse tcp:8791 tcp:8791`，啟動時加 `--ez selftest true --es cloudHost 127.0.0.1:8791`。這時用另一把 key，真的 key 不會送過去。

**真的 Claude 一句話幾秒**（2026-12-26，Mac 上直接問主機的程式，送的是 App 真的會送的指令清單，加上真的關卡和課程名單）：

| 問什麼 | 用哪個 | 秒數 |
|---|---|---|
| 說話，程式已經先準備好 | Haiku | 中位數 1.4（1.2 到 1.6，8 句） |
| 說話，剛開始第一句 | Haiku | 約 3 |
| 附相機畫面（用畫出來的人測，不是真人） | Sonnet | 4.0 到 6.6（5 句，不含啟動） |

原本要 5 到 11 秒，還有兩句超過 20 秒：它回答前先想 3 到 5 秒，現在關掉（`mac_llm.py` 的 `QUICK`）；Mac 很忙時（負載 100 左右）光啟動就等過 31 秒，這個沒辦法改，會退回手機的 AI。有圖時 Haiku 只照 App 的狀態說，沒看圖，所以改用 Sonnet。**還沒量**：從真的手機經過主機來回。

## 測試

雲端的部分：`report-server/test_cloud_remote.py`（關著、配對、登入碼、導回網址、權杖、手機不在、換 key、日誌）、`tests/remote.test.js`、`tests/remote-native.test.js`。手機到主機那一段在模擬器跑：App 用 `--self-test self-test.json --mute --cloud-host 127.0.0.1:<埠> --cloud-pair <配對碼> --hold <秒>` 開，連這台 Mac 上只給測試用的主機。

`tests/remote.test.js`（指令、說明、REST、兩代 MCP、開關）、`tests/remote-native.test.js`（在 Mac 上把 `RemoteGuard.swift` 編起來跑）。收發本身由 iPhone App 的自我測試走一遍（`ios/test.sh`，`--remote` 只跑這一項）：關著沒有回應、打開後沒有 key 被拒絕、有 key 能做、再關掉又沒有回應。模擬器裡用 127.0.0.1 當它的 Wi-Fi（Mac 的防火牆會擋住從 Wi-Fi 位址進來的），所以真的 Wi-Fi 那一段只有手機上試得到。
