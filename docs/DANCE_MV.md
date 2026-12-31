# 原創舞曲創作與 3D 夜總會 MV 製作流程

更新日期：2026-12-31。這份文件記錄怎麼從零創作**原創帶人聲演唱的抖音風舞曲**、量出精準 BPM 與歌詞時間軸、把 Yoga2 既有的 12 支 3D 舞步精準鎖拍串成段落編舞，並輸出成 **1080×1920 直式 Full HD 有聲 MV（MP4）**。

> 所有詞曲均為 100% 原創、透過 Gemini API Paid Tier（`lyria-4`）一次性生成，不含任何他人歌曲或未授權歌聲模型；API 金鑰保存在本機作業系統鑰匙圈，不進 repo。

---

## 首支成品成果：《霓虹心跳 (Neon Heartbeat)》

![《霓虹心跳》1080×1920 3D 夜總會 MV 靜幀預覽：開場 Hook 與副歌卡點](images/neon-heartbeat-mv.jpg)

| 項目 | 實測結果 |
|---|---|
| 曲名與風格 | **《霓虹心跳 (Neon Heartbeat)》** — 華語＋英文 Hook 抖音風電音舞曲（A 小調） |
| 音樂生成模型 | Gemini API `lyria-4`（48 kHz 立體聲，女聲流行唱腔＋和聲） |
| 單首 API 成本 | 約 **$0.08 USD／首**（官方 Lyria 完整歌曲定價，一次性開發製作成本，使用者播放不扣費） |
| 音檔時長與大小 | **84.29 秒**；原檔 192 kbps MP3 約 **2.03 MB**（壓成 App 標準 112 kbps MP3 僅約 **1.18 MB**） |
| 實測節拍（BPM／相位） | 目標 `124.00 BPM` → 實測 **`123.99 BPM`**，第一拍相位 **`0.040 s`**（與 `diva` 124 BPM 誤差 0.01 BPM） |
| 3D MV 規格 | **`1080×1920`**（9:16 手機滿版）、**`30 fps`**、**`9.2 Mbps` H.264 High（CRF 16）** ＋ **48 kHz 196 kbps 立體聲 AAC**（`+faststart`，95 MB） |
| 算圖耗時（Apple Silicon Mac） | 2,529 幀全 3D 算圖＋2× Retina 歌詞合成＋ffmpeg 編碼：**約 2 分 20 秒** |
| 範例原始設定 | [prompt.txt](examples/neon-heartbeat/prompt.txt) · [lyrics.srt](examples/neon-heartbeat/lyrics.srt) · [choreo.json](examples/neon-heartbeat/choreo.json) |
| 1080p MP4 成品預覽 | [Google Drive — `neon_heartbeat_luna_mv_1080p.mp4`](https://drive.google.com/file/d/1Zfiv1hHkMW-X9_J7NqZk_cAwAOSqFw22/view?usp=drivesdk)（建議下載原檔觀看 1080p 畫質） |

---

## 完整五步製作流程

### 前置準備

1. **安裝工具**：Node.js 22+、Python 3 + `numpy`、`ffmpeg` / `ffprobe`、Chrome／Chromium。
2. **設定 Gemini API CLI（需 Paid Tier 計費專案，Free Tier 的 Lyria 每日額度為 0）**：
   ```bash
   curl -fsSL https://raw.githubusercontent.com/google-gemini/gemini-api-cli/main/scripts/install.sh | bash
   gemini-api configure --api-key "<YOUR_PAID_GEMINI_API_KEY>"
   gemini-api whoami
   ```
3. **先建置 `dist/`**（讓算圖頁讀到最新 Luna GLB、12 支舞步與 `venues/nightclub.js`）：
   ```bash
   npm run build
   ```

---

### 步驟一：撰寫原創抖音風詞曲與段落 Prompt

抖音／短影音神曲的結構重點：
- **前 3 秒就進 Hook**：省去冗長純前奏，開場立刻下鼓點與記憶句。
- **明確卡點停頓（Beat Drop）**：導歌尾聲設計半拍靜音倒數（如 `3, 2, 1— Let's go!`），下一拍炸進副歌。
- **疊字＋動作對應詞**：副歌與 Dance Break 直接寫進舞步意象（`左一步 右一步`、`甩個手 轉個圈`、`雙手畫個圈 卡點停一秒`、`Boom! Boom! Boom! 全場跳起來`），讓 3D 動作與歌詞一眼對應。
- **固定 BPM 與時間段落**：在 Prompt 明寫 `exactly 124 BPM` 與 `[0:00 - 0:08] Intro Hook` … `[1:08 - 1:24] Final Chorus & Outro`，並把歌詞放在 `Lyrics:` 底下以 `[Intro]`、`[Verse 1]`、`[Chorus]`、`[Dance Break]` 標記，括號 `(碰碰碰)` 標記合音。

完整範例見 [docs/examples/neon-heartbeat/prompt.txt](examples/neon-heartbeat/prompt.txt)。

---

### 步驟二：用 Lyria 4 生成帶人聲演唱的 MP3

```bash
gemini-api music \
  -f docs/examples/neon-heartbeat/prompt.txt \
  -m lyria-4 \
  --out test-results/mv/neon_heartbeat.mp3 \
  -o json
```

實測約 30 秒完成，直接輸出 48 kHz 立體聲 MP3。

---

### 步驟三：量測精準 BPM／第一拍相位 ＋ 產出逐句字幕 SRT

1. **量測實際 BPM 與第一拍相位**（`scripts/measure-song-beat.py`，透過 `ffmpeg` 轉單聲道 PCM、計算低頻能量包絡自相關＋細網格相位搜尋）：
   ```bash
   python3 scripts/measure-song-beat.py test-results/mv/neon_heartbeat.mp3 --json
   ```
   實測輸出：`{"bpm": 123.99, "phase": 0.04, "beatSeconds": 0.48391, "duration": 84.288}`。

2. **自動對齊人聲歌詞時間軸**（`gemini-transcribe-1`）：
   ```bash
   gemini-api transcribe \
     -i test-results/mv/neon_heartbeat.mp3 \
     --format srt --no-speakers \
     --out test-results/mv/neon_heartbeat.srt
   ```
   對照原創歌詞微調個別同音字後，寫進編舞設定檔 `choreo.json` 的 `lyrics` 陣列。

---

### 步驟四：撰寫段落編舞設定並算圖 1080×1920 3D MV

`scripts/render-dance-mv.mjs` 會啟動 Headless Chrome 載入 `dist/` 的真實 Luna 模型與 [src/venues/nightclub.js](../src/venues/nightclub.js) 夜總會舞台，照 `choreo.json` 逐格算圖並以 `ffmpeg` 混音輸出 MP4：

```bash
node scripts/render-dance-mv.mjs \
  --audio test-results/mv/neon_heartbeat.mp3 \
  --config docs/examples/neon-heartbeat/choreo.json \
  --out test-results/mv/neon_heartbeat_luna_mv_1080p.mp4 \
  --width 1080 --height 1920 --fps 30 --crf 16
```

**關鍵對拍與畫面技術：**
1. **任意舞風鎖死歌曲 BPM**：對每一支舞取標準 52 拍週期（`1 拍預備 + 48 拍 12 組完整四拍舞步 + 3 拍結尾`，無 2 拍過門），直接將歌曲節拍 `(t - phase) * (bpm / 60)` 映射進舞步時間軸，所以 `sweet`、`diva`、`waack`、`hiphop`、`spin`、`arms`、`homerun`、`kpop` 全部 100% 咬死 `123.99 BPM`。
2. **零跳格平滑跨段與精準卡點定格**：段落切換時對所有關節、手臂向量、腳步位置做 `0.24 s` smoothstep 過渡；遇到 `freezeBeat`（如 `3·2·1 DROP!` 與 `卡點停一秒`）時 0.10 s 俐落煞停定格，下一拍搭配 `drops` 閃光燈與彩帶炸開。
3. **還原夜總會深紫霓虹對比**：`createPracticeScene()` 預設會加上白色瑜伽棚燈（`key: 5`、`rim: 3`），在夜總會裡會把深紫霓虹沖白；算圖時關閉白棚燈（`hemisphere`/`fill`/`rim` 關閉、`key.intensity = 1.05`），只保留補臉柔光與場地本身的洋紅／青藍／金霓虹燈，對比度與鏡球金屬反光大幅提升。
4. **2× Retina 卡拉 OK 字幕疊層**：在 `1080×1920` 畫布以 2× 縮放繪製頂部拍點律動歌名膠囊、段落標籤、底部霓虹進度條與同步歌詞，不遮擋 Luna 頭腳。
5. **高速幀傳輸**：瀏覽器每算完一幀直接 `POST /frame/<n>` 傳送 JPEG（0.96 品質）給本機 Node HTTP 伺服器，避免 CDP base64 瓶頸；30 fps × 84.3 秒（2,529 幀）約 2 分 20 秒完成。

#### 《霓虹心跳》13 段對拍編舞對照表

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

---

### 步驟五：品質抽檢與常見踩坑

- **必做靜幀抽檢**：用 `ffmpeg -ss 6` / `-ss 33` 抽出 1080p 靜幀目視檢查 Luna 臉部銳利度、腳底不穿地、歌詞不擋腳。
- **540×960 vs 1080×1920**：初版 `540×960`（CRF 20）在現代手機會被放大 2 倍以上而偏糊；改用 `1080×1920`（CRF 16，High 4.2）後畫質明顯銳利。
- **白棚燈過曝**：若沿用 `createPracticeScene()` 預設燈光而不關 `hemisphere`/`fill`/`rim`，夜總會背景會顯灰白；務必比照 `scripts/render-dance-mv.mjs` 關閉白棚燈。
- **Google Drive 剛上傳的預覽畫質**：剛上傳完前幾分鐘 Drive 線上播放器會先給 360p 轉碼版，直接點「下載」即可在手機原生播放器看到完整 1080p。
