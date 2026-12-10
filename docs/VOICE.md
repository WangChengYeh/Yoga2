# 語音操作

兩種模式：

- **全部交給 AI**（Mac app，或網址加 `?voice=ai`）：每一句都交給 AI，不用固定規則。AI 從指令清單（`AI_COMMANDS`）選一個就**馬上執行**，不是指令就用說的回答。AI 只能做清單上的事。
- **網頁（手機）**：小模型常判斷錯，所以先用固定規則，AI 只補剩下的，而且先問再做（下面說明）。

## 全部交給 AI：實測

`npm run build && npm run qa:voice-ai`（`scripts/run-voice-ai-qa.mjs`）：真的 App（`?voice=ai`）、真的本機 AI，在 headless Chrome 裡一句一句輸入 `tests/voice-ai/cases.json` 的 34 句，看 AI 執行了什麼、App 畫面有沒有跟著變（速度、播放、視角、動作、相機、骨架、語音）。每句之前用 App 自己的按鈕回到同一個起點。`--models web` 是 Gemma 4（WebGPU）；`--models system` 是這台 Mac 的 Apple Intelligence，走 App 的原生 AI 介面、用 App 自己的 `SystemLLM.swift`。結果在 [voice-ai-results.md](voice-ai-results.md)。

2026-12-10：Apple Intelligence 對 30 句、沒有做錯事、一句約 1.5 秒；Gemma 4 對 29 句、做錯 1 句、一句約 1.3 秒。所以 App 有系統內建 AI 時先用它。

- 「做錯事」：執行了別的指令。「漏掉」：該做的事沒做，改成用說的回答。

## 網頁：固定說法先接

練習的人說一句話，app 依序這樣處理：

1. **語音轉文字**：瀏覽器的語音辨識；iPhone app 用 iOS 語音辨識（`ios/Yoga2/SpeechBridge.swift`）。
2. **固定說法**（`src/voice-intents.js`、`src/voice-controls.js`）：立刻執行，不用 AI、不用網路，舊手機也一樣。
   - 指令原文：開始、暫停、繼續、再一次、慢一點、慢兩倍、看側面、打開相機、全螢幕、基本課程二……（說「你會什麼」會念出來）。
   - 常見口語：「太快了我跟不上」→ 慢一點；「我累了想休息」「我膝蓋有點痛」→ 暫停；「剛剛那個沒看清楚」→ 再一次；「這個動作我不想做」→ 下一個動作；「畫面太小了」→ 全螢幕；「教練先不要講話」→ 停止語音；「速度正常就好」→ 一倍速。
3. **AI 判斷**（本機 AI 有開的時候）：固定說法聽不懂的短句，交給 AI 從同一份指令清單（`AI_COMMANDS`）選一個，或回答「無」。
   - 選到指令時，教練先問：「你是要『看側面』嗎？說『對』就照做。」15 秒內說「對／好／是」才執行，而且是照指令原文走第 2 步，所以 AI 能做的事和說指令原文一樣多，不會更多。
   - 回答「無」：當作聊天或提問，AI 教練用說的回答。
4. **AI 回答**：問題、聊天、動作要領。

## 為什麼 AI 要先問

下表是 2026-12-09 當時的 AI（Qwen2.5 0.5B，已換成 Gemma 4 E2B）在 Mac 的 Chrome（WebGPU）測 22 句的結果；Gemma 4 E2B 的 34 句結果見 [voice-ai-results.md](voice-ai-results.md) 與 [LiteRT-Mac-Test.md](LiteRT-Mac-Test.md)：

| | 句數 | 結果 |
|---|---|---|
| 固定說法接住 | 11 | 11 句都對 |
| 交給 AI | 11 | 對 5 句（2 句找到指令、3 句正確判斷是聊天），錯 1 句（「教練的骨頭線打開」→ 看正面），漏 5 句（變成 AI 用說的回答） |

只靠 AI 時，18 句只對 6～10 句，還會做錯事（「速度正常就好」→ 慢一點、「太快了」→ 快一點）。所以常見說法用固定規則，AI 只補剩下的，而且先問再做。

不交給 AI：超過 40 字的話、單獨一個「對」。換課程、回報問題、選檔案、刪除等仍需要原文或點按。

## 娛樂模式：叫教練走路、轉身、跳舞

右上「娛樂模式」按鈕，或說「打開娛樂模式」，或做完一節課（⋯ 選單「做完一節自動進入娛樂模式並跳舞」，預設開），教練就離開瑜伽墊，在草地地圖上走動；說「離開娛樂模式」或再按一次按鈕，教練回到墊子、課程照舊。只有在娛樂模式裡，說話才會移動教練；練習時的 AI 和指令不變。

教練能做的事是一組工具（`src/coach-tools.js`，MCP 的格式：`name`、`description`、`inputSchema`）：

| 工具 | 參數 | 範圍 |
|---|---|---|
| `walk` | `direction`：forward／backward／left／right（教練自己的方向），north／south／east／west（地圖方向）；`distance_cm` | 10～2000 公分 |
| `turn` | `direction`：left／right；`degrees` | 5～1080 度 |
| `face` | `direction`：north／south／east／west | |
| `jump` | `times` | 1～10 |
| `dance` | `style`：happy／arms／spin；`seconds` | 2～30 秒 |
| `camera` | `action`：closer／farther（每次約三成）、front／side／back（從教練的正面、側面、背面看） | 1.2～14 公尺 |
| `back_to_mat`、`stop` | 無 | |
| `set_play_mode` | `on` | 只在 `window.__yoga2Tools` |

一句話怎麼變成動作：

1. 固定說法先接（不用 AI）：「向左轉九十度」「往前走兩公尺」「向東走三步」（一步算 60 公分）「轉半圈」「跳三下」「跳舞」「回到瑜伽墊」「停下來」，鏡頭「靠我近一點」「再近一點」「拉遠一點」「從側面看」，用「然後／再」接起來最多三步。中文數字（九十、一百二十、兩）和阿拉伯數字都可以，沒說距離算 1 公尺、沒說角度算 90 度。
2. 其他說法交給 AI：AI 回一行指令（`walk east 300; jump 2`，最多三步、32 個 token、溫度 0），程式檢查每個參數、超出範圍就夾回去；看不懂或回「無」就當聊天。
3. 教練照順序做：走路時兩腳交替擺動、步伐和速度配合（每秒 0.9 公尺），轉身每秒 180 度，跳一下 0.7 秒；地圖邊界外走不出去。

方向：教練一開始面向鏡頭，所以「教練的左邊」是畫面的右邊；「北」在畫面裡面，地圖四邊有「北南東西」的牌子。

頁面上的其他 AI 也可以用同一組工具：`window.__yoga2Tools.list()` 列出工具（娛樂模式關著時只有 `set_play_mode`，打開後才有教練的工具），`window.__yoga2Tools.call('walk', {direction: 'east', distance_cm: 300})` 執行，`window.__yoga2Tools.state` 是教練的位置（公尺）和朝向。

測試：

- `node scripts/run-voice-ai-qa.mjs --play --models system,web`：句子在 `tests/voice-ai/play-cases.json`，看 AI 換成的指令對不對。
- `node scripts/run-e2e-video.mjs`：從聲音到動作一次跑完並錄成 mp4（`test-results/e2e/yoga2-e2e.mp4`）。Mac 用 `say` 唸出句子，Mac 的語音辨識（SpeechAnalyzer，免授權、在本機）聽成文字，再交給 App 的語音框；AI 是 Apple 內建 AI。先做完整節瑜伽（中間說兩句調速度），課程結束自動進入娛樂模式跳舞，再說走路、轉身、鏡頭、跳舞、回墊子、離開。每一步檢查教練最後的位置、朝向、鏡頭距離，結果在 `result.json`、`SUMMARY.md`。
