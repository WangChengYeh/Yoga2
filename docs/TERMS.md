# 用語表

畫面上同一樣東西只用一個叫法（#1601）。新增文字先查這裡；這裡沒有的，加進來再用。

| 叫法 | 指的是 | 不要寫 |
|---|---|---|
| 小鎮 | 整個 3D 地圖、所有關卡所在的地方 | 練習空間、世界、城市（App 名稱 Yoga 3D City 除外） |
| 瑜伽館 | 上課的那一關（地點名稱） | 練習空間、教室 |
| 關卡、第 N 關 | 小鎮上的一棟建築和裡面的表演 | level、場館 |
| 教練 | Luna 或人換的教練 GLB | coach、角色 |
| 課程、一堂課 | 瑜伽館裡的一段帶練 | lesson |
| 課程包 | 人匯入的課程檔 | course pack |
| Tour | 從第 1 關開始，有課的關各走一次（人取的名字，issue 1389） | 闖關一輪 |
| Full Class | 在瑜伽館一堂接一堂上完每堂課（#2536） | Yoga、純瑜伽 |
| MV | 夜總會的歌一首接一首，只有歌、舞、運鏡和歌詞，不上課（人 2026-12-31 取的名字） | 音樂影片、派對模式 |
| AI 教練 | 回答人說的話的那個教練；平常是在裝置上執行的語言模型 | 聊天機器人、LLM |
| AI 模式 | ⋯ 選單裡選誰當 AI 的地方，三選一：下面三個 | AI 設定、模式 |
| 手機上的 AI（Mac、Windows：電腦上的 AI；網頁版：這台裝置上的 AI） | 第一種 AI 模式：在裝置上執行，不經過雲端 | 本機模型、離線 AI、手機的 AI |
| Wi-Fi AI | 第二種 AI 模式：同一個 Wi-Fi 的電腦上的 AI（Mac、Windows：這台電腦或同一個網路）操作 App。網頁版是「這個瀏覽器裡的 AI（WebMCP）」 | 讓 Claude 或 ChatGPT 操作（MCP） |
| 雲端 AI | 第三種 AI 模式：Claude、ChatGPT 從雲端操作 App | 讓雲端的 AI 操作 |
| 雲端中轉站 | 雲端 AI 的一種走法：經過開發者在 Cloudflare 的中轉站，打開就能用 | 主機、relay |
| 個人中轉站 | 雲端 AI 的另一種走法：經過使用者自己電腦上的中轉站，不經過開發者 | 自己裝的中轉站、自己的主機 |
| 讓 AI 操作 | 第二、三種合起來叫的名字：外部的 AI 可以操作 App，也拿得到它的資訊 | 遙控、連線模式 |
| 配對碼、登入碼 | 配對碼由自己的電腦產生，只要一次；登入碼由 App 產生，每次登入用新的 | 驗證碼、密碼 |
| 允許下載 AI 模型 | 下載模型的按鈕；大小由模型清單決定，寫在按鈕上 | 寫死的大小（2 GB 等） |
| 回報問題、回報這句 | 送到主機、公開成 GitHub issue 的兩個按鈕 | 送出意見 |

中文的畫面上，英文只用在 App 名稱（Yoga 3D City）和人自己取的 Tour、Full Class、MV；小標都用中文。
選 English 時的叫法：小鎮 town、瑜伽館 yoga studio、關卡 level、教練 coach、課程 class、動作 pose、停留 hold、課程包 course pack、AI 模式 AI mode、選單 menu、回報問題 Report a problem、建築公司 Builders、我的街區 My Block、我的造型 My looks、阿橘 Aju、阿中 Ajhong。拼法用美式（center、color、practice）。隱私權政策、支援頁和兩家商店的英文，寫到按鈕時用 App 英文畫面上的名字（`tests/store-texts.test.js`）。每一句在 `src/devices/language/en/`。
App 版的教練 Luna 是內建的，畫面不說「下載 Luna」。
