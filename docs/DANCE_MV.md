# 原創舞曲創作、唱歌對嘴與 3D 夜總會 MV 製作流程

更新日期：2027-01-01。這份文件記錄怎麼從零創作**原創帶人聲演唱的華語／英文舞曲**、量測精準 BPM 與真唱歌詞時間軸、把 Yoga2 既有的 12 支 3D 舞步精準鎖拍串成段落編舞、驅動 **Luna / 大肥魚（或任何自訂 GLB）唱歌對嘴**、打包進 App 內建夜總會歌單，並輸出 **1080×1920 直式 Full HD 有聲 MV（MP4）** 上架 Google Drive 與 YouTube Shorts。

> 所有詞曲均為 100% 原創、透過 Gemini API Paid Tier（`lyria-4`）一次性生成，不含任何他人歌曲或未授權歌聲模型；API 金鑰保存在本機作業系統鑰匙圈，不進 repo。

---

## 一套系統，三種放法（人 2027-01-01）

人的原話：「把所有的MV 都交給Gemini 負責」「要是同一套系統」「跟夜總會是同一套系統」「為什麼鏡頭需要兩套？」「同一個app 還弄兩套」。

夜總會是底。App 的 **MV 模式**和上傳 YouTube 的 **MV**，是夜總會的兩種放法，不是旁邊另外的東西。歌的資料、舞、對嘴、鏡頭、字幕、舞台各只有一份，改一個地方三邊一起變；要加東西就加在那一份。全部歸 Gemini。

| 檔案 | 是什麼 |
|---|---|
| `src/shows/nightclub.js` | 每首歌的資料：BPM、第一拍、段落、歌詞、定點 `keyPoses` |
| `src/venues/nightclub.js` | 舞台、燈、光束、飄的光點、紙片 |
| `src/show-kit/dance-party.js` | 派對和 MV 模式：歌單、段落接成舞步（`songDanceAt`）、對嘴、字幕、面板 |
| `src/show-kit/mv-camera.js` | 一首歌的哪一秒是哪個鏡位 |
| `src/coach/watch/sing-mouth.js` | 對嘴 |
| `scripts/render-dance-mv.mjs` | 算 YouTube 的影片 |
| `scripts/nightclub-job.mjs` | 客製舞曲的製作 |
| `tests/mv-mode.test.js`、`tests/buildings/nightclub.test.js`、`tests/sing-mouth.test.js`、`tests/dance*.test.js` | 測試 |

**還沒合成一份的**：派對的鏡頭寫在 `dance-party.js`，算圖的鏡頭、舞步接法、光圈和字幕寫在 `render-dance-mv.mjs`，都跟上面那一份重複。逐項的清單和做完的標準在 #3040。要改鏡頭或字幕，先把它們合起來，不要三邊各改一次。

### 鏡頭前面不擋東西

教練前面不能有場地的東西，這是每首歌的基本檢查（[RULES.md](RULES.md)「基本檢查」）：每首歌的每個鏡位，直的和橫的，「3D 相機遠近」每一種（0.25 到 4 倍），每位教練，手指轉過也算；派對、MV 模式、算出來的影片都一樣。舞台上會擋到的有五種：飄的光點（離中間 4.6–5.3 公尺繞圈）、彩色光束、紙片、沙發和桌子（3.3 公尺外）、圍繩。

量的程式是 `mv-shots.mjs`（放在 `scripts/`），現在在分支 `claude/mv-clear-shots`，還沒進 `main`；那個分支也有做到一半的修法。不用先 build，有 Chrome 就能跑（`CHROMIUM_BIN` 可以指定）：

```bash
node scripts/mv-shots.mjs --coach luna,man,orange,da-fei-yu --zoom 1,2,4              # 每首歌、每個鏡位、直橫
node scripts/mv-shots.mjs --coach luna --zoom 1,2 --turn 0,1.15,-1.15 --step .1       # 手指轉過；光點飛得快，最後一次看密一點
```

它印出歌、第幾秒、被什麼擋、蓋住她多少，最嚴重的畫在 `test-results/mv-shots/`；有一個被擋就以 1 結束。進了 `main`，完整測試自己會跑它（`scripts/basic-checks.mjs`）；在那之前，完整測試這一項寫「還沒有這支檢查（Gemini）」，不算過。

### 每首歌訂自己的定點

`keyPoses: [['指天', 32.4], …]`（`[動作名稱, 第幾秒]`，照時間排）寫在 `src/shows/nightclub.js` 那首歌的資料裡，跟 `bpm`、`sections`、`lyrics` 放在一起。每個段落至少一個，定格（`freezeBeat`）和結尾一定要有；轉身、踢腿、蹲低、手貼身體的優先。外型的檢查讀它，四位教練都跑，不另外寫檢查。現有八首還沒有，新的歌沒有就不過。外型要修，開 `[ChatGPT]` 的 issue。

### 每首歌有自己的背景（`backdrop`）

每首新歌都必須在 `src/shows/nightclub.js` 宣告自己的 `backdrop`（對應 `src/venues/nightclub.js` 的獨立舞台布景與燈色），而且**照歌切換、不跟著段落內換舞步跳動**；派對模式、App MV 模式與 `scripts/render-dance-mv.mjs` 全部共用同一份 `backdrop` 欄位（客製歌與無歌舞步依 `STYLE_BACKDROP` 對應最接近的背景）。所有背景物件共用舞台、地板與四盞燈（不額外加燈）、放在教練後方通過 `seen()` 鏡頭防遮擋檢查，並透過 `tests/nightclub-backdrops.test.js` 強制驗證。

---

## 現有內建歌單與成品總覽（共 12 首原創舞曲）

![大肥魚 V4.2 對嘴版《City Flow》1080×1920 3D 夜總會 MV 八格抽幀驗收](images/da-fei-yu-english-mv.jpg)

![Luna《霓虹心跳》1080×1920 3D 夜總會 MV 靜幀預覽](images/neon-heartbeat-mv.jpg)

### 1. 內建歌單規格（`packs/nightclub.bin`，共 12 首）

中文與英文介面共用同一份 **12 首原創舞曲（`原創舞曲`）** 歌單：中文介面從 9 首華語主打開始輪播，英文介面從 3 首英文主打（《City Flow》＋《Neon Groove》＋《Ocean of Stars》）開始輪播；派對模式、App MV 模式與 YouTube 1080p MV 全部共用同一份歌單資料（[src/shows/nightclub.js](../src/shows/nightclub.js)）、同一套舞步、同一支對嘴與同一個無遮擋鏡頭（[src/show-kit/mv-camera.js](../src/show-kit/mv-camera.js)）。全部 12 首皆含逐句真唱歌詞、`lyrics.srt`、原始 Gemini API 輸入 `prompt.txt` 與外型定點 `keyPoses`。

| 語言順序 | 曲目 | 實測 BPM／相位 | 時長 | Gemini Prompt 與 SRT |
|---|---|---:|---:|---|
| 華語主打 | 1. **霓虹心跳 (Neon Heartbeat)** | `123.99` / `0.040 s` | `84.29 s` | [examples/neon-heartbeat](examples/neon-heartbeat) |
| 華語主打 | 2. **甜心眨眼 (Sweet Wink)** | `118.00` / `0.085 s` | `80.26 s` | [examples/sugar-wink](examples/sugar-wink) |
| 華語主打 | 3. **花影霓裳 (Moonlight Blossom)** | `114.01` / `0.088 s` | `82.25 s` | [examples/moonlight-blossom](examples/moonlight-blossom) |
| 華語主打 | 4. **街頭女王 (Street Crown)** | `98.98` / `0.101 s` | `82.18 s` | [examples/street-crown](examples/street-crown) |
| 華語主打 | 5. **霓虹迪斯可 (Disco Flash)** | `126.02` / `0.060 s` | `81.62 s` | [examples/disco-flash](examples/disco-flash) |
| 華語主打 | 6. **熱帶搖擺 (Tropic Sway)** | `105.00` / `0.071 s` | `83.62 s` | [examples/tropic-sway](examples/tropic-sway) |
| 英文主打 | 7. **City Flow (Yoga in the City)** | `120.20` / `0.175 s` | `80.23 s` | [examples/city-flow](examples/city-flow) |
| 英文主打 | 8. **Neon Groove (Disco Funk)** | `124.00` / `0.057 s` | `88.39 s` | [examples/neon-groove](examples/neon-groove) |
| 華語主打 | 9. **冰點控場 (Ice Drop · 冷酷 DJ 卡點舞)** | `128.00` / `0.430 s` | `82.61 s` | [examples/ice-drop](examples/ice-drop) |
| 華語主打 | 10. **敦煌飛天 (Dunhuang Lotus · 敦煌飛天舞)** | `85.00` / `0.250 s` | `82.13 s` | [examples/dunhuang-lotus](examples/dunhuang-lotus) |
| 華語主打 | 11. **艦長警報 (Captain Alert · 艦長女團舞)** | `122.00` / `0.082 s` | `82.54 s` | [examples/captain-alert](examples/captain-alert) |
| 英文主打 | 12. **Ocean of Stars (深情抒情舞)** | `95.99` / `0.495 s` | `82.42 s` | [examples/ocean-of-stars](examples/ocean-of-stars) |

### 2. 已發布 YouTube Shorts 與 Google Drive 1080p MV 索引

| 曲目 | Luna（YouTube Shorts / Drive） | 大肥魚（YouTube Shorts / Drive） |
|---|---|---|
| 1. 霓虹心跳 Neon Heartbeat | [Shorts](https://youtube.com/shorts/EATzTXypzJw) · [v4 對嘴 Drive](https://drive.google.com/file/d/1o0B3GtfjQYzCrBznlQVSKI2UQ66IwjO7/view) | [Shorts](https://youtube.com/shorts/0xj1I9dcfmk) · [V4.2 對嘴 Drive](https://drive.google.com/file/d/1OlW9MFJzJc1QlqHp_dvKw6lK0LjqTfZi/view) |
| 2. 甜心眨眼 Sweet Wink | [Shorts](https://youtube.com/shorts/pj8WKdMwUqM) | [Shorts](https://youtube.com/shorts/7ke7olqQM_U) · [V4.2 對嘴 Drive](https://drive.google.com/file/d/11Bjr_ew1AnIlBjXjW1onolBVa1bSgxy2/view) |
| 3. 花影霓裳 Moonlight Blossom | [Shorts](https://youtube.com/shorts/W9kfhDwCji0) | [Shorts](https://youtube.com/shorts/NMvDkUIzda8) · [V4.2 對嘴 Drive](https://drive.google.com/file/d/1IJUrmIvzcsviFdS_e6jHiSjr1OOlnRYy/view) |
| 4. 街頭女王 Street Crown | [Shorts](https://youtube.com/shorts/V2H_jXdpZ74) | [Shorts](https://youtube.com/shorts/zCuiCv7qE0Q) · [V4.2 對嘴 Drive](https://drive.google.com/file/d/16wn8bsnmLMuAswds7lQH-4truygJiB8X/view) |
| 5. 霓虹迪斯可 Disco Flash | [Shorts](https://youtube.com/shorts/miMb25UBBsM) | [Shorts](https://youtube.com/shorts/kLDTAWHn0Pg) · [V4.2 對嘴 Drive](https://drive.google.com/file/d/1ECz-9qkIjVdJmJP7jdLusUvvR8xL_RX4/view) |
| 6. 熱帶搖擺 Tropic Sway | [Shorts](https://youtube.com/shorts/ZUwNTs72n-Y) | [Shorts](https://youtube.com/shorts/8dvYPu8rdQc) · [V4.2 對嘴 Drive](https://drive.google.com/file/d/1A8DdZE60nrOHFkBRBJ5AgRe43O0kEf6i/view) |
| 7. City Flow（全英文） | [Luna 對嘴 Drive](https://drive.google.com/file/d/11Qo8lEzaMjEHt7M_uk1zphldxlRunRkR/view) | [大肥魚 V4.2 對嘴 Drive](https://drive.google.com/file/d/1ZvlrZisCAN-GCnRIbIkUvkLMpSWIKig6/view) |
| 8. Neon Groove（全英文） | [Luna 對嘴 Drive](https://drive.google.com/file/d/105drGG2qNJb33D7D_Xg0ghdSxlDaLNwY/view) | [大肥魚 V4.2 對嘴 Drive](https://drive.google.com/file/d/1L3cxhL6BGJ9YYiXK77cgeS9N-aiI-WuK/view) |

> 單首生成 API 成本約 **$0.08 USD／首**（官方 Lyria 完整歌曲定價，一次性製作成本，使用者播放不扣費）。大肥魚 8 支成品總資料夾：[Google Drive](https://drive.google.com/drive/folders/11oDI_eX3XbqtQ5EWTg73U9ENjuCnaf0B)。

---

## 完整六步製作與上線流程

### 前置準備

1. **安裝工具**：Node.js 22+、Python 3 + `numpy`、`ffmpeg` / `ffprobe`、Chrome／Chromium。
2. **設定 Gemini API CLI（需 Paid Tier 計費專案，Free Tier 的 Lyria 每日額度為 0）**：
   ```bash
   curl -fsSL https://raw.githubusercontent.com/google-gemini/gemini-api-cli/main/scripts/install.sh | bash
   gemini-api configure --api-key "<YOUR_PAID_GEMINI_API_KEY>"
   gemini-api whoami
   ```
3. **先建置 `dist/`**（讓算圖頁讀到最新 Luna / 大肥魚 GLB、動捕流暢度升級後的 12 支舞步、`sing-mouth.js` 與 `venues/nightclub.js`）：
   ```bash
   npm run build
   ```

---

### 步驟一：撰寫原創詞曲與段落 Prompt

短影音／夜總會舞曲的結構重點：
- **前 3 秒進 Hook**：省去冗長純前奏，開場立刻下鼓點與記憶句。
- **明確卡點停頓（Beat Drop）**：導歌尾聲設計倒數停頓（如 `3, 2, 1— Let's go!`），下一拍炸進副歌。
- **動作對應詞**：副歌與 Dance Break 寫進舞步意象（`左一步 右一步`、`Spin around`、`Step into the Neon Groove`），讓 3D 動作與歌詞一眼對應。
- **固定 BPM 與時間段落**：在 Prompt 明寫目標 BPM 與 `[0:00 - 0:08] Intro` … `[Outro]`，歌詞分段標記清楚。

範例：[examples/neon-heartbeat/prompt.txt](examples/neon-heartbeat/prompt.txt) · [examples/city-flow/prompt.txt](examples/city-flow/prompt.txt) · [examples/neon-groove/prompt.txt](examples/neon-groove/prompt.txt)。

---

### 步驟二：用 Lyria 4 生成帶人聲演唱的 MP3

```bash
gemini-api music \
  -f docs/examples/neon-groove/prompt.txt \
  -m lyria-4 \
  --out docs/examples/neon-groove/neon-groove.mp3 \
  -o json
```

實測約 30 秒完成，直接輸出 48 kHz 立體聲 MP3。若要收進 App 內建夜總會資源包，先用 `ffmpeg -b:a 112k` 壓成標準大小放進 `public/shows/nightclub/<id>.mp3`。

---

### 步驟三：量測精準 BPM／相位 ＋ 人工聽審逐句真唱時間軸

1. **量測實際 BPM 與第一拍相位**（`scripts/measure-song-beat.py`，低頻能量包絡自相關＋細網格相位搜尋）：
   ```bash
   python3 scripts/measure-song-beat.py docs/examples/neon-groove/neon-groove.mp3 --json
   ```
2. **自動轉錄＋聽審校正真唱詞**：
   ```bash
   gemini-api transcribe \
     -i docs/examples/neon-groove/neon-groove.mp3 \
     --format srt --no-speakers \
     --out docs/examples/neon-groove/lyrics.srt
   ```
   - 務必以**實際唱出的詞**為準（Lyria 偶爾會改唱或略過幾字），對照音檔確認時間起迄、保留前奏／間奏靜音段、避免把兩句黏成過長字幕。
   - **手機直屏斷行規範**：寫進 `src/shows/nightclub.js` 的歌詞每段標點／空白切分塊需符合 `tests/mv-mode.test.js` 的 `<= 14` 字寬上限，確保直式螢幕兩行內完整呈現。

---

### 步驟四：唱歌對嘴引擎與多角色 GLB 規格

[src/coach/watch/sing-mouth.js](../src/coach/watch/sing-mouth.js) 同時驅動 **App 內建夜總會** 與 **離線 1080p MV 算圖**：

1. **中英文母音分類＋音訊能量閘門**：逐字／逐音節對應四類母音（`aa`、`ee`、`oh`、`ou`），搭配音檔 `300–3400 Hz` 人聲頻段 RMS 能量包絡；每幀嚴格保持**單母音互斥**（不疊加未驗證的混合母音），休止段平滑閉嘴並帶出自然微笑（`mouthSmile`）。
2. **內建角色嘴型契約**：
   - **Luna（官方 J3b，7 通道，`#2996` / `#3012`）**：`mouthOpen`、`mouthClosed`、`viseme_ee`、`viseme_oh`、`viseme_ou`、`mouthSmile`、`mouthNarrow`（`mouth.js` 每幀尾端以 `keepLipLoop()` 收束嘴角弧長）。
   - **大肥魚（官方 V4.2，6 通道，`#3020`）**：`mouthOpen`（上限 `0.80`）、`mouthClosed`、`viseme_ee`（`0.55`）、`viseme_oh`（`0.85`）、`viseme_ou`（`0.85`）、`mouthSmile`（`0.48`）；**不含** Luna 專用的 `mouthNarrow`，且含鼻樑立體化（`#3015`）與屈膝裙襬輔助關節（`Skirt.L` / `Skirt.R`，`#3020`）。
   - **一般／自訂 GLB**：若只有 `mouthOpen`＋`mouthClosed` 亦自動降級相容；若無嘴型通道則安全跳過不報錯。

---

### 步驟五：算圖 1080×1920 3D MV（與 App 派對／MV 模式完全同一套）

`scripts/render-dance-mv.mjs` 直接載入 [src/shows/nightclub.js](../src/shows/nightclub.js) 與 [src/venues/nightclub.js](../src/venues/nightclub.js)，走同一套 `show.build`、`mvCamera`、`sing-mouth.js` 與 `hall.seen(camera.position)` 無遮擋鏡頭規則，逐格算圖並以 `ffmpeg` 輸出 1080p MP4（不需要先 build，也不另存重複的 `choreo.json`）：

```bash
# 預設 Luna（官方 J3b 對嘴）
node scripts/render-dance-mv.mjs \
  --song neon-groove \
  --out /tmp/Neon_Groove_Luna_1080p.mp4 \
  --width 1080 --height 1920 --fps 30 --crf 16

# 指定大肥魚 V4.2 對嘴版（或任意內建教練：luna / man / orange / da-fei-yu）
node scripts/render-dance-mv.mjs \
  --song city-flow --coach da-fei-yu \
  --out /tmp/DaFeiYu_City_Flow_LipSync_1080p.mp4

# 臉部特寫模式（快速抽檢嘴型與母音同步）
node scripts/render-dance-mv.mjs \
  --song city-flow --coach da-fei-yu \
  --closeup --out /tmp/DaFeiYu_CloseUp.mp4
```

**關鍵算圖與無遮擋檢查：**
- **三邊同一套鏡頭**：派對、App MV 模式與 YouTube MV 全部共用 `mv-camera.js`（限制在空地 `room` 內、帶 `reach` 不吃上課「3D 相機遠近」），每幀呼叫 `hall.seen(camera.position)` 將鏡頭側光點縮零、前側光束淡出、彩帶置於角色後方。
- **鏡頭遮擋自動量測**：
  ```bash
  node scripts/mv-shots.mjs --coach luna,man,orange,da-fei-yu --zoom 0.25,0.5,1,2,4 --turn 0,1.15,-1.15
  ```
- **必做八格抽幀目視驗收**：算完立刻用 `ffmpeg` 抽 8 張關鍵幀拚圖，檢查嘴型張合、45° 側臉鼻樑、屈膝裙襬、腳底落地與字幕不裁切：
  ```bash
  ffmpeg -y -loglevel error -i output.mp4 \
    -vf "select='eq(n,90)+eq(n,315)+eq(n,540)+eq(n,780)+eq(n,1110)+eq(n,1440)+eq(n,1770)+eq(n,2100)',scale=270:480,tile=4x2" \
    -frames:v 1 preview_grid.jpg
  ```

---

### 步驟六：寫進 App 內建夜總會、驗證並合併進 `main`

新增歌曲進 App 內建夜總會時，照以下清單一次到位：

1. **放進歌曲與範例檔（單一來源，不放重複 JSON）**：
   - `public/shows/nightclub/<id>.mp3`（112 kbps）並更新 `public/shows/nightclub/manifest.json`（含精確位元組數與 SHA-256）。
   - `docs/examples/<id>/` 版控 `prompt.txt`（送給 Gemini API `lyria-4` 的原始輸入）與 `lyrics.srt`（真唱逐句時間軸）。
2. **串接歌單、定點與雙語**：
   - 更新 [src/shows/nightclub.js](../src/shows/nightclub.js) 的單一 `SONGS` 陣列（英文歌加 `lang: 'en'`），填入 `bpm`、`phase`、`duration`、`sections`、`lyrics` 與 `keyPoses`。
   - 每首歌寫自己的定點 `keyPoses`（見上面「每首歌訂自己的定點」）。
   - 更新 [src/devices/language/en/town.js](../src/devices/language/en/town.js) 補齊所有新增中文顯示字串的英譯（否則 `tests/english.test.js` 會擋下）。
3. **重打包資源並同步文件大小**：
   - 依現有打包腳本重產 `packs/nightclub.bin` 與 `packs/nightclub.s.bin`（確認總包體低於 `69 MB` 上限）。
   - **同步更新 [docs/PLAY_LEVELS.md](PLAY_LEVELS.md) 的夜總會資源包大小**（否則 `tests/level-docs.test.js` 會失敗）。
4. **補測試並發 PR 自動合併**：
   - 新測試名稱必須以 `issue <編號>: ...` 開頭（`tests/test-names.test.js` 檢查）。
   - 跑完本地驗證：
     ```bash
     node --test tests/mv-clear-shots.test.js tests/sing-mouth.test.js tests/buildings/nightclub.test.js tests/mv-mode.test.js tests/looks.test.js tests/looks-big-head.test.js tests/shows.test.js tests/english.test.js tests/level-docs.test.js tests/test-names.test.js
     ```
   - 開 PR 後直接啟用自動合併（`gh pr merge --auto --squash --delete-branch`），GitHub CI 8/8 綠燈即自動合進 `main`。

---

## 客製點歌自動產歌流程（網頁版接單）

夜總會網頁版支援使用者輸入主題點歌，後端比照「隔壁 Cosplay 接單模式」串接 Gemini API 自動產出原創舞曲：

- **主機端排程與 API**：`report-server/nightclub.py`（`/api/nightclub` 接收主題、建立單號、排隊執行、回傳進度與音檔）。
- **自動化寫詞＋作曲＋量拍腳本**：[scripts/nightclub-job.mjs](../scripts/nightclub-job.mjs)，由系統自動將使用者主題組成安全原創 Prompt → 呼叫 `gemini-api` 生成詞曲與 `lyria-4` MP3 → 以 `scripts/measure-song-beat.py` 量測精準 BPM／相位並輸出 `song.json` 供夜總會直接播放與對嘴。
- **隱私與政策揭露**：送出點歌前介面會明確告知主題將送交 Google AI 生成，詳見 [privacy-web.html](../privacy-web.html)。

---

## 參考範例：《霓虹心跳》13 段對拍編舞對照表

| 時間 | 歌曲段落 | 歌詞重點 | 舞風 | 鏡頭與舞台特效 |
|---|---|---|---|---|
| `0:00.0 – 0:08.3` | INTRO HOOK | Nightclub lights on / 心跳加速準備好了嗎 | `sweet` | 廣角緩推近景、粉紅光圈 |
| `0:08.3 – 0:23.5` | VERSE 1 | 夜色剛降落、高跟鞋、鏡球轉動 | `diva` | 流暢弧線環繞鏡頭 |
| `0:23.5 – 0:30.05` | PRE-CHORUS | 把雙手舉高、屏住呼吸燈光打開 | `waack` | 鏡頭收緊推近、金色光圈蓄力 |
| `0:30.05 – 0:31.48` | **3·2·1 DROP!** | `3 · 2 · 1 — Let's go!` | `hiphop`（定格） | **拉近定格卡點 → 31.52 s 閃光炸開** |
| `0:31.48 – 0:41.3` | CHORUS | 左一步右一步心跳碰碰碰、甩手轉圈 | `diva` | 踩拍微推拉動感鏡頭 |
| `0:41.3 – 0:53.3` | CHORUS II | 節奏動次動、點頭扭腰、Dance all night | `waack` | 寬幅掃鏡、迪斯可甩手 |
| `0:53.3 – 1:00.5` | DANCE BREAK | `Hey! Left, right, spin around!` | `spin` | 旋轉環繞帶出 VIP 沙發景深 |
| `1:00.5 – 1:03.35` | DANCE BREAK | 雙手畫個圈 | `arms` | 中近景特寫手臂波浪畫圓 |
| `1:03.35 – 1:04.35` | **FREEZE!** | **卡點停一秒！** | `diva`（定格） | **精準 1 秒定格 → 64.40 s 閃光炸開** |
| `1:04.35 – 1:08.25` | JUMP! | `Boom! Boom! Boom! 全場跳起來！` | `homerun` | 廣角跳躍動感鏡頭 |
| `1:08.25 – 1:16.8` | FINAL CHORUS | 終極副歌回歸 | `diva` | 踩拍動感推拉＋68.30 s 閃光 |
| `1:16.8 – 1:22.3` | CLIMAX | 跟著節拍一起嗨到失控 | `kpop` | 寬幅高潮掃鏡 |
| `1:22.3 – 1:24.3` | FINALE | 霓虹心跳 嗨到最高峰 | `diva`（結尾） | 正面回中定格 Ending Pose |
